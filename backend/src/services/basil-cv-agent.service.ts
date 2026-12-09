import { Server } from 'socket.io';
import { execFile } from 'child_process';
import path from 'path';
import fs from 'fs';
import { Pool } from 'pg';

const dtPool = new Pool({
  connectionString: process.env.DIGITAL_TWIN_DB_URL || 'postgresql://hydro_collector:postgres@localhost:5432/Digital_twin'
});

export interface BasilDiagnosticReport {
  species: string;
  camera_id: string;
  slot_number: number | null;
  disease_class: 'healthy' | 'yellow_leaf' | 'black_spots' | 'dying';
  confidence: number;
  model_used: string;
  phenotyping: {
    leaf_area_px: number;
    leaf_count: number;
    plant_count: number;
    yellow_leaf_pct: number;
    black_spot_pct: number;
    canopy_coverage_pct: number;
  };
  sensors: {
    available: boolean;
    tds?: number | null;
    turbidity?: number | null;
    water_temperature?: number | null;
    uncertainty: number;
  };
  diagnostic_agent: {
    root_cause: string;
    cause_scores: Record<string, number>;
    sensor_uncertainty: number;
    recommendation: string;
  };
  timestamp: string;
}

class BasilCvAgentService {
  private io: Server | null = null;
  private captureTimer: NodeJS.Timeout | null = null;
  private diagTimer: NodeJS.Timeout | null = null;
  private latestDiagnostics: Record<string, BasilDiagnosticReport> = {};
  private lastCaptureResult: any = null;
  private readonly CAPTURE_INTERVAL_MS = 60 * 60 * 1000; // Every 1 hour
  private readonly DIAG_INTERVAL_MS = 45 * 1000; // Continuous diagnostic check every 45s

  private getPythonExe(): string {
    const linuxVenv = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/.venv/bin/python');
    if (fs.existsSync(linuxVenv)) return linuxVenv;
    return process.platform === 'win32' ? 'python' : 'python3';
  }

  public setSocketServer(io: Server) {
    this.io = io;
  }

  public startSchedulers() {
    if (this.captureTimer) clearInterval(this.captureTimer);
    if (this.diagTimer) clearInterval(this.diagTimer);

    console.log('[BasilCVAgent] Starting 1-hour PostgreSQL capture & continuous diagnostic schedulers...');

    // Run initial capture after 8 seconds
    setTimeout(() => {
      this.captureFromActiveCameras().catch(() => {});
    }, 8000);

    // Every 1 hour: capture closeup/monitoring frames, filter for perfect Italian Basil, store in PostgreSQL
    this.captureTimer = setInterval(() => {
      this.captureFromActiveCameras().catch((e) =>
        console.error('[BasilCVAgent] 1-hour capture error:', e.message)
      );
    }, this.CAPTURE_INTERVAL_MS);

    // Continuous diagnostic test every 45s
    this.diagTimer = setInterval(() => {
      this.runContinuousDiagnostics().catch(() => {});
    }, this.DIAG_INTERVAL_MS);
  }

  public async captureFromActiveCameras(): Promise<any[]> {
    const script = path.resolve(__dirname, '../../../ml_models/italian_basil_cv/basil_capture_worker.py');
    if (!fs.existsSync(script)) {
      return [{ error: 'basil_capture_worker.py not found' }];
    }

    const targets = [
      { camera_id: 'cam_L1_A', url: `http://${process.env.BASIL_CAMERA_IP || '192.168.0.30'}:${process.env.BASIL_CAMERA_PORT || '8086'}/frame` }
    ];

    const results: any[] = [];
    for (const t of targets) {
      const res = await this.execPythonJson(script, ['--camera', t.camera_id, '--url', t.url]);
      if (res) {
        results.push(res);
        if (res.diagnosis && res.diagnosis.disease_class) {
          this.latestDiagnostics[t.camera_id] = res.diagnosis;
        }
      }
    }

    this.lastCaptureResult = {
      timestamp: new Date().toISOString(),
      results
    };

    if (this.io) {
      this.io.emit('hydro:basil_capture', this.lastCaptureResult);
      this.io.emit('hydro:basil_diagnostics', this.latestDiagnostics);
    }

    return results;
  }

  public async runContinuousDiagnostics(cameraId = 'cam_L1_A', slotNumber?: number): Promise<BasilDiagnosticReport | null> {
    const script = path.resolve(__dirname, '../../../ml_models/italian_basil_cv/basil_cv_diagnostic_agent.py');
    const capturedDir = path.resolve(__dirname, '../../../ml_models/italian_basil_cv/captured_dataset');
    const fallbackImg = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/dataset_rpi_closeup/raw/live_rpi_now.jpg');

    let targetImg = fallbackImg;
    if (fs.existsSync(capturedDir)) {
      const files = fs.readdirSync(capturedDir).filter(f => f.endsWith('.jpg')).sort().reverse();
      if (files.length > 0) {
        targetImg = path.join(capturedDir, files[0]);
      }
    }

    if (!fs.existsSync(script) || !fs.existsSync(targetImg)) {
      return null;
    }

    const args = [script, '--image', targetImg, '--camera', cameraId];
    if (slotNumber !== undefined) {
      args.push('--slot', String(slotNumber));
    }

    const report = await this.execPythonJson(script, args);
    if (report && report.disease_class) {
      this.latestDiagnostics[cameraId] = report;
      if (this.io) {
        this.io.emit('hydro:basil_diagnostics', this.latestDiagnostics);
      }
      return report;
    }
    return null;
  }

  private execPythonJson(script: string, args: string[]): Promise<any> {
    return new Promise((resolve) => {
      execFile(this.getPythonExe(), [script, ...args], { timeout: 30000, maxBuffer: 5 * 1024 * 1024 }, (err, stdout) => {
        if (err && !stdout) {
          return resolve(null);
        }
        try {
          const idx = stdout.indexOf('{');
          if (idx === -1) return resolve(null);
          resolve(JSON.parse(stdout.slice(idx)));
        } catch {
          resolve(null);
        }
      });
    });
  }

  public async getStatus() {
    let captureStats = { total: 0, perfect: 0, rejected: 0 };
    let recentCaptures: any[] = [];
    let recentDiagnostics: any[] = [];

    try {
      const statsRes = await dtPool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE is_perfect_image = TRUE)::int AS perfect,
          COUNT(*) FILTER (WHERE is_perfect_image = FALSE)::int AS rejected
        FROM basil_cv_captures
      `);
      if (statsRes.rows[0]) captureStats = statsRes.rows[0];

      const capRes = await dtPool.query(`
        SELECT id, camera_id, image_path, captured_at, blur_score, brightness, green_ratio,
               is_perfect_image, rejection_reason, plant_count, leaf_count
        FROM basil_cv_captures
        ORDER BY captured_at DESC LIMIT 10
      `);
      recentCaptures = capRes.rows;

      const diagRes = await dtPool.query(`
        SELECT id, camera_id, slot_number, disease_class, confidence, model_used,
               yellow_leaf_pct, black_spot_pct, leaf_area_px, tds_value, turbidity_value,
               water_temp_value, sensor_uncertainty, root_cause, recommendation, created_at
        FROM basil_cv_diagnostics
        ORDER BY created_at DESC LIMIT 10
      `);
      recentDiagnostics = diagRes.rows;
    } catch (e: any) {
      console.warn('[BasilCVAgent] DB query warning:', e.message);
    }

    const metricsPath = path.resolve(__dirname, '../../../ml_models/italian_basil_cv/training_metrics.json');
    let trainingMetrics: any = null;
    if (fs.existsSync(metricsPath)) {
      try { trainingMetrics = JSON.parse(fs.readFileSync(metricsPath, 'utf8')); } catch {}
    }

    return {
      species: 'Italian Basil (Ocimum basilicum)',
      capture_interval_minutes: 60,
      capture_stats: captureStats,
      latest_diagnostics: this.latestDiagnostics,
      last_capture_run: this.lastCaptureResult,
      recent_captures: recentCaptures,
      recent_diagnostics: recentDiagnostics,
      training_metrics: trainingMetrics
    };
  }
}

export const basilCvAgentService = new BasilCvAgentService();

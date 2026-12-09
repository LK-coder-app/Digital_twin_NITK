import { Pool } from 'pg';
import { Server } from 'socket.io';
import { hydroTwinEngine } from './hydro-twin.service';

const dtPool = new Pool({
  connectionString: process.env.DIGITAL_TWIN_DB_URL || 'postgresql://hydro_collector:postgres@localhost:5432/Digital_twin'
});

export interface TestbedRecord {
  id: string;
  testbed_id: string;
  timestamp: string;
  light_layer_1?: number;
  light_layer_2?: number;
  light_layer_3?: number;
  humidity?: number;
  turbidity?: number;
  tds?: number;
  ph?: number;
  water_temperature?: number;
  temperature?: number;
  water_level?: number;
  raw_data?: any;
}

class TestbedSyncService {
  private io: Server | null = null;
  private lastSeenTimestamps: Record<string, string> = {};
  private syncInterval: NodeJS.Timeout | null = null;

  public setSocketServer(io: Server) {
    this.io = io;
  }

  public startSync(intervalMs = 2000) {
    if (this.syncInterval) clearInterval(this.syncInterval);
    console.log('[TestbedSync] Live sync started from Digital_twin."Testbeds"');

    // Run initial fetch immediately
    this.checkNewReadings();

    this.syncInterval = setInterval(() => {
      this.checkNewReadings();
    }, intervalMs);
  }

  public async getLatest(testbedId: string): Promise<TestbedRecord | null> {
    try {
      const res = await dtPool.query(
        'SELECT * FROM "Testbeds" WHERE testbed_id = $1 ORDER BY timestamp DESC LIMIT 1',
        [testbedId]
      );
      return res.rows[0] || null;
    } catch (err) {
      console.error(`[TestbedSync] Error fetching latest for ${testbedId}:`, err);
      return null;
    }
  }

  public async getHistory(testbedId: string, limit = 50): Promise<TestbedRecord[]> {
    try {
      const res = await dtPool.query(
        'SELECT * FROM "Testbeds" WHERE testbed_id = $1 ORDER BY timestamp DESC LIMIT $2',
        [testbedId, limit]
      );
      return res.rows.reverse();
    } catch (err) {
      console.error(`[TestbedSync] Error fetching history for ${testbedId}:`, err);
      return [];
    }
  }

  public async getAvailableTestbeds(): Promise<string[]> {
    try {
      const res = await dtPool.query(
        'SELECT DISTINCT testbed_id FROM "Testbeds" ORDER BY testbed_id ASC'
      );
      return res.rows.map(r => r.testbed_id);
    } catch (err) {
      console.error('[TestbedSync] Error fetching testbed IDs:', err);
      return ['hydroponics'];
    }
  }

  private async checkNewReadings() {
    try {
      const testbeds = await this.getAvailableTestbeds();

      for (const tbId of testbeds) {
        const latest = await this.getLatest(tbId);
        if (!latest) continue;

        const tsString = new Date(latest.timestamp).toISOString();
        if (this.lastSeenTimestamps[tbId] !== tsString) {
          this.lastSeenTimestamps[tbId] = tsString;
          this.broadcastTestbedUpdate(tbId, latest);
        }
      }
    } catch (err) {
      console.error('[TestbedSync] Error during sync check:', err);
    }
  }

  private broadcastTestbedUpdate(testbedId: string, record: TestbedRecord) {
    if (testbedId === 'hydroponics') {
      // Sync into hydroTwinEngine so 3D twin and live panels use real DB values
      if (record.ph !== undefined || record.tds !== undefined) {
        hydroTwinEngine.updateTwin('CENTRAL', {
          ph: record.ph,
          tds: record.tds,
          turbidity: record.turbidity,
          water_temp: record.water_temperature,
          air_temp: record.temperature,
          humidity: record.humidity
        });
      }

      if (record.light_layer_1 !== undefined) {
        hydroTwinEngine.updateTwin('CENTRAL', {
          light_intensity: record.light_layer_1,
          light_layer_1: record.light_layer_1,
          ph: record.ph,
          tds: record.tds,
          turbidity: record.turbidity,
          water_temp: record.water_temperature
        });
      }

      if (record.light_layer_2 !== undefined) {
        hydroTwinEngine.updateTwin('T1', {
          light_intensity: record.light_layer_2,
          light_layer_2: record.light_layer_2,
          ph: record.ph,
          tds: record.tds,
          turbidity: record.turbidity,
          water_temp: record.water_temperature
        });
      }

      if (record.light_layer_3 !== undefined) {
        hydroTwinEngine.updateTwin('T2', {
          light_intensity: record.light_layer_3,
          light_layer_3: record.light_layer_3,
          ph: record.ph,
          tds: record.tds,
          turbidity: record.turbidity,
          water_temp: record.water_temperature
        });
      }
    }

    // Generic broadcast to frontend for any testbed (current and future)
    if (this.io) {
      this.io.emit('testbed:data', {
        testbedId,
        data: record
      });
    }
  }
}

export const testbedSyncService = new TestbedSyncService();

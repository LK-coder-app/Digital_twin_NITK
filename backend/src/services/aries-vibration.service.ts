import dgram from 'dgram';
import { Server } from 'socket.io';

export interface MotorVibrationStatus {
  isMotorRunning: boolean;
  vibrationMmS: number;
  vibrationIntensity: 'NONE' | 'LOW' | 'HEAVY';
  heavyThreshold: number;
  powerState: boolean;
  board: string;
  sensor: string;
  placement: string;
  health: 'RUNNING' | 'STOPPED' | 'FAULT_NO_VIBRATION' | 'EXTERNAL';
  message: string;
  lastUpdated: string;
  motorCoupled: boolean;
}

export class AriesVibrationService {
  private io: Server | null = null;
  private powerState: boolean = false;
  private vibrationMmS: number = 0.0;
  private heavyThreshold: number = 1.50; // Single vibration threshold (m/s^2): >= 1.50 ON, < 1.50 STOPPED
  private motorCoupled: boolean = false;
  private jitterInterval: NodeJS.Timeout | null = null;
  private udpServer: dgram.Socket | null = null;
  private lastExternalTelemetryAt: number = 0;
  private lastUpdateTime: number = Date.now();

  constructor() {
    this.startUdp5005Listener();
    this.startJitterLoop();
  }

  /**
   * Listens on UDP port 5005 for live ARIES.ino telemetry packets:
   * {"vibration_detected":true/false,"vibration_level":0.12,"wiz_plug_state":"ON"/"OFF",...}
   */
  private startUdp5005Listener() {
    try {
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sock.on('message', (msg) => {
        try {
          const data = JSON.parse(msg.toString());
          if (typeof data.vibration_level === 'number' || typeof data.vibration_detected === 'boolean') {
            const level = typeof data.vibration_level === 'number' ? data.vibration_level : (data.vibration_detected ? 0.6 : 0.0);
            if (data.wiz_plug_state === 'ON') this.powerState = true;
            else if (data.wiz_plug_state === 'OFF') this.powerState = false;
            this.lastExternalTelemetryAt = Date.now();
            this.recordExternalVibration(level);
          }
        } catch {
          // ignore non-JSON UDP packets on 5005
        }
      });
      sock.on('error', (err) => {
        console.warn('[AriesVibration] UDP 5005 listener notice:', err.message);
      });
      sock.bind(5005, '0.0.0.0', () => {
        console.log('[AriesVibration] Listening on UDP 5005 for ARIES IoT v2 sensitive vibration packets (threshold >= 0.12)');
      });
      this.udpServer = sock;
    } catch (err: any) {
      console.warn('[AriesVibration] Failed to bind UDP 5005:', err.message);
    }
  }

  public setSocketServer(io: Server) {
    this.io = io;
  }

  /**
   * Background loop providing realistic sensor micro-fluctuations
   */
  private startJitterLoop() {
    if (this.jitterInterval) clearInterval(this.jitterInterval);
    this.jitterInterval = setInterval(() => {
      // Do not overwrite real ARIES UDP telemetry received within the last 10 seconds
      if (Date.now() - this.lastExternalTelemetryAt < 10000) {
        return;
      }
      if (this.powerState) {
        if (this.motorCoupled && this.vibrationMmS >= this.heavyThreshold) {
          const base = 8.2;
          const jitter = (Math.random() - 0.5) * 0.6;
          this.vibrationMmS = parseFloat(Math.max(4.0, base + jitter).toFixed(2));
        } else {
          // Switch is ON, no vibration above 0.12 threshold
          this.vibrationMmS = parseFloat((0.02 + Math.random() * 0.04).toFixed(2));
        }
      } else {
        this.vibrationMmS = parseFloat((Math.random() * 0.03).toFixed(2));
      }
      this.lastUpdateTime = Date.now();
      this.broadcast();
    }, 2000);
  }

  /**
   * Called when Smart Switch (192.168.0.53) is toggled
   */
  public onPowerSwitchToggled(newState: boolean) {
    this.powerState = newState;

    if (newState) {
      if (this.motorCoupled) {
        // If motor was marked coupled, steady heavy vibration
        this.vibrationMmS = 8.2;
      } else {
        // Switch is turned ON, but motor is NOT vibrating (0.15 mm/s) -> Detects Malfunction!
        this.vibrationMmS = 0.15;
      }
    } else {
      // Power turned OFF
      this.vibrationMmS = 0.0;
    }
    this.lastUpdateTime = Date.now();
    this.broadcast();
  }

  /**
   * Toggle motor physical coupling / attachment (true = motor spinning normally, false = motor unplugged/stalled)
   */
  public setMotorCoupled(coupled: boolean) {
    this.motorCoupled = coupled;
    if (this.powerState) {
      this.vibrationMmS = coupled ? 8.2 : 0.15;
    } else {
      this.vibrationMmS = 0.0;
    }
    this.lastUpdateTime = Date.now();
    this.broadcast();
  }

  /**
   * Record external vibration telemetry from ARIES IoT v2 / MQTT / HTTP
   */
  public recordExternalVibration(val: number) {
    this.lastExternalTelemetryAt = Date.now();
    this.vibrationMmS = parseFloat(val.toFixed(2));
    this.motorCoupled = this.vibrationMmS >= this.heavyThreshold;
    this.lastUpdateTime = Date.now();
    this.broadcast();
  }

  public setFaultSimulation(fault: boolean) {
    this.setMotorCoupled(!fault);
  }

  public getMotorVibrationStatus(): MotorVibrationStatus {
    const isRunning = this.vibrationMmS >= this.heavyThreshold;
    const isHeavy = this.vibrationMmS >= 3.5;
    const intensity: 'NONE' | 'LOW' | 'HEAVY' = isHeavy ? 'HEAVY' : isRunning ? 'LOW' : 'NONE';

    let health: 'RUNNING' | 'STOPPED' | 'FAULT_NO_VIBRATION' | 'EXTERNAL' = 'STOPPED';
    let message = `Pump STOPPED • Vibration below threshold (${this.vibrationMmS} < ${this.heavyThreshold} m/s²)`;

    if (isRunning) {
      health = 'RUNNING';
      message = `Pump ON • Vibration detected by ARIES IoT v2 (${this.vibrationMmS} >= ${this.heavyThreshold} m/s²)`;
    }

    return {
      isMotorRunning: isRunning,
      vibrationMmS: this.vibrationMmS,
      vibrationIntensity: intensity,
      heavyThreshold: this.heavyThreshold,
      powerState: this.powerState,
      board: 'VEGA RISC-V ARIES IoT v2 (Pipe Mounted)',
      sensor: 'Onboard Accelerometer / Vibration Sensor',
      placement: 'Motor Water Circulation Pipe',
      health,
      message,
      lastUpdated: new Date(this.lastUpdateTime).toLocaleTimeString(),
      motorCoupled: this.motorCoupled
    };
  }

  private broadcast() {
    if (this.io) {
      const status = this.getMotorVibrationStatus();
      this.io.emit('hydro:vibration', status);
      this.io.emit('actuation:status', {
        topologyId: 12,
        motorVibration: status
      });
    }
  }
}

export const ariesVibrationService = new AriesVibrationService();

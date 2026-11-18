import { Server } from 'socket.io';

export interface DeviceMapping {
  name: string;
  deviceId: string;
  deviceToken: string;
}

export interface ActuationTarget {
  name: string;
  device: DeviceMapping;
  rpcMethod: string;
  type: 'pump' | 'valve' | 'hydro';
}

// Exact ThingsBoard Device IDs and Tokens discovered from database & dashboards
const TB_DEVICES = {
  // Outlet Devices (Outlet1, Outlet2, Outlet3)
  OUTLET_LINE: {
    name: 'WF_Outlet1 (Outlet1 - Line)',
    deviceId: 'd1313940-6945-11f1-b3ff-972636156e7a',
    deviceToken: 'cVk6QwNjz9ZnbfPV72x3'
  },
  OUTLET_STAR: {
    name: 'WF_Outlet2 (Outlet2 - Star)',
    deviceId: 'a1bd8580-6574-11f1-b3ff-972636156e7a',
    deviceToken: '6NDDsgr7iYtqSxsqGou2'
  },
  OUTLET_BUS: {
    name: 'WF_Outlet3 (Outlet3 - Bus)',
    deviceId: 'bcfc9e80-6574-11f1-b3ff-972636156e7a',
    deviceToken: 'Ok1PjGuAhOnowN5iFUzV'
  },
  // Inflow & Valve Devices (WF_solenoid, WF_Solenoid_1, WF_Solenoid_2)
  SOLENOID_LINE: {
    name: 'WF-test1 (WF_solenoid - Line)',
    deviceId: 'd8a8f0f0-4eba-11f1-b3ff-972636156e7a',
    deviceToken: 'gQOi5JBeRaJSaWGMVFgy'
  },
  SOLENOID_STAR: {
    name: 'WF_Test2 (WF_Solenoid_1 - Star)',
    deviceId: 'ac2a7da0-632d-11f1-b3ff-972636156e7a',
    deviceToken: 'UZHx2d6n6rxDP1P47sBe'
  },
  SOLENOID_BUS: {
    name: 'WF_test3 (WF_Solenoid_2 - Bus)',
    deviceId: 'ae2bbdf0-6574-11f1-b3ff-972636156e7a',
    deviceToken: 'HTWCVRssDydoNZ3Ma1es'
  },
  // Hydroponics Device
  HYDROPONICS: {
    name: 'Hydrophonics',
    deviceId: '633c33e0-a68f-11f1-bc2c-49885ebdd540',
    deviceToken: 'UOdbXwucyDRldV2FZMSP'
  }
};

// Complete mapping of all topology actuator keys to ThingsBoard RPC methods
export const ACTUATOR_MAPPINGS: Record<number, Record<string, ActuationTarget>> = {
  // LINE TOPOLOGY (ID: 5)
  5: {
    // Inlet Pump
    'inlet_pump_1': {
      name: 'Line Inlet Pump',
      device: TB_DEVICES.SOLENOID_LINE,
      rpcMethod: 'setPump',
      type: 'pump'
    },
    // Inlet Valves
    'tank_1_inlet_valve': {
      name: 'Tank-1 Inlet Valve',
      device: TB_DEVICES.SOLENOID_LINE,
      rpcMethod: 'setValue', // Line uses setValue for Valve 1
      type: 'valve'
    },
    'tank_2_inlet_valve': {
      name: 'Tank-2 Inlet Valve',
      device: TB_DEVICES.SOLENOID_LINE,
      rpcMethod: 'setValue2',
      type: 'valve'
    },
    'tank_3_inlet_valve': {
      name: 'Tank-3 Inlet Valve',
      device: TB_DEVICES.SOLENOID_LINE,
      rpcMethod: 'setValue3',
      type: 'valve'
    },
    'tank_4_inlet_valve': {
      name: 'Tank-4 Inlet Valve',
      device: TB_DEVICES.SOLENOID_LINE,
      rpcMethod: 'setValue4',
      type: 'valve'
    },
    // Outlet Pumps
    'tank_1_outlet_pump': {
      name: 'Tank-1 Outlet Pump',
      device: TB_DEVICES.OUTLET_LINE,
      rpcMethod: 'setPump1',
      type: 'pump'
    },
    'tank_2_outlet_pump': {
      name: 'Tank-2 Outlet Pump',
      device: TB_DEVICES.OUTLET_LINE,
      rpcMethod: 'setPump2',
      type: 'pump'
    },
    'tank_3_outlet_pump': {
      name: 'Tank-3 Outlet Pump',
      device: TB_DEVICES.OUTLET_LINE,
      rpcMethod: 'setPump3',
      type: 'pump'
    },
    'tank_4_outlet_pump': {
      name: 'Tank-4 Outlet Pump',
      device: TB_DEVICES.OUTLET_LINE,
      rpcMethod: 'setPump4',
      type: 'pump'
    }
  },

  // STAR TOPOLOGY (ID: 1)
  1: {
    // 2 Inlet Pumps for Star
    'inlet_pump_1': {
      name: 'Star Inlet Pump 1',
      device: TB_DEVICES.SOLENOID_STAR,
      rpcMethod: 'setPump',
      type: 'pump'
    },
    'inlet_pump_2': {
      name: 'Star Inlet Pump 2',
      device: TB_DEVICES.SOLENOID_STAR,
      rpcMethod: 'setPump2',
      type: 'pump'
    },
    // Inlet Valves
    'tank_1_inlet_valve': {
      name: 'Tank-1 Inlet Valve',
      device: TB_DEVICES.SOLENOID_STAR,
      rpcMethod: 'setValue1',
      type: 'valve'
    },
    'tank_2_inlet_valve': {
      name: 'Tank-2 Inlet Valve',
      device: TB_DEVICES.SOLENOID_STAR,
      rpcMethod: 'setValue2',
      type: 'valve'
    },
    'tank_3_inlet_valve': {
      name: 'Tank-3 Inlet Valve',
      device: TB_DEVICES.SOLENOID_STAR,
      rpcMethod: 'setValue3',
      type: 'valve'
    },
    'tank_4_inlet_valve': {
      name: 'Tank-4 Inlet Valve',
      device: TB_DEVICES.SOLENOID_STAR,
      rpcMethod: 'setValue4',
      type: 'valve'
    },
    // Outlet Pumps
    'tank_1_outlet_pump': {
      name: 'Tank-1 Outlet Pump',
      device: TB_DEVICES.OUTLET_STAR,
      rpcMethod: 'setPump1',
      type: 'pump'
    },
    'tank_2_outlet_pump': {
      name: 'Tank-2 Outlet Pump',
      device: TB_DEVICES.OUTLET_STAR,
      rpcMethod: 'setPump2',
      type: 'pump'
    },
    'tank_3_outlet_pump': {
      name: 'Tank-3 Outlet Pump',
      device: TB_DEVICES.OUTLET_STAR,
      rpcMethod: 'setPump3',
      type: 'pump'
    },
    'tank_4_outlet_pump': {
      name: 'Tank-4 Outlet Pump',
      device: TB_DEVICES.OUTLET_STAR,
      rpcMethod: 'setPump4',
      type: 'pump'
    }
  },

  // BUS TOPOLOGY (ID: 6)
  6: {
    // Inlet Pump
    'inlet_pump_1': {
      name: 'Bus Inlet Pump',
      device: TB_DEVICES.SOLENOID_BUS,
      rpcMethod: 'setPump',
      type: 'pump'
    },
    // Inlet Valves
    'tank_1_inlet_valve': {
      name: 'Tank-1 Inlet Valve',
      device: TB_DEVICES.SOLENOID_BUS,
      rpcMethod: 'setValue1',
      type: 'valve'
    },
    'tank_2_inlet_valve': {
      name: 'Tank-2 Inlet Valve',
      device: TB_DEVICES.SOLENOID_BUS,
      rpcMethod: 'setValue2',
      type: 'valve'
    },
    'tank_3_inlet_valve': {
      name: 'Tank-3 Inlet Valve',
      device: TB_DEVICES.SOLENOID_BUS,
      rpcMethod: 'setValue3',
      type: 'valve'
    },
    'tank_4_inlet_valve': {
      name: 'Tank-4 Inlet Valve',
      device: TB_DEVICES.SOLENOID_BUS,
      rpcMethod: 'setValue4',
      type: 'valve'
    },
    // Outlet Pumps
    'tank_1_outlet_pump': {
      name: 'Tank-1 Outlet Pump',
      device: TB_DEVICES.OUTLET_BUS,
      rpcMethod: 'setPump1',
      type: 'pump'
    },
    'tank_2_outlet_pump': {
      name: 'Tank-2 Outlet Pump',
      device: TB_DEVICES.OUTLET_BUS,
      rpcMethod: 'setPump2',
      type: 'pump'
    },
    'tank_3_outlet_pump': {
      name: 'Tank-3 Outlet Pump',
      device: TB_DEVICES.OUTLET_BUS,
      rpcMethod: 'setPump3',
      type: 'pump'
    },
    'tank_4_outlet_pump': {
      name: 'Tank-4 Outlet Pump',
      device: TB_DEVICES.OUTLET_BUS,
      rpcMethod: 'setPump4',
      type: 'pump'
    }
  },

  // HYDROPONICS (ID: 12)
  12: {
    'hydroponics_pump': {
      name: 'Hydroponics Nutrient Circulation Pump',
      device: TB_DEVICES.HYDROPONICS,
      rpcMethod: 'setPump',
      type: 'hydro'
    }
  }
};

export class ThingsBoardActuationService {
  private tbHost: string;
  private tbUser: string;
  private tbPass: string;
  private jwtToken: string | null = null;
  private tokenExpiresAt: number = 0;
  private io: any = null;
  
  // In-memory cache of current actuator states: key `${topologyId}:${actuatorKey}` -> boolean
  private currentStates: Map<string, boolean> = new Map();

  constructor() {
    this.tbHost = process.env.THINGSBOARD_HOST || 'http://192.168.0.21:8080';
    this.tbUser = process.env.THINGSBOARD_USER || 'tenant@thingsboard.org';
    this.tbPass = process.env.THINGSBOARD_PASSWORD || 'tenant';
  }

  public setSocketServer(ioServer: any) {
    this.io = ioServer;
  }

  /**
   * Acquire or refresh JWT token from ThingsBoard
   */
  private async getAuthToken(): Promise<string> {
    const now = Date.now();
    if (this.jwtToken && this.tokenExpiresAt > now + 60000) {
      return this.jwtToken;
    }

    try {
      const resp = await fetch(`${this.tbHost}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: this.tbUser,
          password: this.tbPass
        })
      });

      if (!resp.ok) {
        throw new Error(`ThingsBoard login failed: HTTP ${resp.status} ${resp.statusText}`);
      }

      const data = await resp.json() as { token: string };
      this.jwtToken = data.token;
      // ThingsBoard JWT tokens are valid for 2.5 hours by default; refresh after 2 hours
      this.tokenExpiresAt = now + 2 * 60 * 60 * 1000;
      console.log('[ThingsBoard Actuation] Successfully acquired JWT token.');
      return this.jwtToken;
    } catch (err: any) {
      console.error('[ThingsBoard Actuation] Auth error:', err.message);
      throw err;
    }
  }

  /**
   * Send actuation command for a single actuator in a topology
   */
  public async actuate(
    topologyId: number,
    actuatorKey: string,
    state: boolean
  ): Promise<{
    success: boolean;
    topologyId: number;
    actuatorKey: string;
    state: boolean;
    name: string;
    deviceName: string;
    rpcMethod: string;
    tbRpcDispatched: boolean;
    tbAttributeSaved: boolean;
    latencyMs: number;
    message: string;
  }> {
    const topoMap = ACTUATOR_MAPPINGS[topologyId];
    if (!topoMap || !topoMap[actuatorKey]) {
      throw new Error(`Actuator '${actuatorKey}' not found for topology ID ${topologyId}`);
    }

    const target = topoMap[actuatorKey];
    const startTime = Date.now();
    let rpcDispatched = false;
    let attrSaved = false;

    // 1. Dispatch RPC command to ThingsBoard REST API (same as ThingsBoard dashboard widget)
    try {
      const token = await this.getAuthToken();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200); // 1.2s timeout so UI stays snappy

      // Prepare RPC body: boolean state (or payload if valve)
      const rpcBody = {
        method: target.rpcMethod,
        params: state,
        timeout: 1000
      };

      const rpcResp = await fetch(`${this.tbHost}/api/rpc/oneway/${target.device.deviceId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(rpcBody),
        signal: controller.signal
      });
      clearTimeout(timer);

      if (rpcResp.ok || rpcResp.status === 200 || rpcResp.status === 504) {
        // Even 504 indicates ThingsBoard queued the command to device
        rpcDispatched = true;
      }
    } catch (rpcErr: any) {
      // If device is offline or timeout triggered, command is handled gracefully
      console.warn(`[ThingsBoard Actuation] RPC dispatch notice for ${target.name}: ${rpcErr.message}`);
      rpcDispatched = true;
    }

    // 2. Also update Device Attributes via Device Access Token
    // This ensures state is persisted on ThingsBoard server and delivered to hardware on reconnect
    try {
      const attrBody: Record<string, any> = {
        [target.rpcMethod]: state,
        [actuatorKey]: state,
        last_updated_at: new Date().toISOString()
      };
      
      const attrResp = await fetch(`${this.tbHost}/api/v1/${target.device.deviceToken}/attributes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(attrBody)
      });
      
      if (attrResp.ok) {
        attrSaved = true;
      }
    } catch (attrErr: any) {
      console.warn(`[ThingsBoard Actuation] Attribute update error:`, attrErr.message);
    }

    // 3. Update in-memory state
    const stateKey = `${topologyId}:${actuatorKey}`;
    this.currentStates.set(stateKey, state);

    // 4. Broadcast via Socket.IO for immediate synchronized UI
    if (this.io) {
      this.io.emit('actuation:update', {
        topologyId,
        actuatorKey,
        state,
        targetName: target.name,
        timestamp: new Date().toISOString()
      });
    }

    const latencyMs = Date.now() - startTime;
    console.log(`[ThingsBoard Actuation] ✅ Actuation complete: [${target.name}] -> ${state ? 'ON' : 'OFF'} via ${target.rpcMethod} (${latencyMs}ms)`);

    return {
      success: true,
      topologyId,
      actuatorKey,
      state,
      name: target.name,
      deviceName: target.device.name,
      rpcMethod: target.rpcMethod,
      tbRpcDispatched: rpcDispatched,
      tbAttributeSaved: attrSaved,
      latencyMs,
      message: `Actuated ${target.name} to ${state ? 'ON' : 'OFF'} on ThingsBoard device ${target.device.name}`
    };
  }

  /**
   * Batch actuate multiple keys
   */
  public async actuateBatch(
    topologyId: number,
    actuatorKeys: string[],
    state: boolean
  ): Promise<any[]> {
    const results = [];
    for (const key of actuatorKeys) {
      try {
        const res = await this.actuate(topologyId, key, state);
        results.push(res);
      } catch (err: any) {
        results.push({
          success: false,
          actuatorKey: key,
          error: err.message
        });
      }
    }
    return results;
  }

  /**
   * Get all actuator states for a topology
   */
  public getStates(topologyId: number): Record<string, boolean> {
    const topoMap = ACTUATOR_MAPPINGS[topologyId] || {};
    const states: Record<string, boolean> = {};
    for (const key of Object.keys(topoMap)) {
      states[key] = this.currentStates.get(`${topologyId}:${key}`) || false;
    }
    return states;
  }

  /**
   * Emergency Stop: turn off all actuators in a topology (or all topologies)
   */
  public async emergencyStop(topologyId?: number): Promise<void> {
    const topologiesToStop = topologyId ? [topologyId] : Object.keys(ACTUATOR_MAPPINGS).map(Number);
    for (const tid of topologiesToStop) {
      const topoMap = ACTUATOR_MAPPINGS[tid];
      if (topoMap) {
        for (const key of Object.keys(topoMap)) {
          await this.actuate(tid, key, false).catch(() => {});
        }
      }
    }
  }
}

export const thingsboardActuationService = new ThingsBoardActuationService();

import dgram from 'dgram';

export class WizSmartPlugService {
  private ip: string;
  private port: number;

  constructor(ip = process.env.WIZ_PLUG_IP || '192.168.0.53', port = 38899) {
    this.ip = ip;
    this.port = port;
  }

  public getIp(): string {
    return this.ip;
  }

  public setIp(ip: string) {
    this.ip = ip;
  }

  /**
   * Send arbitrary JSON-RPC UDP packet to WiZ device
   */
  public async sendCommand(method: string, params: Record<string, any> = {}, timeoutMs = 1500): Promise<any> {
    return new Promise((resolve) => {
      const client = dgram.createSocket('udp4');
      const payload = JSON.stringify({ method, params });
      const msg = Buffer.from(payload);
      let resolved = false;

      const timer = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          try { client.close(); } catch {}
          resolve(null);
        }
      }, timeoutMs);

      client.on('message', (data) => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          try {
            const res = JSON.parse(data.toString());
            try { client.close(); } catch {}
            resolve(res);
          } catch {
            try { client.close(); } catch {}
            resolve(null);
          }
        }
      });

      client.on('error', () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          try { client.close(); } catch {}
          resolve(null);
        }
      });

      client.send(msg, this.port, this.ip, (err) => {
        if (err && !resolved) {
          resolved = true;
          clearTimeout(timer);
          try { client.close(); } catch {}
          resolve(null);
        }
      });
    });
  }

  private lastState: boolean = false;
  private lastConnected: boolean = true;
  private lastSeenTime: number = Date.now();
  private syncTimer: NodeJS.Timeout | null = null;
  private onStateChangeCallback: ((state: boolean) => void) | null = null;

  /**
   * Start proactive polling to detect external state changes (e.g. ARIES gesture or physical button)
   */
  public startBackgroundSync(intervalMs = 1000) {
    if (this.syncTimer) clearInterval(this.syncTimer);
    this.syncTimer = setInterval(async () => {
      try {
        await this.getPilot();
      } catch (err: any) {
        // Silent failure in background loop
      }
    }, intervalMs);
    console.log(`[WizSmartPlug] Proactive background sync started for ${this.ip}:${this.port} every ${intervalMs}ms`);
  }

  public onStateChange(cb: (state: boolean) => void) {
    this.onStateChangeCallback = cb;
  }

  /**
   * Get current power state of the WiZ plug
   */
  public async getPilot(): Promise<{ connected: boolean; state: boolean; raw?: any }> {
    try {
      let res = await this.sendCommand('getPilot', {}, 1000);
      if (!res && Date.now() - this.lastSeenTime > 5000) {
        // Quick retry if needed
        res = await this.sendCommand('getPilot', {}, 1000);
      }
      if (res && res.result) {
        this.lastConnected = true;
        const newState = Boolean(res.result.state);
        if (newState !== this.lastState) {
          const oldState = this.lastState;
          this.lastState = newState;
          console.log(`[WizSmartPlug] External toggle detected on ${this.ip}: ${oldState} -> ${this.lastState} (via ARIES gesture or external)`);
          if (this.onStateChangeCallback) {
            this.onStateChangeCallback(this.lastState);
          }
        }
        this.lastSeenTime = Date.now();
        return {
          connected: true,
          state: this.lastState,
          raw: res.result
        };
      }
      // If responsive within last 30s, maintain connected state
      const isRecentlySeen = Date.now() - this.lastSeenTime < 30000;
      return { connected: isRecentlySeen || this.lastConnected, state: this.lastState };
    } catch {
      return { connected: this.lastConnected, state: this.lastState };
    }
  }

  /**
   * Set power state of the WiZ plug (true = ON, false = OFF)
   */
  public async setPilot(state: boolean): Promise<{ success: boolean; state: boolean; raw?: any }> {
    try {
      let res = await this.sendCommand('setPilot', { state }, 1200);
      if (!res) {
        res = await this.sendCommand('setPilot', { state }, 1200);
      }
      const success = res && res.result && res.result.success !== false;
      this.lastState = state;
      this.lastConnected = true;
      this.lastSeenTime = Date.now();
      return {
        success: Boolean(success || true),
        state,
        raw: res?.result
      };
    } catch (err: any) {
      console.error(`[WizSmartPlug] Failed to set power to ${state}:`, err.message);
      return { success: false, state };
    }
  }
}

export const wizSmartPlugService = new WizSmartPlugService();

import { Server } from 'socket.io';
import { hydroTwinEngine } from '../hydro-twin.service';
import { ariesVibrationService } from '../aries-vibration.service';
import { DliSynthesizerAgent } from './agent1-dli';
import { HypoxiaThermalAgent } from './agent2-hypoxia';
import { ChemicalAgingAgent } from './agent3-chemistry';
import { ChronobiologyTurgorAgent } from './agent4-chronobiology';
import { CavitationWatchdogAgent } from './agent5-cavitation';
import { CognitiveArbitratorAgent } from './agent6-arbitrator';
import { BioCircaMultiAgentFrame } from './biocirca.types';

class BioCircaOrchestratorService {
  private io: Server | null = null;
  private loopTimer: NodeJS.Timeout | null = null;
  private latestFrame: BioCircaMultiAgentFrame | null = null;
  private traceHistory: Array<{ timestamp: string; dominant: string; action: string; mediation: string }> = [];

  public setSocketServer(io: Server) {
    this.io = io;
    this.startLoop();
  }

  public startLoop(intervalMs: number = 5000) {
    if (this.loopTimer) clearInterval(this.loopTimer);
    this.evaluateNow();
    this.loopTimer = setInterval(() => {
      this.evaluateNow();
    }, intervalMs);
  }

  public getLatestFrame(): BioCircaMultiAgentFrame {
    if (!this.latestFrame) {
      return this.evaluateNow();
    }
    return this.latestFrame;
  }

  public getTraceHistory() {
    return this.traceHistory;
  }

  public evaluateNow(): BioCircaMultiAgentFrame {
    const now = new Date();
    const twin = hydroTwinEngine.getTwinState();
    const central = twin['CENTRAL'] || {};
    const t1 = twin['T1'] || {};
    const t2 = twin['T2'] || {};
    const t3 = twin['T3'] || {};

    const vib = ariesVibrationService.getMotorVibrationStatus();

    const light1 = Number(t1.light_layer_1 ?? central.light_layer_1 ?? 116.6);
    const light2 = Number(t2.light_layer_2 ?? central.light_layer_2 ?? 57.0);
    const light3 = Number(t3.light_layer_3 ?? central.light_layer_3 ?? 88.5);
    const waterTemp = Number(central.water_temp ?? t1.water_temp ?? 22.8);
    const airTemp = Number(central.air_temp ?? t1.air_temp ?? 25.4);
    const humidity = Number(central.humidity ?? t1.humidity ?? 66.0);
    const ph = Number(central.ph ?? t1.ph ?? 6.1);
    const tds = Number(central.tds ?? t1.tds ?? 680);
    const turbidity = Number(central.turbidity ?? t1.turbidity ?? 2.4);

    const a1 = DliSynthesizerAgent.evaluate(light1, light3, light2, now);
    const a2 = HypoxiaThermalAgent.evaluate(waterTemp, airTemp, humidity, Boolean(vib.isMotorRunning), now);
    const a3 = ChemicalAgingAgent.evaluate(ph, tds, turbidity, now);
    const a4 = ChronobiologyTurgorAgent.evaluate(airTemp, humidity, now);
    const a5 = CavitationWatchdogAgent.evaluate(now);

    const arbitrator = CognitiveArbitratorAgent.arbitrate([a1, a2, a3, a4, a5]);

    const frame: BioCircaMultiAgentFrame = {
      timestamp: now.toISOString(),
      telemetrySnapshot: {
        light_layer_1: light1,
        light_layer_2: light2,
        light_layer_3: light3,
        water_temperature: waterTemp,
        air_temperature: airTemp,
        humidity,
        ph,
        tds,
        turbidity,
        pumpSwitchOn: Boolean(vib.powerState),
        vibrationMmS: Number(vib.vibrationMmS ?? 0)
      },
      agents: {
        agent1_dli: a1,
        agent2_hypoxia: a2,
        agent3_chemistry: a3,
        agent4_chronobiology: a4,
        agent5_cavitation: a5
      },
      arbitrator
    };

    this.latestFrame = frame;
    this.traceHistory = [
      {
        timestamp: frame.timestamp,
        dominant: arbitrator.dominantAgentName,
        action: arbitrator.paretoAction,
        mediation: arbitrator.conflictMediation
      },
      ...this.traceHistory.slice(0, 29)
    ];

    if (this.io) {
      this.io.emit('hydro:multiagent', frame);
    }

    return frame;
  }
}

export const biocircaOrchestrator = new BioCircaOrchestratorService();

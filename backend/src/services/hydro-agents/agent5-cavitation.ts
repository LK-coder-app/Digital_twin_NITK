import { ariesVibrationService } from '../aries-vibration.service';
import { AgentProposal, AgentSeverity } from './biocirca.types';

/**
 * Agent 5: Hydro-Mechanical Cavitation & Pipe Impedance Watchdog
 * Diagnostics Matrix:
 * - Switch OFF & Vib < 0.5 mm/s        -> Motor Idle (Normal)
 * - Switch ON  & Vib < 1.0 mm/s        -> Critical Malfunction (Power ON, No Rotation / Unplugged)
 * - Switch ON  & Vib 1.0 - 3.4 mm/s    -> Cavitation / Airlock Hazard (Warning)
 * - Switch ON  & Vib 3.5 - 9.5 mm/s    -> Laminar Full Pumping (Confirmed Normal)
 */
export class CavitationWatchdogAgent {
  public static evaluate(now: Date = new Date()): AgentProposal {
    const vib = ariesVibrationService.getMotorVibrationStatus();
    const switchOn = Boolean(vib.powerState);
    const mmS = Number(vib.vibrationMmS ?? 0);

    let acousticState = 'Motor Idle (Normal)';
    let severity: AgentSeverity = 'NORMAL';
    let urgencyScore = 10;
    let interlockTriggered = false;
    let recommendedAction = 'Pump idle; no mechanical risk.';

    if (!switchOn && mmS < 0.5) {
      acousticState = 'Motor Idle (Normal)';
      severity = 'NORMAL';
      urgencyScore = 10;
      recommendedAction = 'Switch OFF & zero pipe vibration confirmed.';
    } else if (switchOn && mmS < 1.0) {
      acousticState = 'Critical Malfunction (Power ON, No Rotation / Unplugged)';
      severity = 'CRITICAL';
      urgencyScore = 98;
      interlockTriggered = true;
      recommendedAction = 'EMERGENCY HARDWARE INTERLOCK: Cut WiZ pump relay to prevent dry-run / stalled motor.';
    } else if (switchOn && mmS >= 1.0 && mmS < 3.5) {
      acousticState = 'Cavitation / Airlock Hazard (Warning)';
      severity = 'WARNING';
      urgencyScore = 84;
      recommendedAction = 'Pulse-purge pipe airlock for 15s and check reservoir intake submergence.';
    } else if (switchOn && mmS >= 3.5 && mmS <= 9.5) {
      acousticState = 'Laminar Full Pumping (Confirmed Normal)';
      severity = 'NORMAL';
      urgencyScore = 15;
      recommendedAction = 'Verified laminar fluid movement across circulation manifold.';
    } else {
      acousticState = 'Abnormal Mechanical Resonance';
      severity = 'WARNING';
      urgencyScore = 75;
      recommendedAction = 'Inspect pump impeller mount for excessive vibration (>9.5 mm/s).';
    }

    return {
      agentId: 'agent5',
      agentName: 'Hydro-Mechanical Cavitation Watchdog',
      domain: 'Fluid Mechanics & Vibration',
      severity,
      urgencyScore,
      voteWeight: 0,
      headline: `${acousticState} (${mmS.toFixed(2)} mm/s)`,
      recommendedAction,
      metrics: {
        switchOn,
        vibrationMmS: Number(mmS.toFixed(2)),
        acousticState,
        interlockTriggered,
        board: vib.board || 'ARIES IoT v2'
      },
      timestamp: now.toISOString()
    };
  }
}

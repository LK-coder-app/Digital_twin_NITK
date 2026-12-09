import { AgentProposal, AgentSeverity } from './biocirca.types';

/**
 * Agent 1: 3-Layer Canopy Penetration & Vertical DLI Synthesizer
 * - PAR ≈ Lux / 54.0 (µmol·m⁻²·s⁻¹)
 * - DLI(t) = ∫ PAR(t) dt × 10⁻⁶ × 3600 (mol·m⁻²·day⁻¹)
 * - Canopy Extinction k = -ln(Lux_bottom / Lux_top) / z_canopy
 */
export class DliSynthesizerAgent {
  private static currentDayKey = '';
  private static dliAccum = { l1: 0, l2: 0, l3: 0 };
  private static lastTickMs = Date.now();

  public static evaluate(
    luxTop: number,
    luxMid: number,
    luxBottom: number,
    now: Date = new Date()
  ): AgentProposal {
    const dayKey = now.toISOString().slice(0, 10);
    if (dayKey !== this.currentDayKey) {
      this.currentDayKey = dayKey;
      this.dliAccum = { l1: 0, l2: 0, l3: 0 };
    }

    const dtHours = Math.min(0.25, Math.max(0.0005, (now.getTime() - this.lastTickMs) / 3600000));
    this.lastTickMs = now.getTime();

    const safeTop = Math.max(1, luxTop);
    const safeMid = Math.max(1, luxMid);
    const safeBottom = Math.max(1, luxBottom);

    const par1 = safeTop / 54.0;
    const par2 = safeMid / 54.0;
    const par3 = safeBottom / 54.0;

    // Accumulate daily DLI (mol/m²/day)
    this.dliAccum.l1 += par1 * dtHours * 3600 * 1e-6;
    this.dliAccum.l2 += par2 * dtHours * 3600 * 1e-6;
    this.dliAccum.l3 += par3 * dtHours * 3600 * 1e-6;

    // Vertical canopy extinction k over z_canopy = 0.6 m
    const zCanopyM = 0.6;
    const k = Number((-Math.log(Math.min(safeTop, safeBottom) / safeTop) / zCanopyM).toFixed(3));

    const targetDli = 14.0; // Optimal lettuce DLI (mol/m²/day)
    const hour = now.getHours();
    const isDaytime = hour >= 6 && hour < 20;

    let severity: AgentSeverity = 'NORMAL';
    let urgencyScore = 15;
    let headline = `Canopy k=${k} m⁻¹ | Top PAR=${par1.toFixed(1)} µmol/m²/s`;
    let recommendedAction = 'Maintain current 3-layer photoperiod ramp.';

    if (par1 > 380) {
      severity = 'WARNING';
      urgencyScore = 62;
      headline = `Upper canopy light hotspot (${par1.toFixed(0)} µmol/m²/s)`;
      recommendedAction = 'Dim Layer 1 LEDs by 15% to prevent photoinhibition/tipburn.';
    } else if (isDaytime && k > 2.0 && par3 < 35) {
      severity = 'ADVISORY';
      urgencyScore = 44;
      headline = `Lower canopy starvation (k=${k}, L3 PAR=${par3.toFixed(1)})`;
      recommendedAction = 'Boost Layer 3 supplemental side-lighting or extend photoperiod +1h.';
    } else if (this.dliAccum.l1 >= targetDli) {
      severity = 'NORMAL';
      urgencyScore = 25;
      headline = `Daily DLI target reached (${this.dliAccum.l1.toFixed(2)} mol/m²/d)`;
      recommendedAction = 'Transition to dark respiration window once photoperiod completes.';
    }

    return {
      agentId: 'agent1',
      agentName: '3-Layer DLI Synthesizer',
      domain: 'Canopy Photobiology',
      severity,
      urgencyScore,
      voteWeight: 0,
      headline,
      recommendedAction,
      metrics: {
        parTop: Number(par1.toFixed(1)),
        parMid: Number(par2.toFixed(1)),
        parBottom: Number(par3.toFixed(1)),
        dliL1: Number(this.dliAccum.l1.toFixed(3)),
        dliL2: Number(this.dliAccum.l2.toFixed(3)),
        dliL3: Number(this.dliAccum.l3.toFixed(3)),
        extinctionK: k
      },
      timestamp: now.toISOString()
    };
  }
}

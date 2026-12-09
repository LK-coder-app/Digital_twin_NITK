import { AgentProposal, AgentSeverity } from './biocirca.types';

/**
 * Agent 3: Solution Ionic Drift & Chemical Aging Forecaster
 * - Buffer capacity β = |ΔpH / Δt|⁻¹
 * - Exudate Autotoxicity = α1 * Turbidity + α2 * (ΔTDS / TDS_init)
 * - Predictive Days-to-Flush countdown
 */
export class ChemicalAgingAgent {
  private static tdsInit: number | null = null;
  private static lastPh: number | null = null;
  private static lastSampleMs: number | null = null;
  private static startMs = Date.now();

  public static evaluate(
    ph: number,
    tds: number,
    turbidity: number,
    now: Date = new Date()
  ): AgentProposal {
    const safeTds = Math.max(50, tds);
    if (this.tdsInit === null) this.tdsInit = safeTds;

    const dtHours = this.lastSampleMs
      ? Math.max(0.01, (now.getTime() - this.lastSampleMs) / 3600000)
      : 1.0;
    const dPh = this.lastPh !== null ? Math.abs(ph - this.lastPh) : 0.05;

    this.lastPh = ph;
    this.lastSampleMs = now.getTime();

    // Buffer capacity β (higher = more stable pH)
    const driftRate = Math.max(0.01, dPh / dtHours);
    const bufferCapacity = Number(Math.min(50, 1 / driftRate).toFixed(2));

    // Exudate autotoxicity index (0..100 normalized)
    const alpha1 = 0.02;
    const alpha2 = 25.0;
    const tdsDriftRatio = Math.abs(safeTds - this.tdsInit) / Math.max(this.tdsInit, 100);
    const autotoxicity = Number(Math.min(100, alpha1 * turbidity + alpha2 * tdsDriftRatio).toFixed(2));

    const runDays = Number(((now.getTime() - this.startMs) / 86400000).toFixed(2));
    const maxCycleDays = 14;
    const penaltyDays = (autotoxicity / 100) * 6 + (ph < 5.2 || ph > 6.9 ? 2.5 : 0);
    const daysToFlush = Number(Math.max(0.5, maxCycleDays - runDays - penaltyDays).toFixed(1));

    let severity: AgentSeverity = 'NORMAL';
    let urgencyScore = 20;
    let headline = `Buffer β=${bufferCapacity} | Autotoxicity=${autotoxicity} | Flush in ${daysToFlush}d`;
    let recommendedAction = 'Solution chemistry stable — continue smart partial top-off without dumping.';

    if (daysToFlush <= 1.5 || autotoxicity >= 65) {
      severity = 'CRITICAL';
      urgencyScore = 80;
      headline = `Chemical aging limit reached (Flush in ${daysToFlush}d, Autotoxicity=${autotoxicity})`;
      recommendedAction = 'Schedule partial 40% reservoir renewal and pH buffer reset.';
    } else if (ph < 5.3 || ph > 6.8 || autotoxicity >= 35) {
      severity = 'WARNING';
      urgencyScore = 58;
      headline = `Ionic drift detected: pH=${ph.toFixed(2)}, TDS=${tds.toFixed(0)} ppm, Flush in ${daysToFlush}d`;
      recommendedAction = 'Micro-dose pH buffer (0.5 mL/50L per 0.1 pH) and monitor TDS drift.';
    }

    return {
      agentId: 'agent3',
      agentName: 'Ionic Drift & Chemical Aging',
      domain: 'Aqueous Chemistry',
      severity,
      urgencyScore,
      voteWeight: 0,
      headline,
      recommendedAction,
      metrics: {
        bufferCapacityBeta: bufferCapacity,
        autotoxicityIndex: autotoxicity,
        daysToFlush,
        cumulativeRunDays: runDays,
        ph: Number(ph.toFixed(2)),
        tds: Number(tds.toFixed(1))
      },
      timestamp: now.toISOString()
    };
  }
}

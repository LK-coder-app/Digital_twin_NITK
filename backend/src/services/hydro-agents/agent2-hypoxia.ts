import { AgentProposal, AgentSeverity } from './biocirca.types';

/**
 * Agent 2: Henry's Law Dissolved Oxygen & Thermal Decoupling
 * - DO_sat(T_w) = 14.652 - 0.41022*T_w + 0.007991*T_w^2 - 0.000077774*T_w^3 (mg/L)
 * - ΔT = T_water - T_air
 * - Q10 respiration flux doubles every 10°C rise above 20°C
 */
export class HypoxiaThermalAgent {
  public static evaluate(
    waterTempC: number,
    airTempC: number,
    humidityPct: number,
    pumpRunning: boolean,
    now: Date = new Date()
  ): AgentProposal {
    const tw = Math.min(40, Math.max(5, waterTempC));
    const ta = Math.min(45, Math.max(5, airTempC));

    const doSat =
      14.652 -
      0.41022 * tw +
      0.007991 * tw * tw -
      0.000077774 * tw * tw * tw;

    // Effective DO drops if circulation/aeration pump is off
    const effectiveDo = pumpRunning ? doSat * 0.94 : doSat * 0.68;
    const deltaT = Number((tw - ta).toFixed(2));
    const q10RespirationFlux = Number(Math.pow(2, (tw - 20) / 10).toFixed(2));

    let urgencyScore = 15;
    let severity: AgentSeverity = 'NORMAL';
    let headline = `DO_sat=${doSat.toFixed(2)} mg/L | Eff DO=${effectiveDo.toFixed(2)} mg/L | Q10=${q10RespirationFlux}x`;
    let recommendedAction = 'Root-zone oxygen saturation within safe biothermodynamic band.';

    if (effectiveDo < 5.5 || tw >= 28) {
      severity = 'CRITICAL';
      urgencyScore = 92;
      headline = `Severe hypoxia risk: DO=${effectiveDo.toFixed(2)} mg/L at ${tw.toFixed(1)}°C (Q10=${q10RespirationFlux}x)`;
      recommendedAction = 'Command immediate high-duty oxygenation pulse bursts & activate reservoir chilling.';
    } else if (effectiveDo < 6.8 || tw >= 24.5) {
      severity = 'WARNING';
      urgencyScore = 72;
      headline = `Thermal DO decoupling: T_w=${tw.toFixed(1)}°C, ΔT=${deltaT}°C, DO=${effectiveDo.toFixed(2)} mg/L`;
      recommendedAction = 'Increase aeration/pump pulse frequency to offset elevated root respiration.';
    } else if (humidityPct > 85 && deltaT < -3) {
      severity = 'ADVISORY';
      urgencyScore = 40;
      headline = `Condensation/low-VPD thermal lag (RH=${humidityPct.toFixed(0)}%, ΔT=${deltaT}°C)`;
      recommendedAction = 'Monitor afternoon heat spike and maintain continuous circulation.';
    }

    return {
      agentId: 'agent2',
      agentName: "Henry's Law DO & Thermal",
      domain: 'Biothermodynamics',
      severity,
      urgencyScore,
      voteWeight: 0,
      headline,
      recommendedAction,
      metrics: {
        doSatMgL: Number(doSat.toFixed(2)),
        effectiveDoMgL: Number(effectiveDo.toFixed(2)),
        thermalGradientC: deltaT,
        q10Flux: q10RespirationFlux,
        waterTempC: Number(tw.toFixed(2)),
        airTempC: Number(ta.toFixed(2))
      },
      timestamp: now.toISOString()
    };
  }
}

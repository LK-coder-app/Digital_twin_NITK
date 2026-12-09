import { prisma } from '../../../lib/prisma';
import {
  CROP_RECIPES,
  CropName,
  SafetyBounds,
  ScenarioParameters,
  SimulationStepPoint,
  TwinSimulationResult
} from './mas1-types';
import { callOllamaJson, getLiveLayerSnapshots } from './mas1-telemetry.helper';

export class SimulationAgent {
  /**
   * Runs the scenario in the Digital Twin physics/biochemical model first
   * using live telemetry as t=0 baseline, predicting outcome and risk.
   */
  public static async simulateScenario(scenarioId: number) {
    const scenario = await prisma.scenarioLibrary.findUnique({ where: { id: scenarioId } });
    if (!scenario) throw new Error(`Scenario #${scenarioId} not found`);

    const params = scenario.parameters as unknown as ScenarioParameters;
    const bounds = scenario.safetyBounds as unknown as SafetyBounds;
    const crop = (CROP_RECIPES[scenario.cropType as CropName] ? scenario.cropType : 'Lettuce') as CropName;
    const recipe = CROP_RECIPES[crop];

    const snapshots = await getLiveLayerSnapshots();
    const layerSnap = snapshots[params.targetLayer || 'T2'] || snapshots.CENTRAL;

    // Guard against uncalibrated/offline zeros in live sensor data when seeding physics baseline
    const initPh = layerSnap.ph >= 3.5 && layerSnap.ph <= 9.5 ? layerSnap.ph : 6.1;
    const initTds = layerSnap.tds >= 100 ? layerSnap.tds : (recipe.tdsRange[0] + recipe.tdsRange[1]) / 2;
    const initWaterTemp = layerSnap.waterTemp > 5 && layerSnap.waterTemp < 45 ? layerSnap.waterTemp : 22.5;
    const initAirTemp = layerSnap.airTemp > 5 && layerSnap.airTemp < 50 ? layerSnap.airTemp : 24.5;
    const initLight = layerSnap.lightLux >= 50 ? layerSnap.lightLux : recipe.lightOptimalLux * 0.75;

    const totalHours = Math.min(Math.max(scenario.durationHours || 24, 1), 168);
    const stepSize = totalHours > 48 ? 4 : 1;
    const trajectory: SimulationStepPoint[] = [];
    const violations = new Set<string>();

    let curPh = initPh;
    let curTds = initTds;
    let curWaterTemp = initWaterTemp;
    let curAirTemp = initAirTemp;
    let curLight = initLight;
    let curHealth = this.scoreHealth(curPh, curTds, curWaterTemp, curAirTemp, curLight, recipe);
    const initialHealth = curHealth;
    const initialGrowth = this.scoreGrowth(curHealth, curLight, curTds, recipe);

    for (let h = 0; h <= totalHours; h += stepSize) {
      const progress = totalHours > 0 ? h / totalHours : 1;
      const isNightHour = h % 24 >= 18 || h % 24 < 6;
      const modeActive =
        params.photoperiodMode === 'continuous' ||
        (params.photoperiodMode === 'night' && isNightHour) ||
        (params.photoperiodMode === 'day' && !isNightHour);

      // Apply scenario perturbation smoothly over active windows
      const factor = modeActive ? Math.min(1, progress * 1.4) : progress * 0.5;
      const targetTds = params.tdsTargetPpm ?? initTds * (1 + (params.tdsDeltaPct || 0) / 100);
      curTds = initTds + (targetTds - initTds) * factor;

      // Transpiration concentrates TDS during high air temp + active light
      if (!isNightHour && curAirTemp > 27) {
        curTds += 3.5 * stepSize;
      }

      const targetPh = params.phTarget ?? initPh + (params.phDelta || 0);
      curPh = initPh + (targetPh - initPh) * factor + 0.015 * Math.sin(h / 4);

      curWaterTemp = initWaterTemp + (params.waterTempDeltaC || 0) * factor;
      curAirTemp = initAirTemp + (params.airTempDeltaC || 0) * factor;

      const lightMult = isNightHour ? 0.05 : 1 + (params.lightIntensityDeltaPct || 0) / 100;
      curLight = Math.max(0, initLight * lightMult);

      // Dissolved Oxygen (mg/L) decreases as water warms or pump duty drops
      const pumpFactor = (params.pumpDutyCyclePct ?? 100) / 100;
      const doMgL = Math.max(2.0, (10.5 - 0.16 * curWaterTemp) * (0.4 + 0.6 * pumpFactor));

      curHealth = this.scoreHealth(curPh, curTds, curWaterTemp, curAirTemp, curLight, recipe, doMgL);
      const curGrowth = this.scoreGrowth(curHealth, curLight, curTds, recipe);

      // Check safety bounds
      if (curPh < bounds.phMin || curPh > bounds.phMax) {
        violations.add(`pH ${curPh.toFixed(2)} outside safety bounds [${bounds.phMin}, ${bounds.phMax}]`);
      }
      if (curTds < bounds.tdsMin || curTds > bounds.tdsMax) {
        violations.add(`TDS ${curTds.toFixed(0)} ppm outside safety bounds [${bounds.tdsMin}, ${bounds.tdsMax}]`);
      }
      if (curWaterTemp > bounds.waterTempMaxC) {
        violations.add(`Water temp ${curWaterTemp.toFixed(1)}°C exceeds ${bounds.waterTempMaxC}°C limit`);
      }
      if (curHealth < bounds.minHealthScore) {
        violations.add(`Health score ${curHealth.toFixed(1)}% dropped below ${bounds.minHealthScore}%`);
      }

      trajectory.push({
        hour: h,
        ph: Number(curPh.toFixed(2)),
        tds: Number(curTds.toFixed(1)),
        waterTemp: Number(curWaterTemp.toFixed(2)),
        airTemp: Number(curAirTemp.toFixed(2)),
        lightLux: Number(curLight.toFixed(0)),
        dissolvedOxygenMgL: Number(doMgL.toFixed(2)),
        healthScore: Number(curHealth.toFixed(1)),
        growthRate: Number(curGrowth.toFixed(2))
      });
    }

    const last = trajectory[trajectory.length - 1];
    const healthDeltaPct = Number((last.healthScore - initialHealth).toFixed(1));
    const growthDeltaPct = Number((((last.growthRate - initialGrowth) / Math.max(initialGrowth, 0.1)) * 100).toFixed(1));

    // Calculate risk score (0-100)
    const violationList = Array.from(violations);
    let riskScore = violationList.length * 22;
    if (last.healthScore < 70) riskScore += (70 - last.healthScore) * 0.8;
    if (last.dissolvedOxygenMgL < 6.0) riskScore += (6.0 - last.dissolvedOxygenMgL) * 12;
    riskScore = Number(Math.min(100, Math.max(5, riskScore)).toFixed(1));

    const riskLevel =
      riskScore >= 75 ? 'CRITICAL' : riskScore >= 45 ? 'HIGH' : riskScore >= 22 ? 'MEDIUM' : 'LOW';

    const dosingActions = this.buildDosingActions(last, recipe);

    // Optional LLM narrative enrichment
    const llmSummary = await callOllamaJson<{ reasoning?: string }>(
      'You are the MAS-1 Simulation Agent. Return ONLY JSON {"reasoning":"2-sentence biochemical assessment"}.',
      `Scenario: ${scenario.title}. Crop: ${crop}. Initial Health ${initialHealth}% -> Final Health ${last.healthScore}%, Risk ${riskLevel} (${riskScore}/100). Violations: ${violationList.join('; ') || 'None'}.`
    );

    const reasoning =
      llmSummary?.reasoning ||
      `Digital Twin simulated ${totalHours}h on ${params.targetLayer} (${params.photoperiodMode} mode). Projected health: ${initialHealth}% → ${last.healthScore}% (${healthDeltaPct >= 0 ? '+' : ''}${healthDeltaPct}%), final TDS ${last.tds} ppm, pH ${last.ph}, DO ${last.dissolvedOxygenMgL} mg/L. Risk assessed as ${riskLevel} (${riskScore}/100).`;

    const result: TwinSimulationResult = {
      baselineSnapshot: {
        layer: params.targetLayer,
        rawLivePh: layerSnap.ph,
        rawLiveTds: layerSnap.tds,
        calibratedInitPh: initPh,
        calibratedInitTds: initTds,
        initWaterTemp,
        initAirTemp,
        initLight
      },
      predictedTrajectory: trajectory,
      predictedOutcome: {
        initialHealth: Number(initialHealth.toFixed(1)),
        finalHealth: last.healthScore,
        healthDeltaPct,
        initialGrowthRate: Number(initialGrowth.toFixed(2)),
        finalGrowthRate: last.growthRate,
        growthDeltaPct,
        finalPh: last.ph,
        finalTds: last.tds,
        finalWaterTemp: last.waterTemp,
        dosingActions
      },
      riskScore,
      riskLevel,
      safetyViolations: violationList,
      reasoning
    };

    const run = await prisma.scenarioSimulationRun.create({
      data: {
        scenarioId: scenario.id,
        baselineSnapshot: result.baselineSnapshot as any,
        predictedTrajectory: result.predictedTrajectory as any,
        predictedOutcome: result.predictedOutcome as any,
        riskScore: result.riskScore,
        riskLevel: result.riskLevel,
        safetyViolations: result.safetyViolations as any,
        reasoning: result.reasoning
      }
    });

    await prisma.scenarioLibrary.update({
      where: { id: scenario.id },
      data: { status: scenario.status === 'draft' ? 'simulated' : scenario.status }
    });

    return { simulationRun: run, result };
  }

  private static scoreHealth(
    ph: number,
    tds: number,
    waterTemp: number,
    airTemp: number,
    light: number,
    recipe: (typeof CROP_RECIPES)[CropName],
    doMgL: number = 7.5
  ): number {
    let score = 96;
    const phMid = (recipe.phRange[0] + recipe.phRange[1]) / 2;
    score -= Math.max(0, Math.abs(ph - phMid) - 0.35) * 18;

    if (tds < recipe.tdsRange[0]) score -= ((recipe.tdsRange[0] - tds) / recipe.tdsRange[0]) * 28;
    else if (tds > recipe.tdsRange[1]) score -= ((tds - recipe.tdsRange[1]) / recipe.tdsRange[1]) * 32;

    if (waterTemp > recipe.waterTempMaxC) score -= (waterTemp - recipe.waterTempMaxC) * 5.5;
    if (airTemp > recipe.airTempRange[1]) score -= (airTemp - recipe.airTempRange[1]) * 3.0;
    if (doMgL < 6.0) score -= (6.0 - doMgL) * 10;
    if (light > recipe.lightOptimalLux * 1.6) score -= 5;

    return Math.min(100, Math.max(15, score));
  }

  private static scoreGrowth(
    health: number,
    light: number,
    tds: number,
    recipe: (typeof CROP_RECIPES)[CropName]
  ): number {
    const lightFactor = Math.min(1.15, Math.max(0.35, light / recipe.lightOptimalLux));
    const tdsMid = (recipe.tdsRange[0] + recipe.tdsRange[1]) / 2;
    const nutrientFactor = Math.max(0.4, 1 - Math.abs(tds - tdsMid) / (tdsMid * 1.5));
    return (health / 100) * 1.8 * lightFactor * nutrientFactor;
  }

  private static buildDosingActions(
    last: SimulationStepPoint,
    recipe: (typeof CROP_RECIPES)[CropName]
  ): string[] {
    const actions: string[] = [];
    if (last.ph > recipe.phRange[1]) {
      const ml = Number((((last.ph - recipe.phRange[1]) / 0.1) * 0.5).toFixed(1));
      actions.push(`Dose ~${ml} mL Phosphoric Acid (pH Down) per 50L reservoir`);
    } else if (last.ph < recipe.phRange[0]) {
      const ml = Number((((recipe.phRange[0] - last.ph) / 0.1) * 0.5).toFixed(1));
      actions.push(`Dose ~${ml} mL KOH (pH Up) per 50L reservoir`);
    }
    if (last.tds < recipe.tdsRange[0]) {
      const ml = Math.round(((recipe.tdsRange[0] - last.tds) / 15) * 10);
      actions.push(`Dose ~${ml} mL Stock A+B Nutrients to reach ${recipe.tdsRange[0]} ppm`);
    } else if (last.tds > recipe.tdsRange[1]) {
      const liters = Number(((last.tds - recipe.tdsRange[1]) / 15).toFixed(1));
      actions.push(`Add ~${liters} L RO fresh water to dilute TDS below ${recipe.tdsRange[1]} ppm`);
    }
    if (actions.length === 0) actions.push('No corrective dosing required — within optimal crop envelope.');
    return actions;
  }
}

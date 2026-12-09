import { prisma } from '../../../lib/prisma';
import { HydroLayerSlug, LayerSnapshot } from './mas1-types';
import { callOllamaJson, getLiveLayerSnapshots } from './mas1-telemetry.helper';

export class AnalystAgent {
  /**
   * Compares actual live/post-experiment telemetry on the test and control layers
   * against the SimulationAgent's predicted outcome, and writes a finding with confidence.
   */
  public static async evaluateExperiment(experimentId: number) {
    const experiment = await prisma.scenarioExperiment.findUnique({
      where: { id: experimentId },
      include: {
        scenario: {
          include: {
            simulationRuns: { orderBy: { createdAt: 'desc' }, take: 1 }
          }
        }
      }
    });

    if (!experiment) throw new Error(`Experiment #${experimentId} not found`);

    const latestSim = experiment.scenario.simulationRuns[0];
    const predicted = (latestSim?.predictedOutcome || {}) as Record<string, any>;
    const snapshots = await getLiveLayerSnapshots();

    const actualTest = snapshots[experiment.testLayer as HydroLayerSlug] || snapshots.T2;
    const actualControl = snapshots[experiment.controlLayer as HydroLayerSlug] || snapshots.T1;
    const baselineTest = experiment.baselineTestMetrics as unknown as LayerSnapshot;
    const baselineControl = experiment.baselineControlMetrics as unknown as LayerSnapshot;

    // Compare actual TDS & pH & waterTemp deltas against predicted final values
    const predPh = Number(predicted.finalPh ?? actualTest.ph);
    const predTds = Number(predicted.finalTds ?? actualTest.tds);
    const predWaterTemp = Number(predicted.finalWaterTemp ?? actualTest.waterTemp);

    const phErrPct = Math.abs(actualTest.ph - predPh) / Math.max(predPh, 1) * 100;
    const tdsErrPct = Math.abs(actualTest.tds - predTds) / Math.max(predTds, 50) * 100;
    const tempErrPct = Math.abs(actualTest.waterTemp - predWaterTemp) / Math.max(predWaterTemp, 10) * 100;
    const predictionErrorPct = Number(((phErrPct + tdsErrPct + tempErrPct) / 3).toFixed(2));

    // Treatment vs control shift
    const testTdsShift = actualTest.tds - (baselineTest?.tds ?? actualTest.tds);
    const controlTdsShift = actualControl.tds - (baselineControl?.tds ?? actualControl.tds);
    const netTdsEffect = Number((testTdsShift - controlTdsShift).toFixed(2));

    const testTempShift = actualTest.waterTemp - (baselineTest?.waterTemp ?? actualTest.waterTemp);
    const elapsedMins = Math.max(1, (Date.now() - new Date(experiment.startedAt).getTime()) / 60000);

    let verdict: 'CONFIRMED' | 'PARTIAL' | 'REFUTED' | 'INCONCLUSIVE' = 'PARTIAL';
    if (elapsedMins < 2 && Math.abs(netTdsEffect) < 1 && Math.abs(testTempShift) < 0.2) {
      verdict = 'INCONCLUSIVE';
    } else if (predictionErrorPct <= 8) {
      verdict = 'CONFIRMED';
    } else if (predictionErrorPct <= 20) {
      verdict = 'PARTIAL';
    } else {
      verdict = 'REFUTED';
    }

    // Confidence scales inversely with prediction error and increases with observation window
    const timeFactor = Math.min(1, 0.55 + elapsedMins / 120);
    const accuracyFactor = Math.max(0.2, 1 - predictionErrorPct / 50);
    const confidence = Number(Math.min(0.98, Math.max(0.25, timeFactor * accuracyFactor)).toFixed(2));

    const llmInsight = await callOllamaJson<{ findingSummary?: string; nextRecommendation?: string }>(
      'You are the MAS-1 Analyst Agent. Return ONLY JSON {"findingSummary":"...", "nextRecommendation":"..."}.',
      `Scenario: ${experiment.scenario.title}. Test=${experiment.testLayer}, Control=${experiment.controlLayer}. Predicted final TDS=${predTds}, pH=${predPh}, WaterTemp=${predWaterTemp}. Actual Test: TDS=${actualTest.tds}, pH=${actualTest.ph}, WaterTemp=${actualTest.waterTemp}. Prediction error=${predictionErrorPct}%, Verdict=${verdict}.`
    );

    const findingSummary =
      llmInsight?.findingSummary ||
      `Compared ${experiment.testLayer} (treatment) vs ${experiment.controlLayer} (control) after ${elapsedMins.toFixed(1)} min. ` +
      `Actual ${experiment.testLayer} readings: TDS ${actualTest.tds} ppm (net vs control: ${netTdsEffect >= 0 ? '+' : ''}${netTdsEffect} ppm), ` +
      `pH ${actualTest.ph}, water temp ${actualTest.waterTemp}°C. Mean prediction error vs twin simulation: ${predictionErrorPct}% → ${verdict}.`;

    const nextRecommendation =
      llmInsight?.nextRecommendation ||
      (verdict === 'CONFIRMED'
        ? `Promote scenario #${experiment.scenarioId} (${experiment.scenario.title}) to verified playbook or test a tighter +5% refinement.`
        : verdict === 'INCONCLUSIVE'
          ? `Keep experiment #${experiment.id} running longer (at least 15-60 mins of live telemetry) before re-evaluating.`
          : `Create v${experiment.scenario.version + 1} with adjusted dosing/thermal deltas to reduce ${predictionErrorPct}% model divergence.`);

    const finding = await prisma.scenarioFinding.create({
      data: {
        scenarioId: experiment.scenarioId,
        experimentId: experiment.id,
        predictedSummary: predicted as any,
        actualTestMetrics: actualTest as any,
        actualControlMetrics: actualControl as any,
        predictionErrorPct,
        verdict,
        confidence,
        findingSummary,
        nextRecommendation
      }
    });

    await prisma.scenarioExperiment.update({
      where: { id: experiment.id },
      data: { status: 'completed', endedAt: new Date() }
    });

    return finding;
  }
}

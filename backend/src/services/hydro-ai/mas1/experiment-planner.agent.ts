import { prisma } from '../../../lib/prisma';
import { HydroLayerSlug, LayerSnapshot, ScenarioParameters } from './mas1-types';
import { getLiveLayerSnapshots } from './mas1-telemetry.helper';

export class ExperimentPlannerAgent {
  /**
   * Selects the optimal test layer (treatment) and control layer (baseline)
   * across T1-T4 by comparing live telemetry parity, then records the experiment plan.
   */
  public static async planExperiment(
    scenarioId: number,
    options?: {
      simulationRunId?: number;
      preferredTestLayer?: HydroLayerSlug;
      preferredControlLayer?: HydroLayerSlug;
      autoStart?: boolean;
    }
  ) {
    const scenario = await prisma.scenarioLibrary.findUnique({ where: { id: scenarioId } });
    if (!scenario) throw new Error(`Scenario #${scenarioId} not found`);

    const params = scenario.parameters as unknown as ScenarioParameters;
    const snapshots = await getLiveLayerSnapshots();
    const trayLayers: HydroLayerSlug[] = ['T1', 'T2', 'T3', 'T4'];

    // Pick test layer: explicit override > scenario targetLayer (if T1-T4) > T2
    const candidateTest = options?.preferredTestLayer || params.targetLayer;
    const testLayer: HydroLayerSlug = trayLayers.includes(candidateTest) ? candidateTest : 'T2';
    const testSnap = snapshots[testLayer];

    // Pick control layer: explicit override > closest baseline match among remaining trays
    let controlLayer: HydroLayerSlug = options?.preferredControlLayer && options.preferredControlLayer !== testLayer
      ? options.preferredControlLayer
      : 'T1';

    let bestDistance = Number.POSITIVE_INFINITY;
    if (!options?.preferredControlLayer) {
      for (const candidate of trayLayers) {
        if (candidate === testLayer) continue;
        const d = this.baselineDistance(testSnap, snapshots[candidate]);
        if (d < bestDistance) {
          bestDistance = d;
          controlLayer = candidate;
        }
      }
    } else {
      bestDistance = this.baselineDistance(testSnap, snapshots[controlLayer]);
    }

    const controlSnap = snapshots[controlLayer];
    const selectionReason =
      `Assigned ${testLayer} as TREATMENT (matches scenario target ${params.targetLayer}) and ` +
      `${controlLayer} as CONTROL (closest live baseline parity across pH, TDS, water temp, and lux; ` +
      `normalized divergence = ${bestDistance.toFixed(3)}).`;

    const experiment = await prisma.scenarioExperiment.create({
      data: {
        scenarioId: scenario.id,
        simulationRunId: options?.simulationRunId ?? null,
        testbedName: 'Hydroponics',
        testLayer,
        controlLayer,
        selectionReason,
        baselineTestMetrics: testSnap as any,
        baselineControlMetrics: controlSnap as any,
        status: options?.autoStart ? 'running' : 'planned'
      }
    });

    if (options?.autoStart) {
      await prisma.scenarioLibrary.update({
        where: { id: scenario.id },
        data: { status: 'active' }
      });
    }

    return experiment;
  }

  /**
   * Computes normalized Euclidean distance between two layers' live baselines.
   */
  private static baselineDistance(a: LayerSnapshot, b: LayerSnapshot): number {
    const dPh = (a.ph - b.ph) / 1.0;
    const dTds = (a.tds - b.tds) / 200.0;
    const dTemp = (a.waterTemp - b.waterTemp) / 3.0;
    const dLight = (a.lightLux - b.lightLux) / 3000.0;
    return Math.sqrt(dPh * dPh + dTds * dTds + dTemp * dTemp + dLight * dLight);
  }
}

import { prisma } from '../../../lib/prisma';
import { CropName, HydroLayerSlug, ScenarioParameters } from './mas1-types';
import { HypothesisAgent } from './hypothesis.agent';
import { ScenarioBuilderAgent } from './scenario-builder.agent';
import { SimulationAgent } from './simulation.agent';
import { ExperimentPlannerAgent } from './experiment-planner.agent';
import { AnalystAgent } from './analyst.agent';
import { getLiveLayerSnapshots } from './mas1-telemetry.helper';

export class Mas1ScenarioService {
  /**
   * Lists all scenarios in `scenario_library` with their latest simulation, experiment, and finding.
   */
  public static async listScenarios(includeRetired: boolean = false) {
    return prisma.scenarioLibrary.findMany({
      where: includeRetired ? undefined : { status: { not: 'retired' } },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        simulationRuns: { orderBy: { createdAt: 'desc' }, take: 1 },
        experiments: { orderBy: { createdAt: 'desc' }, take: 1 },
        findings: { orderBy: { createdAt: 'desc' }, take: 1 }
      }
    });
  }

  public static async getScenarioDetail(scenarioId: number) {
    return prisma.scenarioLibrary.findUnique({
      where: { id: scenarioId },
      include: {
        simulationRuns: { orderBy: { createdAt: 'desc' }, take: 5 },
        experiments: { orderBy: { createdAt: 'desc' }, take: 5 },
        findings: { orderBy: { createdAt: 'desc' }, take: 5 }
      }
    });
  }

  /**
   * Runs the full 5-agent MAS-1 pipeline:
   * HypothesisAgent -> ScenarioBuilderAgent -> SimulationAgent -> ExperimentPlannerAgent -> (optional) AnalystAgent
   */
  public static async runResearchCycle(options?: {
    cropType?: CropName;
    userGoal?: string;
    autoStartExperiment?: boolean;
    runInitialAnalysis?: boolean;
  }) {
    const proposals = await HypothesisAgent.proposeScenarios({
      cropType: options?.cropType || 'Lettuce',
      userGoal: options?.userGoal,
      count: 1
    });

    const primaryProposal = proposals[0];
    if (!primaryProposal) {
      throw new Error('HypothesisAgent did not generate any scenario proposal.');
    }

    const scenario = await ScenarioBuilderAgent.buildAndStoreScenario(primaryProposal);
    const { simulationRun, result: simulationResult } = await SimulationAgent.simulateScenario(scenario.id);
    const experiment = await ExperimentPlannerAgent.planExperiment(scenario.id, {
      simulationRunId: simulationRun.id,
      autoStart: options?.autoStartExperiment ?? true
    });

    let finding = null;
    if (options?.runInitialAnalysis) {
      finding = await AnalystAgent.evaluateExperiment(experiment.id);
    }

    return {
      proposal: primaryProposal,
      scenario,
      simulationRun,
      simulationResult,
      experiment,
      finding
    };
  }

  /**
   * Seeds initial AI-generated scenarios from live telemetry if `scenario_library` is empty.
   */
  public static async ensureSeededFromLive(): Promise<void> {
    const count = await prisma.scenarioLibrary.count();
    if (count > 0) return;

    const proposals = await HypothesisAgent.proposeScenarios({ cropType: 'Lettuce', count: 2 });
    for (const proposal of proposals) {
      const scenario = await ScenarioBuilderAgent.buildAndStoreScenario(proposal);
      const { simulationRun } = await SimulationAgent.simulateScenario(scenario.id);
      await ExperimentPlannerAgent.planExperiment(scenario.id, {
        simulationRunId: simulationRun.id,
        autoStart: false
      });
    }
  }

  public static async getLiveTelemetryOverview() {
    return getLiveLayerSnapshots();
  }

  public static async simulateExisting(scenarioId: number) {
    return SimulationAgent.simulateScenario(scenarioId);
  }

  public static async planExisting(
    scenarioId: number,
    options?: { preferredTestLayer?: HydroLayerSlug; preferredControlLayer?: HydroLayerSlug; autoStart?: boolean }
  ) {
    return ExperimentPlannerAgent.planExperiment(scenarioId, options);
  }

  public static async analyzeExperiment(experimentId: number) {
    return AnalystAgent.evaluateExperiment(experimentId);
  }

  public static async versionScenario(
    scenarioId: number,
    updates: { title?: string; hypothesis?: string; parameters?: Partial<ScenarioParameters>; durationHours?: number }
  ) {
    return ScenarioBuilderAgent.createNewVersion(scenarioId, updates);
  }

  public static async retireScenario(scenarioId: number) {
    return ScenarioBuilderAgent.retireScenario(scenarioId);
  }
}

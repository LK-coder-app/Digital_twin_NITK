import { prisma } from '../../../lib/prisma';
import {
  CROP_RECIPES,
  CropName,
  HypothesisProposal,
  SafetyBounds,
  ScenarioParameters,
  SuccessMetric
} from './mas1-types';

export class ScenarioBuilderAgent {
  /**
   * Turns a HypothesisProposal into a validated, machine-readable scenario
   * and stores it in the `scenario_library` table.
   */
  public static async buildAndStoreScenario(
    proposal: HypothesisProposal,
    options?: { parentScenarioId?: number; createdByAgent?: string }
  ) {
    const recipe = CROP_RECIPES[proposal.cropType] || CROP_RECIPES.Lettuce;

    // Validate & clamp parameters into safe operational envelopes
    const params: ScenarioParameters = {
      targetLayer: proposal.suggestedParameters.targetLayer || 'T2',
      photoperiodMode: proposal.suggestedParameters.photoperiodMode || 'continuous',
      tdsDeltaPct: this.clamp(proposal.suggestedParameters.tdsDeltaPct ?? 0, -50, 60),
      tdsTargetPpm: proposal.suggestedParameters.tdsTargetPpm,
      phDelta: this.clamp(proposal.suggestedParameters.phDelta ?? 0, -1.5, 1.5),
      phTarget: proposal.suggestedParameters.phTarget,
      waterTempDeltaC: this.clamp(proposal.suggestedParameters.waterTempDeltaC ?? 0, -8, 10),
      airTempDeltaC: this.clamp(proposal.suggestedParameters.airTempDeltaC ?? 0, -8, 12),
      lightIntensityDeltaPct: this.clamp(proposal.suggestedParameters.lightIntensityDeltaPct ?? 0, -80, 100),
      humidityDeltaPct: this.clamp(proposal.suggestedParameters.humidityDeltaPct ?? 0, -30, 30),
      pumpDutyCyclePct: this.clamp(proposal.suggestedParameters.pumpDutyCyclePct ?? 100, 0, 100)
    };

    const safetyBounds: SafetyBounds = {
      phMin: Number((proposal.safetyBounds?.phMin ?? recipe.phRange[0] - 0.3).toFixed(2)),
      phMax: Number((proposal.safetyBounds?.phMax ?? recipe.phRange[1] + 0.3).toFixed(2)),
      tdsMin: Math.max(100, Math.round(proposal.safetyBounds?.tdsMin ?? recipe.tdsRange[0] * 0.7)),
      tdsMax: Math.min(3500, Math.round(proposal.safetyBounds?.tdsMax ?? recipe.tdsRange[1] * 1.35)),
      waterTempMaxC: Number((proposal.safetyBounds?.waterTempMaxC ?? recipe.waterTempMaxC + 1).toFixed(1)),
      airTempMaxC: Number((proposal.safetyBounds?.airTempMaxC ?? recipe.airTempRange[1] + 4).toFixed(1)),
      minHealthScore: this.clamp(proposal.safetyBounds?.minHealthScore ?? 55, 20, 90)
    };

    const successMetric: SuccessMetric = {
      primaryMetric: proposal.successMetric?.primaryMetric || 'healthScore',
      targetDeltaPct: Number((proposal.successMetric?.targetDeltaPct ?? 5).toFixed(1)),
      secondaryMetric: proposal.successMetric?.secondaryMetric
    };

    let version = 1;
    if (options?.parentScenarioId) {
      const parent = await prisma.scenarioLibrary.findUnique({
        where: { id: options.parentScenarioId }
      });
      if (parent) version = parent.version + 1;
    }

    const baseSlug = this.slugify(proposal.title);
    const uniqueSuffix = Date.now().toString(36).slice(-4);
    const slug = `${baseSlug}-v${version}-${uniqueSuffix}`;

    const record = await prisma.scenarioLibrary.create({
      data: {
        slug,
        title: proposal.title.slice(0, 195),
        version,
        parentScenarioId: options?.parentScenarioId ?? null,
        status: 'draft',
        sourceType: proposal.sourceType || 'ai_hypothesis',
        cropType: proposal.cropType || 'Lettuce',
        hypothesis: proposal.hypothesis,
        rationale: proposal.rationale,
        parameters: params as any,
        durationHours: Math.min(Math.max(Math.round(proposal.durationHours || 24), 1), 168),
        successMetric: successMetric as any,
        safetyBounds: safetyBounds as any,
        createdByAgent: options?.createdByAgent || 'HypothesisAgent -> ScenarioBuilderAgent'
      }
    });

    return record;
  }

  /**
   * Creates a new version of an existing scenario with updated parameters/hypothesis.
   */
  public static async createNewVersion(
    scenarioId: number,
    updates: {
      title?: string;
      hypothesis?: string;
      parameters?: Partial<ScenarioParameters>;
      durationHours?: number;
    }
  ) {
    const existing = await prisma.scenarioLibrary.findUnique({ where: { id: scenarioId } });
    if (!existing) throw new Error(`Scenario #${scenarioId} not found`);

    const mergedParams = {
      ...(existing.parameters as Record<string, any>),
      ...(updates.parameters || {})
    } as ScenarioParameters;

    const proposal: HypothesisProposal = {
      title: updates.title || existing.title,
      hypothesis: updates.hypothesis || existing.hypothesis,
      rationale: existing.rationale || `Version ${existing.version + 1} refinement of #${existing.id}`,
      cropType: (existing.cropType as CropName) || 'Lettuce',
      sourceType: 'manual',
      suggestedParameters: mergedParams,
      durationHours: updates.durationHours ?? existing.durationHours,
      successMetric: existing.successMetric as unknown as SuccessMetric,
      safetyBounds: existing.safetyBounds as unknown as SafetyBounds,
      observedAnomalies: []
    };

    return this.buildAndStoreScenario(proposal, {
      parentScenarioId: existing.id,
      createdByAgent: 'ScenarioBuilderAgent (Versioning)'
    });
  }

  /**
   * Retires a scenario so it is archived out of active testing.
   */
  public static async retireScenario(scenarioId: number) {
    return prisma.scenarioLibrary.update({
      where: { id: scenarioId },
      data: { status: 'retired' }
    });
  }

  private static slugify(text: string): string {
    return (
      text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80) || 'custom-scenario'
    );
  }

  private static clamp(v: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
  }
}

import { prisma } from '../../../lib/prisma';
import {
  CROP_RECIPES,
  CropName,
  HydroLayerSlug,
  HypothesisProposal,
  LayerSnapshot
} from './mas1-types';
import {
  callOllamaJson,
  getLiveLayerSnapshots,
  getRecentHistoryStats
} from './mas1-telemetry.helper';

export class HypothesisAgent {
  /**
   * Reads live telemetry, 24h history, past findings, and crop recipe knowledge
   * to propose new data-driven or user-prompted scenarios.
   */
  public static async proposeScenarios(options?: {
    cropType?: CropName;
    userGoal?: string;
    count?: number;
  }): Promise<HypothesisProposal[]> {
    const cropType: CropName = options?.cropType && CROP_RECIPES[options.cropType]
      ? options.cropType
      : 'Lettuce';
    const recipe = CROP_RECIPES[cropType];
    const count = Math.min(Math.max(options?.count ?? 2, 1), 5);

    const [snapshots, historyStats, recentFindings] = await Promise.all([
      getLiveLayerSnapshots(),
      getRecentHistoryStats(24),
      prisma.scenarioFinding.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: { scenario: { select: { title: true, slug: true } } }
      })
    ]);

    const observedAnomalies = this.detectLiveAnomalies(snapshots, recipe);

    // If user gave a specific goal/hypothesis, honor it directly (with LLM enrichment if available)
    if (options?.userGoal && options.userGoal.trim().length > 0) {
      const llmCustom = await this.tryLlmProposal(
        cropType,
        snapshots,
        historyStats,
        recentFindings,
        observedAnomalies,
        options.userGoal.trim()
      );
      if (llmCustom) return [llmCustom];
      return [this.parseGoalDeterministically(options.userGoal.trim(), cropType, snapshots, observedAnomalies)];
    }

    // Autonomous discovery mode: try LLM first, then fill up to `count` with deterministic anomaly-driven proposals
    const proposals: HypothesisProposal[] = [];
    const llmProposal = await this.tryLlmProposal(
      cropType,
      snapshots,
      historyStats,
      recentFindings,
      observedAnomalies
    );
    if (llmProposal) proposals.push(llmProposal);

    const deterministic = this.buildAnomalyDrivenProposals(cropType, snapshots, observedAnomalies);
    for (const p of deterministic) {
      if (proposals.length >= count) break;
      if (!proposals.some((existing) => existing.title.toLowerCase() === p.title.toLowerCase())) {
        proposals.push(p);
      }
    }

    return proposals.slice(0, count);
  }

  private static detectLiveAnomalies(
    snapshots: Record<HydroLayerSlug, LayerSnapshot>,
    recipe: (typeof CROP_RECIPES)[CropName]
  ): string[] {
    const anomalies: string[] = [];
    const layers: HydroLayerSlug[] = ['T1', 'T2', 'T3', 'T4', 'CENTRAL'];

    for (const layer of layers) {
      const s = snapshots[layer];
      if (!s) continue;
      if (s.tds < recipe.tdsRange[0]) {
        anomalies.push(`${layer}: Low TDS (${s.tds} ppm < ${recipe.tdsRange[0]} ppm target)`);
      } else if (s.tds > recipe.tdsRange[1]) {
        anomalies.push(`${layer}: High TDS (${s.tds} ppm > ${recipe.tdsRange[1]} ppm target)`);
      }
      if (s.ph < recipe.phRange[0] || s.ph > recipe.phRange[1]) {
        anomalies.push(`${layer}: pH drift (${s.ph} outside ${recipe.phRange[0]}-${recipe.phRange[1]})`);
      }
      if (s.waterTemp > recipe.waterTempMaxC) {
        anomalies.push(`${layer}: Elevated water temp (${s.waterTemp}°C > ${recipe.waterTempMaxC}°C DO risk)`);
      }
      if (layer !== 'CENTRAL' && s.lightLux < recipe.lightOptimalLux * 0.4) {
        anomalies.push(`${layer}: Sub-optimal PPFD/lux (${s.lightLux} lx vs ${recipe.lightOptimalLux} lx)`);
      }
    }

    return anomalies;
  }

  private static async tryLlmProposal(
    cropType: CropName,
    snapshots: Record<HydroLayerSlug, LayerSnapshot>,
    historyStats: Record<string, any>,
    recentFindings: any[],
    observedAnomalies: string[],
    userGoal?: string
  ): Promise<HypothesisProposal | null> {
    const recipe = CROP_RECIPES[cropType];
    const systemPrompt = `You are the MAS-1 Hypothesis Agent for a Hydroponic Digital Twin.
Return ONLY valid JSON matching this schema:
{
  "title": "short descriptive title",
  "hypothesis": "testable scientific hypothesis sentence",
  "rationale": "why this matters based on telemetry & recipe",
  "targetLayer": "T1" | "T2" | "T3" | "T4" | "CENTRAL",
  "photoperiodMode": "day" | "night" | "continuous",
  "tdsDeltaPct": number,
  "phDelta": number,
  "waterTempDeltaC": number,
  "lightIntensityDeltaPct": number,
  "durationHours": number,
  "primaryMetric": "healthScore" | "growthRate" | "tdsStability" | "phStability" | "dissolvedOxygen",
  "targetDeltaPct": number
}`;

    const userPrompt = `Crop: ${cropType}
Recipe: ${JSON.stringify(recipe)}
Live Layer Snapshots: ${JSON.stringify(snapshots)}
24h History Stats: ${JSON.stringify(historyStats)}
Observed Live Anomalies: ${JSON.stringify(observedAnomalies)}
Recent Experiment Findings: ${JSON.stringify(recentFindings.map((f) => ({ scenario: f.scenario?.title, verdict: f.verdict, summary: f.findingSummary })))}
${userGoal ? `User Requested Goal: "${userGoal}"` : 'Propose the highest-impact new experiment scenario based on live data.'}`;

    const llm = await callOllamaJson<{
      title?: string;
      hypothesis?: string;
      rationale?: string;
      targetLayer?: string;
      photoperiodMode?: string;
      tdsDeltaPct?: number;
      phDelta?: number;
      waterTempDeltaC?: number;
      lightIntensityDeltaPct?: number;
      durationHours?: number;
      primaryMetric?: string;
      targetDeltaPct?: number;
    }>(systemPrompt, userPrompt);

    if (!llm || !llm.title || !llm.hypothesis) return null;

    const validLayers: HydroLayerSlug[] = ['T1', 'T2', 'T3', 'T4', 'CENTRAL'];
    const targetLayer: HydroLayerSlug = validLayers.includes(llm.targetLayer as HydroLayerSlug)
      ? (llm.targetLayer as HydroLayerSlug)
      : 'T2';
    const photoperiod = (['day', 'night', 'continuous'].includes(String(llm.photoperiodMode))
      ? llm.photoperiodMode
      : 'continuous') as 'day' | 'night' | 'continuous';

    return {
      title: String(llm.title).slice(0, 180),
      hypothesis: String(llm.hypothesis),
      rationale: String(llm.rationale || `Generated from live ${cropType} telemetry and recipe targets.`),
      cropType,
      sourceType: userGoal ? 'manual' : observedAnomalies.length > 0 ? 'live_anomaly' : 'ai_hypothesis',
      suggestedParameters: {
        targetLayer,
        photoperiodMode: photoperiod,
        tdsDeltaPct: Number(llm.tdsDeltaPct ?? 0),
        phDelta: Number(llm.phDelta ?? 0),
        waterTempDeltaC: Number(llm.waterTempDeltaC ?? 0),
        lightIntensityDeltaPct: Number(llm.lightIntensityDeltaPct ?? 0),
        pumpDutyCyclePct: 100
      },
      durationHours: Math.min(Math.max(Number(llm.durationHours || 24), 4), 168),
      successMetric: {
        primaryMetric: (['healthScore', 'growthRate', 'tdsStability', 'phStability', 'dissolvedOxygen'].includes(String(llm.primaryMetric))
          ? llm.primaryMetric
          : 'healthScore') as any,
        targetDeltaPct: Number(llm.targetDeltaPct ?? 5)
      },
      safetyBounds: {
        phMin: Number((recipe.phRange[0] - 0.3).toFixed(2)),
        phMax: Number((recipe.phRange[1] + 0.3).toFixed(2)),
        tdsMin: Math.round(recipe.tdsRange[0] * 0.7),
        tdsMax: Math.round(recipe.tdsRange[1] * 1.35),
        waterTempMaxC: recipe.waterTempMaxC + 1,
        airTempMaxC: recipe.airTempRange[1] + 4,
        minHealthScore: 55
      },
      observedAnomalies
    };
  }

  private static parseGoalDeterministically(
    goal: string,
    cropType: CropName,
    snapshots: Record<HydroLayerSlug, LayerSnapshot>,
    observedAnomalies: string[]
  ): HypothesisProposal {
    const lower = goal.toLowerCase();
    const recipe = CROP_RECIPES[cropType];

    // Parse layer
    let targetLayer: HydroLayerSlug = 'T2';
    if (/layer\s*1|\bt1\b/.test(lower)) targetLayer = 'T1';
    else if (/layer\s*2|\bt2\b/.test(lower)) targetLayer = 'T2';
    else if (/layer\s*3|\bt3\b/.test(lower)) targetLayer = 'T3';
    else if (/layer\s*4|\bt4\b/.test(lower)) targetLayer = 'T4';
    else if (/central|reservoir/.test(lower)) targetLayer = 'CENTRAL';

    // Parse photoperiod
    const photoperiodMode = /night|dark/.test(lower)
      ? 'night'
      : /day|light/.test(lower)
        ? 'day'
        : 'continuous';

    // Parse percentage or numeric deltas
    const pctMatch = lower.match(/([+-]?\d+(?:\.\d+)?)\s*%/);
    const pctVal = pctMatch ? Number(pctMatch[1]) : 10;
    const isLower = /lower|reduce|decrease|drop|cut|down/.test(lower);
    const signedPct = isLower ? -Math.abs(pctVal) : Math.abs(pctVal);

    let tdsDeltaPct = 0;
    let phDelta = 0;
    let waterTempDeltaC = 0;
    let lightIntensityDeltaPct = 0;
    let pumpDutyCyclePct = 100;

    if (/tds|ec|nutrient/.test(lower)) tdsDeltaPct = signedPct;
    if (/\bph\b|acid|alkal/.test(lower)) phDelta = isLower ? -0.3 : 0.3;
    if (/water\s*temp|chiller|heat|warm|cool/.test(lower)) waterTempDeltaC = isLower ? -2.0 : 2.0;
    if (/light|lux|ppfd|led/.test(lower)) lightIntensityDeltaPct = signedPct;
    if (/pump|flow/.test(lower)) pumpDutyCyclePct = isLower ? 50 : 100;

    if (tdsDeltaPct === 0 && phDelta === 0 && waterTempDeltaC === 0 && lightIntensityDeltaPct === 0 && pumpDutyCyclePct === 100) {
      tdsDeltaPct = 10;
    }

    const durMatch = lower.match(/(\d+)\s*(?:h|hr|hrs|hour|hours)/);
    const durationHours = durMatch ? Math.min(Math.max(Number(durMatch[1]), 4), 168) : 24;

    return {
      title: goal.length > 80 ? goal.slice(0, 77) + '...' : goal,
      hypothesis: `Applying "${goal}" on ${targetLayer} (${photoperiodMode}) will improve ${cropType} physiological balance relative to baseline (${snapshots[targetLayer]?.tds ?? 0} ppm TDS, pH ${snapshots[targetLayer]?.ph ?? 6.0}).`,
      rationale: `Derived from user research goal and live ${targetLayer} telemetry (${observedAnomalies.length} active anomalies detected).`,
      cropType,
      sourceType: 'manual',
      suggestedParameters: {
        targetLayer,
        photoperiodMode,
        tdsDeltaPct,
        phDelta,
        waterTempDeltaC,
        lightIntensityDeltaPct,
        pumpDutyCyclePct
      },
      durationHours,
      successMetric: {
        primaryMetric: 'healthScore',
        targetDeltaPct: 5,
        secondaryMetric: 'growthRate'
      },
      safetyBounds: {
        phMin: Number((recipe.phRange[0] - 0.3).toFixed(2)),
        phMax: Number((recipe.phRange[1] + 0.3).toFixed(2)),
        tdsMin: Math.round(recipe.tdsRange[0] * 0.7),
        tdsMax: Math.round(recipe.tdsRange[1] * 1.35),
        waterTempMaxC: recipe.waterTempMaxC + 1,
        airTempMaxC: recipe.airTempRange[1] + 4,
        minHealthScore: 55
      },
      observedAnomalies
    };
  }

  private static buildAnomalyDrivenProposals(
    cropType: CropName,
    snapshots: Record<HydroLayerSlug, LayerSnapshot>,
    observedAnomalies: string[]
  ): HypothesisProposal[] {
    const recipe = CROP_RECIPES[cropType];
    const proposals: HypothesisProposal[] = [];
    const t2 = snapshots.T2 || snapshots.CENTRAL;

    // 1. Live TDS deviation proposal
    if (t2.tds < recipe.tdsRange[0]) {
      const gapPct = Math.min(25, Math.max(8, Math.round(((recipe.tdsRange[0] - t2.tds) / Math.max(t2.tds, 50)) * 100)));
      proposals.push({
        title: `Raise TDS +${gapPct}% at Night on Layer 2`,
        hypothesis: `Raising TDS by ${gapPct}% during the night cycle on T2 will recover nutrient uptake from ${t2.tds} ppm toward ${recipe.tdsRange[0]} ppm without daytime transpiration tipburn.`,
        rationale: `Live T2 TDS (${t2.tds} ppm) is below ${cropType} recipe minimum (${recipe.tdsRange[0]} ppm).`,
        cropType,
        sourceType: 'live_anomaly',
        suggestedParameters: {
          targetLayer: 'T2',
          photoperiodMode: 'night',
          tdsDeltaPct: gapPct,
          phDelta: 0,
          waterTempDeltaC: 0,
          lightIntensityDeltaPct: 0,
          pumpDutyCyclePct: 100
        },
        durationHours: 24,
        successMetric: { primaryMetric: 'healthScore', targetDeltaPct: 6, secondaryMetric: 'tdsStability' },
        safetyBounds: {
          phMin: recipe.phRange[0] - 0.3,
          phMax: recipe.phRange[1] + 0.3,
          tdsMin: Math.round(recipe.tdsRange[0] * 0.7),
          tdsMax: Math.round(recipe.tdsRange[1] * 1.35),
          waterTempMaxC: recipe.waterTempMaxC + 1,
          airTempMaxC: recipe.airTempRange[1] + 4,
          minHealthScore: 55
        },
        observedAnomalies
      });
    }

    // 2. Live Water Temp / DO mitigation proposal
    if (t2.waterTemp > recipe.waterTempMaxC - 1) {
      proposals.push({
        title: `Chiller Cooling -2°C & Oxygenation Boost on T1`,
        hypothesis: `Reducing reservoir water temperature by 2°C on T1 will raise Dissolved Oxygen above 7.2 mg/L and prevent root-zone Pythium stress.`,
        rationale: `Live water temp (${t2.waterTemp}°C) approaches ${cropType} thermal threshold (${recipe.waterTempMaxC}°C).`,
        cropType,
        sourceType: 'live_anomaly',
        suggestedParameters: {
          targetLayer: 'T1',
          photoperiodMode: 'continuous',
          tdsDeltaPct: 0,
          phDelta: -0.1,
          waterTempDeltaC: -2.0,
          lightIntensityDeltaPct: 0,
          pumpDutyCyclePct: 100
        },
        durationHours: 24,
        successMetric: { primaryMetric: 'dissolvedOxygen', targetDeltaPct: 8, secondaryMetric: 'healthScore' },
        safetyBounds: {
          phMin: recipe.phRange[0] - 0.3,
          phMax: recipe.phRange[1] + 0.3,
          tdsMin: Math.round(recipe.tdsRange[0] * 0.7),
          tdsMax: Math.round(recipe.tdsRange[1] * 1.35),
          waterTempMaxC: recipe.waterTempMaxC + 1,
          airTempMaxC: recipe.airTempRange[1] + 4,
          minHealthScore: 55
        },
        observedAnomalies
      });
    }

    // 3. Always include a light-photoperiod optimization proposal
    proposals.push({
      title: `Dynamic +15% PPFD Light Ramp with Balanced EC on T3`,
      hypothesis: `Increasing light intensity by 15% with a +10% nutrient buffer on T3 over 24h will accelerate ${cropType} biomass growth rate without inducing tipburn.`,
      rationale: `Tests photosynthetic headroom against current ${cropType} recipe light target (${recipe.lightOptimalLux} lx).`,
      cropType,
      sourceType: 'ai_hypothesis',
      suggestedParameters: {
        targetLayer: 'T3',
        photoperiodMode: 'day',
        tdsDeltaPct: 10,
        phDelta: 0,
        waterTempDeltaC: 0,
        lightIntensityDeltaPct: 15,
        pumpDutyCyclePct: 100
      },
      durationHours: 24,
      successMetric: { primaryMetric: 'growthRate', targetDeltaPct: 7, secondaryMetric: 'healthScore' },
      safetyBounds: {
        phMin: recipe.phRange[0] - 0.3,
        phMax: recipe.phRange[1] + 0.3,
        tdsMin: Math.round(recipe.tdsRange[0] * 0.7),
        tdsMax: Math.round(recipe.tdsRange[1] * 1.35),
        waterTempMaxC: recipe.waterTempMaxC + 1,
        airTempMaxC: recipe.airTempRange[1] + 4,
        minHealthScore: 55
      },
      observedAnomalies
    });

    return proposals;
  }
}

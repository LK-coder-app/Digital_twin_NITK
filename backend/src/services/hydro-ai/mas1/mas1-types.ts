export type CropName = 'Lettuce' | 'Spinach' | 'Tomato' | 'Coriander' | 'Basil';
export type HydroLayerSlug = 'T1' | 'T2' | 'T3' | 'T4' | 'CENTRAL';
export type PhotoperiodMode = 'day' | 'night' | 'continuous';

export interface ScenarioParameters {
  targetLayer: HydroLayerSlug;
  photoperiodMode: PhotoperiodMode;
  tdsDeltaPct: number;           // e.g. +10 means raise TDS by 10%
  tdsTargetPpm?: number;         // optional explicit target
  phDelta?: number;              // e.g. -0.3
  phTarget?: number;
  waterTempDeltaC?: number;      // e.g. +2.0
  airTempDeltaC?: number;
  lightIntensityDeltaPct?: number;
  humidityDeltaPct?: number;
  pumpDutyCyclePct?: number;     // 0..100 (100 = normal)
}

export interface SuccessMetric {
  primaryMetric: 'healthScore' | 'growthRate' | 'tdsStability' | 'phStability' | 'dissolvedOxygen';
  targetDeltaPct: number;
  secondaryMetric?: string;
}

export interface SafetyBounds {
  phMin: number;
  phMax: number;
  tdsMin: number;
  tdsMax: number;
  waterTempMaxC: number;
  airTempMaxC: number;
  minHealthScore: number;
}

export interface CropRecipe {
  crop: CropName;
  phRange: [number, number];
  tdsRange: [number, number];
  waterTempMaxC: number;
  airTempRange: [number, number];
  lightOptimalLux: number;
  notes: string;
}

export const CROP_RECIPES: Record<CropName, CropRecipe> = {
  Lettuce: {
    crop: 'Lettuce',
    phRange: [5.5, 6.5],
    tdsRange: [560, 840],
    waterTempMaxC: 24,
    airTempRange: [18, 25],
    lightOptimalLux: 12000,
    notes: 'Butterhead lettuce is sensitive to tipburn at high EC/air temp and root rot above 24°C water temp.'
  },
  Spinach: {
    crop: 'Spinach',
    phRange: [6.0, 7.0],
    tdsRange: [900, 1400],
    waterTempMaxC: 22,
    airTempRange: [15, 22],
    lightOptimalLux: 10000,
    notes: 'Spinach bolts prematurely if air temperature exceeds 24°C or photoperiod is excessive.'
  },
  Tomato: {
    crop: 'Tomato',
    phRange: [5.5, 6.5],
    tdsRange: [1400, 2400],
    waterTempMaxC: 25,
    airTempRange: [20, 28],
    lightOptimalLux: 22000,
    notes: 'Fruiting tomato demands high EC/TDS and calcium transport; low humidity or high EC triggers blossom/tipburn stress.'
  },
  Coriander: {
    crop: 'Coriander',
    phRange: [6.0, 6.8],
    tdsRange: [700, 1100],
    waterTempMaxC: 23,
    airTempRange: [17, 24],
    lightOptimalLux: 11000,
    notes: 'Coriander prefers moderate TDS and cooler root zones to prevent bolting.'
  },
  Basil: {
    crop: 'Basil',
    phRange: [5.5, 6.5],
    tdsRange: [700, 1120],
    waterTempMaxC: 25,
    airTempRange: [20, 28],
    lightOptimalLux: 16000,
    notes: 'Basil tolerates warmer air/water than lettuce but suffers chilling injury below 15°C.'
  }
};

export interface HypothesisProposal {
  title: string;
  hypothesis: string;
  rationale: string;
  cropType: CropName;
  sourceType: 'ai_hypothesis' | 'live_anomaly' | 'manual';
  suggestedParameters: ScenarioParameters;
  durationHours: number;
  successMetric: SuccessMetric;
  safetyBounds: SafetyBounds;
  observedAnomalies: string[];
}

export interface SimulationStepPoint {
  hour: number;
  ph: number;
  tds: number;
  waterTemp: number;
  airTemp: number;
  lightLux: number;
  dissolvedOxygenMgL: number;
  healthScore: number;
  growthRate: number;
}

export interface TwinSimulationResult {
  baselineSnapshot: Record<string, number | string>;
  predictedTrajectory: SimulationStepPoint[];
  predictedOutcome: {
    initialHealth: number;
    finalHealth: number;
    healthDeltaPct: number;
    initialGrowthRate: number;
    finalGrowthRate: number;
    growthDeltaPct: number;
    finalPh: number;
    finalTds: number;
    finalWaterTemp: number;
    dosingActions: string[];
  };
  riskScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  safetyViolations: string[];
  reasoning: string;
}

export interface LayerSnapshot {
  layer: HydroLayerSlug;
  ph: number;
  tds: number;
  turbidity: number;
  waterTemp: number;
  airTemp: number;
  lightLux: number;
  status: string;
}

/**
 * Spinach (Spinacia oleracea) Hydroponic NFT Reference Model
 *
 * Lifecycle: 35–45 days seed-to-harvest in NFT system.
 * Key traits:
 *  - Higher nitrogen demand than lettuce for dense leaf mass.
 *  - Sensitive to root-zone heat (>22°C triggers bolting risk).
 *  - Bolting risk under photoperiods >14h (long-day plant).
 *  - Prefers slightly alkaline side: pH 6.0–6.5.
 *  - Dense root mat forms quickly; higher flow rates needed.
 *
 * Nutrient targets sourced from published NFT spinach research
 * (Hoagland-derived modified formulation for S. oleracea var. hybrid).
 */

export const SPINACH_REFERENCE_RECIPE = {
  // ── Macronutrients (ppm) ─────────────────────────────────────────────
  nitrogen:   200,   // Higher N than lettuce (dense leaf mass)
  calcium:    120,   // Elevated Ca to prevent tipburn & marginal scorch
  potassium:  250,   // K for cell turgor and osmotic balance
  phosphorus:  40,   // P for root development
  magnesium:   32,   // Mg for chlorophyll production
  sulfur:      48,   // S for protein synthesis
  // ── Micronutrients (ppm) ─────────────────────────────────────────────
  iron:        2.0,  // Higher Fe - spinach is susceptible to Fe deficiency
  manganese:   0.40,
  zinc:        0.20,
  boron:       0.25,
  copper:      0.03,
  molybdenum:  0.03,
  chlorine:    3.5,
};

export interface SpinachModelAssessment {
  solutionStrength: number;
  growthFactor: number;
  boltingRisk: number;         // 0.0 to 1.0 (rises with temp, photoperiod, age)
  qualityFactor: number;
  recommendation: string;
  mode: "Optimal Yield" | "Bolting Risk" | "Heat Stress" | "Quality Focus";
}

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

export function assessSpinachConditions(
  env: { airTemp: number; waterTemp: number; humidity: number; ledIntensity: number; photoperiod: number },
  reservoir: { pH: number; ec: number },
): SpinachModelAssessment {
  const strength = clamp(reservoir.ec / 2.0, 0, 1.2);

  // Spinach growth optimum: 15–20°C air, 18–21°C water
  const climateFactor =
    Math.exp(-Math.pow((env.airTemp - 18.0) / 6, 2)) *
    Math.exp(-Math.pow((env.waterTemp - 19.5) / 4, 2)) *
    clamp(env.humidity / 60, 0.5, 1.0);

  const chemistryFactor =
    Math.exp(-Math.pow((reservoir.pH - 6.25) / 0.7, 2)) *
    clamp(1 - Math.max(0, reservoir.ec - 2.5) / 1.0, 0.3, 1);

  // Bolting risk: elevated by high temp (>22°C), long photoperiod (>14h), age
  const boltingRisk = clamp(
    Math.max(0, (env.airTemp - 22) / 8) +
    Math.max(0, (env.photoperiod - 14) / 4) * 0.5
  );

  const lightForGrowth = Math.exp(-Math.pow((env.ledIntensity - 250) / 100, 2));
  const growthFactor = clamp((0.4 + 0.6 * lightForGrowth) * climateFactor * chemistryFactor * (1 - boltingRisk * 0.5));
  const qualityFactor = clamp(0.5 * growthFactor + 0.5 * (1 - boltingRisk));

  if (boltingRisk > 0.6) {
    return { solutionStrength: strength, growthFactor, boltingRisk, qualityFactor, mode: "Bolting Risk", recommendation: "BOLTING ALERT: Reduce photoperiod below 14h and lower air temperature below 22°C immediately." };
  }
  if (env.waterTemp > 22) {
    return { solutionStrength: strength, growthFactor, boltingRisk, qualityFactor, mode: "Heat Stress", recommendation: "Root-zone heat stress. Water temperature exceeds 22°C — dissolved oxygen drops and Pythium risk rises." };
  }
  if (reservoir.ec >= 1.6 && reservoir.ec <= 2.2 && reservoir.pH >= 6.0 && reservoir.pH <= 6.4) {
    return { solutionStrength: strength, growthFactor, boltingRisk, qualityFactor, mode: "Optimal Yield", recommendation: "Optimal yield zone: EC 1.8–2.0 mS/cm at pH 6.2, short 10–12h photoperiod for maximum leaf mass." };
  }
  return { solutionStrength: strength, growthFactor, boltingRisk, qualityFactor, mode: "Quality Focus", recommendation: "Maintain EC 1.8–2.2 mS/cm, pH 6.0–6.5, and keep photoperiod ≤12h for dense, bolt-free leaves." };
}

/**
 * Coriander / Cilantro (Coriandrum sativum) Hydroponic NFT Reference Model
 *
 * Lifecycle: 35–45 days seed-to-harvest in NFT systems.
 * Key agronomic traits:
 *  - Moderate feeder: EC 1.2–1.8 mS/cm (sensitive to salt stress if EC > 2.2).
 *  - pH Range: 6.2–6.8 (tolerates up to 7.2 better than spinach/lettuce).
 *  - Extremely sensitive to heat: Water temp > 22°C or air > 25°C triggers immediate bolting.
 *  - Morphological shift on bolting: Broad basal fan leaves rapidly switch to
 *    slender, finely dissected feathery leaves followed by white/pink umbel flower heads.
 *  - Root system: Delicate taproot initially with fine fibrous lateral network.
 *
 * Reference recipe derived from commercial herb hydroponic guidelines (Resh / Hochmuth).
 */

export const CORIANDER_REFERENCE_RECIPE = {
  // ── Macronutrients (ppm) ─────────────────────────────────────────────
  nitrogen:   150,   // Balanced N for lush aromatic vegetative foliage
  calcium:    110,   // Adequate Ca to maintain stem turgor and avoid tip necrosis
  potassium:  180,   // Elevated K for essential oil synthesis and osmotic balance
  phosphorus:  40,   // P for root anchoring in NFT channels
  magnesium:   40,   // Mg for active chlorophyll centers
  sulfur:      50,   // S for sulfur-bearing aroma volatiles
  // ── Micronutrients (ppm) ─────────────────────────────────────────────
  iron:        2.0,  // Fe chelate (DTPA/EDDHA) to prevent chlorosis
  manganese:   0.40,
  zinc:        0.15,
  boron:       0.30,
  copper:      0.04,
  molybdenum:  0.03,
  chlorine:    2.5,
};

export interface CorianderModelAssessment {
  solutionStrength: number;
  growthFactor: number;
  boltingRisk: number;         // 0.0 to 1.0 (heat & photoperiod-driven)
  qualityFactor: number;
  leafType: "Basal Fan" | "Transitional" | "Feathery Bolting";
  recommendation: string;
  mode: "Optimal Herb Yield" | "Bolting Emergency" | "Heat Stress" | "Salinity Warning";
}

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

export function assessCorianderConditions(
  env: { airTemp: number; waterTemp: number; humidity: number; ledIntensity: number; photoperiod: number },
  reservoir: { pH: number; ec: number },
): CorianderModelAssessment {
  const strength = clamp(reservoir.ec / 1.6, 0, 1.3);

  // Coriander climate optimum: 17–21°C air, 18–20°C water, 55–65% humidity
  const climateFactor =
    Math.exp(-Math.pow((env.airTemp - 19.0) / 5, 2)) *
    Math.exp(-Math.pow((env.waterTemp - 19.0) / 4, 2)) *
    clamp(env.humidity / 55, 0.5, 1.0);

  const chemistryFactor =
    Math.exp(-Math.pow((reservoir.pH - 6.5) / 0.8, 2)) *
    clamp(1 - Math.max(0, reservoir.ec - 2.0) / 1.0, 0.2, 1);

  // Coriander bolts very readily under heat (>22°C air or >21°C water) and long photoperiod (>14h)
  const boltingRisk = clamp(
    Math.max(0, (env.airTemp - 22) / 6) * 0.7 +
    Math.max(0, (env.waterTemp - 21) / 5) * 0.5 +
    Math.max(0, (env.photoperiod - 13) / 4) * 0.4
  );

  const lightForGrowth = Math.exp(-Math.pow((env.ledIntensity - 220) / 80, 2));
  const growthFactor = clamp((0.45 + 0.55 * lightForGrowth) * climateFactor * chemistryFactor * (1 - boltingRisk * 0.45));
  const qualityFactor = clamp(0.55 * growthFactor + 0.45 * (1 - boltingRisk));

  let leafType: CorianderModelAssessment["leafType"] = "Basal Fan";
  if (boltingRisk > 0.65) {
    leafType = "Feathery Bolting";
  } else if (boltingRisk > 0.35) {
    leafType = "Transitional";
  }

  if (boltingRisk > 0.6) {
    return {
      solutionStrength: strength,
      growthFactor,
      boltingRisk,
      qualityFactor,
      leafType,
      mode: "Bolting Emergency",
      recommendation: "CRITICAL BOLTING RISK: High heat is inducing stem elongation, feathery leaflets, and floral umbels. Chilling reservoir below 20°C is required.",
    };
  }
  if (env.waterTemp > 22) {
    return {
      solutionStrength: strength,
      growthFactor,
      boltingRisk,
      qualityFactor,
      leafType,
      mode: "Heat Stress",
      recommendation: "Root zone temperature elevated (>22°C). Coriander roots lose vigor rapidly in warm water, accelerating bitter leaf flavor.",
    };
  }
  if (reservoir.ec > 2.0) {
    return {
      solutionStrength: strength,
      growthFactor,
      boltingRisk,
      qualityFactor,
      leafType,
      mode: "Salinity Warning",
      recommendation: "EC is excessively high for coriander (>2.0 mS/cm). Dilute with RO water to 1.4–1.6 mS/cm to prevent marginal scorch.",
    };
  }
  return {
    solutionStrength: strength,
    growthFactor,
    boltingRisk,
    qualityFactor,
    leafType,
    mode: "Optimal Herb Yield",
    recommendation: "Prime vegetative state: Cool root zone, EC 1.4–1.6 mS/cm, pH 6.4–6.6 producing broad, highly aromatic basal fan leaves.",
  };
}

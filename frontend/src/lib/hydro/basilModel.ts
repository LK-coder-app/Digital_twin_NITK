/**
 * Basil / Sweet Genovese (Ocimum basilicum) Hydroponic NFT Reference Model
 *
 * Lifecycle: 30–45 days seed-to-prime harvest in NFT systems.
 * Key agronomic traits:
 *  - Warm-loving herb: Optimal water temp 20–25°C, air 22–27°C.
 *  - Chilling injury: Temperatures below 15°C trigger severe blackened foliage & enzyme breakdown.
 *  - Low-to-moderate feeder: Optimal EC 1.0–1.6 mS/cm. EC > 2.0 burns leaf margins.
 *  - pH Range: 5.8–6.4 (slightly acidic preferred).
 *  - High light lover: Thrives under 300–450 µmol/m²/s without premature bolting.
 *  - Morphological structure: Opposite decussate pairs of glossy, convex cup-shaped leaves
 *    along a square stem with strong linalool and eugenol essential oil production.
 *  - High Magnesium demand: Basil is notoriously prone to interveinal chlorosis if Mg < 40 ppm.
 */

export const BASIL_REFERENCE_RECIPE = {
  // ── Macronutrients (ppm) ─────────────────────────────────────────────
  nitrogen:   160,   // High nitrate for robust foliage development
  calcium:    140,   // Calcium strengthens cellular walls and leaf cupping
  potassium:  200,   // Elevated K for essential oil and terpene synthesis
  phosphorus:  45,   // P for root anchoring
  magnesium:   50,   // High Mg demand — crucial to avoid interveinal chlorosis
  sulfur:      48,   // S for amino acids and aroma profile
  // ── Micronutrients (ppm) ─────────────────────────────────────────────
  iron:        2.5,  // High Fe chelate prevents upper crown yellowing
  manganese:   0.45,
  zinc:        0.18,
  boron:       0.35,
  copper:      0.04,
  molybdenum:  0.03,
  chlorine:    2.0,
};

export interface BasilModelAssessment {
  solutionStrength: number;
  growthFactor: number;
  chillingInjuryIndex: number;  // 0.0 to 1.0 (rises below 16°C)
  mgDeficiencyRisk: number;     // 0.0 to 1.0
  aromaIndex: number;           // 0.0 to 1.0 (essential oil potency)
  qualityFactor: number;
  recommendation: string;
  mode: "Optimal Lush Growth" | "Chilling Shock Alert" | "Salinity Burn" | "Magnesium Deficiency";
}

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

export function assessBasilConditions(
  env: { airTemp: number; waterTemp: number; humidity: number; ledIntensity: number; photoperiod: number },
  reservoir: { pH: number; ec: number },
  solutes?: { mg?: number },
): BasilModelAssessment {
  const strength = clamp(reservoir.ec / 1.4, 0, 1.3);

  // Warmth lover: 23–27°C air, 21–24°C water
  const climateFactor =
    Math.exp(-Math.pow((env.airTemp - 24.5) / 5, 2)) *
    Math.exp(-Math.pow((env.waterTemp - 22.5) / 4, 2)) *
    clamp(env.humidity / 60, 0.6, 1.0);

  const chemistryFactor =
    Math.exp(-Math.pow((reservoir.pH - 6.1) / 0.6, 2)) *
    clamp(1 - Math.max(0, reservoir.ec - 1.8) / 0.8, 0.2, 1);

  // Chilling injury occurs below 16°C
  const chillingInjuryIndex = clamp(
    Math.max(0, (16 - env.airTemp) / 6) * 0.6 +
    Math.max(0, (18 - env.waterTemp) / 6) * 0.7
  );

  // Magnesium deficiency check
  const currentMg = solutes?.mg ?? 45;
  const mgDeficiencyRisk = clamp(
    Math.max(0, (40 - currentMg) / 25) + (reservoir.pH < 5.5 ? 0.3 : 0)
  );

  const lightForGrowth = Math.exp(-Math.pow((env.ledIntensity - 350) / 100, 2));
  const aromaIndex = clamp(
    (0.4 + 0.6 * lightForGrowth) *
    clamp(env.airTemp / 24, 0.5, 1.1) *
    (1 - chillingInjuryIndex * 0.8)
  );

  const growthFactor = clamp((0.4 + 0.6 * lightForGrowth) * climateFactor * chemistryFactor * (1 - chillingInjuryIndex * 0.85));
  const qualityFactor = clamp(0.5 * growthFactor + 0.3 * aromaIndex + 0.2 * (1 - mgDeficiencyRisk));

  if (chillingInjuryIndex > 0.4) {
    return {
      solutionStrength: strength,
      growthFactor,
      chillingInjuryIndex,
      mgDeficiencyRisk,
      aromaIndex,
      qualityFactor,
      mode: "Chilling Shock Alert",
      recommendation: "CHILLING INJURY ALERT: Ambient or water temperature is below 16°C! Basil cells suffer blackening and turgor collapse. Raise temperature to 22–25°C immediately.",
    };
  }
  if (mgDeficiencyRisk > 0.5) {
    return {
      solutionStrength: strength,
      growthFactor,
      chillingInjuryIndex,
      mgDeficiencyRisk,
      aromaIndex,
      qualityFactor,
      mode: "Magnesium Deficiency",
      recommendation: "Magnesium deficiency warning: Interveinal yellowing on lower convex leaves. Dose Epsom salt (MgSO4) to maintain Mg > 45 ppm.",
    };
  }
  if (reservoir.ec > 1.8) {
    return {
      solutionStrength: strength,
      growthFactor,
      chillingInjuryIndex,
      mgDeficiencyRisk,
      aromaIndex,
      qualityFactor,
      mode: "Salinity Burn",
      recommendation: "High EC warning (>1.8 mS/cm). Basil is a light feeder; excess salts cause marginal browning and dull leaf aroma. Dilute to 1.2–1.4 mS/cm.",
    };
  }
  return {
    solutionStrength: strength,
    growthFactor,
    chillingInjuryIndex,
    mgDeficiencyRisk,
    aromaIndex,
    qualityFactor,
    mode: "Optimal Lush Growth",
    recommendation: "Peak basil conditions: Warm water (22–24°C), EC 1.3–1.5 mS/cm, pH 6.0–6.2 producing glossy, aromatic, convex cupped leaves rich in linalool.",
  };
}

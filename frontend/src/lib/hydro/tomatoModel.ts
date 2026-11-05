/**
 * Tomato (Solanum lycopersicum) Hydroponic NFT Reference Model
 *
 * Lifecycle: 90–120 days (seedling → fruiting → final harvest) for
 * determinate cherry/cocktail varieties in NFT systems.
 *
 * Key traits:
 *  - Long-season, high-nutrient crop (EC peaks at 3.0+ mS/cm during fruiting).
 *  - Nitrogen dominant early → Potassium dominant during fruit set & ripening.
 *  - Calcium critical throughout to prevent Blossom-End Rot (BER).
 *  - Optimal pH: 5.8–6.3; water temp: 18–22°C.
 *  - Flow rate must be 1.5–2.0 L/min (higher than lettuce/spinach).
 *
 * Nutrient targets from modified Hoagland formula for S. lycopersicum
 * (Arizona/Florida formulations + published NFT tomato research).
 */

export const TOMATO_REFERENCE_RECIPE = {
  // ── Macronutrients (ppm) ─────────────────────────────────────────────
  nitrogen:   210,   // High N for vegetative growth; shifts to K during fruiting
  calcium:    180,   // Critical: prevents Blossom-End Rot (BER)
  potassium:  350,   // Peaks to 400+ ppm during fruiting/ripening stage
  phosphorus:  60,   // P for root initiation and flowering
  magnesium:   55,   // Mg for chlorophyll and fruit enzyme activation
  sulfur:      80,   // S for amino acids and fruit flavor compounds
  // ── Micronutrients (ppm) ─────────────────────────────────────────────
  iron:        3.0,  // Fe-DTPA or Fe-EDDHA chelate for fruit set
  manganese:   0.50,
  zinc:        0.30,
  boron:       0.50, // B critical for pollen viability and fruit set
  copper:      0.05,
  molybdenum:  0.05,
  chlorine:    2.0,
};

export interface TomatoModelAssessment {
  solutionStrength: number;
  growthFactor: number;
  fruitSetEfficiency: number;   // 0.0–1.0 (pollen viability × nutrient adequacy)
  berRisk: number;              // Blossom-End Rot risk 0.0–1.0
  qualityFactor: number;
  recommendation: string;
  mode: "Vegetative" | "Flowering" | "Fruiting" | "BER Risk" | "Stress";
}

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

export function assessTomatoConditions(
  env: { airTemp: number; waterTemp: number; humidity: number; ledIntensity: number },
  reservoir: { pH: number; ec: number; ca: number; k: number },
  phenoStage: "Seedling" | "Vegetative" | "Flowering" | "Fruiting" | "Senescent",
): TomatoModelAssessment {
  const strength = clamp(reservoir.ec / 3.0, 0, 1.2);

  // Tomato growth optimum: 22–26°C air, 18–22°C water
  const climateFactor =
    Math.exp(-Math.pow((env.airTemp - 24.0) / 8, 2)) *
    Math.exp(-Math.pow((env.waterTemp - 20.0) / 5, 2)) *
    clamp(env.humidity / 65, 0.4, 1.0);

  const chemistryFactor =
    Math.exp(-Math.pow((reservoir.pH - 6.0) / 0.7, 2)) *
    clamp(1 - Math.max(0, reservoir.ec - 3.2) / 1.0, 0.25, 1);

  // Blossom-End Rot risk: Ca:K imbalance (ideal Ca:K ≈ 0.5–0.8 by mass)
  const caKRatio = reservoir.ca > 0 ? reservoir.ca / Math.max(1, reservoir.k) : 0;
  const berRisk = clamp(
    Math.max(0, 0.5 - caKRatio) * 2 +
    Math.max(0, (env.humidity - 85) / 15) * 0.3 // high humidity impairs Ca transport
  );

  const lightForFruit = Math.exp(-Math.pow((env.ledIntensity - 400) / 150, 2));

  // Pollen viability: drops below 15°C and above 35°C air temp
  const pollenViability = clamp(
    1 - Math.max(0, (env.airTemp - 30) / 8) - Math.max(0, (15 - env.airTemp) / 10)
  );

  const fruitSetEfficiency = clamp(pollenViability * lightForFruit * (1 - berRisk * 0.5));
  const growthFactor = clamp((0.35 + 0.65 * lightForFruit) * climateFactor * chemistryFactor);
  const qualityFactor = clamp(0.4 * growthFactor + 0.6 * fruitSetEfficiency);

  if (berRisk > 0.5) {
    return { solutionStrength: strength, growthFactor, fruitSetEfficiency, berRisk, qualityFactor, mode: "BER Risk", recommendation: "BLOSSOM-END ROT RISK: Ca:K ratio is imbalanced. Increase calcium and reduce potassium, or lower EC. Check root zone moisture uniformity." };
  }
  if (phenoStage === "Fruiting" && reservoir.ec < 2.2) {
    return { solutionStrength: strength, growthFactor, fruitSetEfficiency, berRisk, qualityFactor, mode: "Fruiting", recommendation: "During fruiting, raise EC to 2.5–3.0 mS/cm and boost Potassium to 350–400 ppm for maximum fruit size and Brix." };
  }
  if (phenoStage === "Vegetative") {
    return { solutionStrength: strength, growthFactor, fruitSetEfficiency, berRisk, qualityFactor, mode: "Vegetative", recommendation: "Vegetative phase: prioritize Nitrogen 150–200 ppm and Calcium 150–180 ppm to build structural stem mass before flowering." };
  }
  if (phenoStage === "Flowering") {
    return { solutionStrength: strength, growthFactor, fruitSetEfficiency, berRisk, qualityFactor, mode: "Flowering", recommendation: "Flowering: maintain humidity 60–70%, air temp 20–26°C, and Boron 0.5 ppm for pollen viability and fruit set." };
  }
  return { solutionStrength: strength, growthFactor, fruitSetEfficiency, berRisk, qualityFactor, mode: "Stress", recommendation: "Review pH (5.8–6.3), temperature, and Ca:K balance. Ensure flow rate ≥1.5 L/min for root zone oxygenation." };
}

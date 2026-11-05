/**
 * Sweet Basil Chilling Injury & Magnesium Deficiency Simulation (Ocimum basilicum)
 *
 * Sweet basil is a tropical, frost-intolerant plant with extreme chilling sensitivity:
 *  - Water temperatures below 16°C or air temperatures below 14°C induce rapid chilling injury.
 *  - Cellular membranes leak electrolytes; polyphenol oxidase oxidizes phenols, creating
 *    striking black water-soaked lesions across the glossy convex leaves.
 *  - Combined with low Magnesium (<25 ppm), interveinal chlorosis rapidly spreads from lower foliage.
 *  - Aroma profile degrades with off-putting bitter phenolic odors.
 */

export interface BasilChillingState {
  t: number;
  phaseName: string;
  stage: "Germination" | "Seedling" | "Vegetative" | "Mature" | "Decaying";
  health: number;

  ec: number;
  tds: number;
  pH: number;
  doVal: number;
  waterTemp: number;
  airTemp: number;
  humidity: number;
  ledIntensity: number;
  lux: number;

  mg: number;
  chillingInjuryIndex: number;  // 0.0–1.0
  mgDeficiencyRisk: number;     // 0.0–1.0
  aromaIndex: number;           // 0.0–1.0
  blackSpotCount: number;

  height: number;
  rootLength: number;
  leafCount: number;
  freshBiomass: number;
  waterUptake: number;
  growthRate: number;
  plantEffect: string;
}

export function getBasilChillingState(age: number): BasilChillingState {
  const t = Math.max(0, age);

  let phaseName = "Chilling Shock Induction";
  let stage: BasilChillingState["stage"] = "Vegetative";
  let health = 85;

  // Cold stress parameters
  let ec = 1.30; let tds = 720; let pH = 5.40; let doVal = 9.8; // High DO due to cold water
  let waterTemp = 13.5; // Chilling water temp (< 15°C)
  let airTemp = 14.0;   // Cold room air
  let humidity = 75;
  let ledIntensity = 280; let lux = 16000;

  let mg = 18; // Low magnesium (normal 50 ppm)
  let chillingInjuryIndex = 0.60;
  let mgDeficiencyRisk = 0.70;
  let aromaIndex = 0.30;
  let blackSpotCount = 4;

  let height = 14.0;
  let rootLength = 16.0;
  let leafCount = 12;
  let freshBiomass = 28.0;
  let waterUptake = 55; // Cold water suppresses hydraulic conductivity
  let growthRate = 1.5;
  let plantEffect = "Chilling injury active: Water temperature at 13.5°C causing membrane lipid crystallization.";

  if (t <= 14) {
    const r = t / 14;
    stage = t < 5 ? "Germination" : "Seedling";
    health = 95 - r * 15;
    chillingInjuryIndex = 0.15 + r * 0.45;
    mgDeficiencyRisk = 0.20 + r * 0.50;
    blackSpotCount = Math.round(r * 4);
    height = 0.4 + r * 13.6;
    rootLength = 0.5 + r * 15.5;
    leafCount = Math.round(r * 12);
    freshBiomass = 0.1 + r * 27.9;
    waterUptake = 10 + r * 45;
    growthRate = Math.max(1.5, 4.0 - r * 2.5);
    aromaIndex = Math.max(0.2, 0.4 - r * 0.1);
    plantEffect = "Cold shock suppresses root water transport. First black lesions appear along leaf margins.";
  } else if (t <= 25) {
    const r = (t - 14) / 11;
    phaseName = "Electrolyte Leakage & Leaf Necrosis";
    stage = "Vegetative";
    health = 80 - r * 35; // drops to 45%
    chillingInjuryIndex = 0.60 + r * 0.35;
    mgDeficiencyRisk = 0.70 + r * 0.25;
    blackSpotCount = 4 + Math.round(r * 12); // up to 16 black necrotic spots
    height = 14.0 + r * 4.0; // Stunted height
    rootLength = 16.0 + r * 2.0;
    leafCount = 12 + Math.round(r * 4);
    freshBiomass = 28.0 + r * 12.0; // Minimal biomass gain
    waterUptake = Math.max(15, 55 - r * 30);
    growthRate = Math.max(0.4, 1.5 - r * 1.0);
    aromaIndex = Math.max(0.08, 0.30 - r * 0.20);
    plantEffect = "Severe chilling injury: Broad black necrotic patches engulf convex leaves; Mg chlorosis causes yellow leaf halos.";
  } else {
    const r = Math.min(1.0, (t - 25) / 15);
    phaseName = "Cellular Collapse & Defoliation";
    stage = "Decaying";
    health = Math.max(10, 45 - r * 35);
    chillingInjuryIndex = Math.min(1.0, 0.95 + r * 0.05);
    mgDeficiencyRisk = 0.95;
    blackSpotCount = 16 + Math.round(r * 14);
    height = 18.0;
    rootLength = 18.0;
    leafCount = Math.max(4, 16 - Math.round(r * 10)); // leaf drop
    freshBiomass = Math.max(15.0, 40.0 - r * 22.0);
    waterUptake = 8;
    growthRate = 0.0;
    aromaIndex = 0.02;
    plantEffect = "Irreversible chilling collapse. Basil leaves turn water-soaked, black, and drop off; plant dead.";
  }

  return {
    t,
    phaseName,
    stage,
    health: Math.round(health),
    ec: parseFloat(ec.toFixed(2)),
    tds,
    pH: parseFloat(pH.toFixed(2)),
    doVal: parseFloat(doVal.toFixed(1)),
    waterTemp: parseFloat(waterTemp.toFixed(1)),
    airTemp: parseFloat(airTemp.toFixed(1)),
    humidity: Math.round(humidity),
    ledIntensity: Math.round(ledIntensity),
    lux,
    mg: Math.round(mg),
    chillingInjuryIndex: parseFloat(chillingInjuryIndex.toFixed(2)),
    mgDeficiencyRisk: parseFloat(mgDeficiencyRisk.toFixed(2)),
    aromaIndex: parseFloat(aromaIndex.toFixed(2)),
    blackSpotCount,
    height: parseFloat(height.toFixed(1)),
    rootLength: parseFloat(rootLength.toFixed(1)),
    leafCount,
    freshBiomass: parseFloat(freshBiomass.toFixed(1)),
    waterUptake: Math.round(waterUptake),
    growthRate: parseFloat(growthRate.toFixed(1)),
    plantEffect,
  };
}

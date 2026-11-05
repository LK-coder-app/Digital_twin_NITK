/**
 * Coriander Premature Bolting Simulation (Coriandrum sativum)
 *
 * Coriander's primary cultivation vulnerability:
 *  - High water temperature (>22°C) combined with high air temperature (>25°C) and long days (>14h)
 *    triggers premature reproductive transition (bolting) as early as Day 18–22.
 *  - Basal fan leaves stop producing; central flower stalk bolts upwards to 45+ cm.
 *  - Foliage changes to thread-like feathery dissected leaves; leaves lose aromatic aldehydes and turn bitter.
 *  - White/pale-pink compound umbels bloom rapidly.
 */

export interface CorianderBoltingState {
  t: number;
  phaseName: string;
  stage: "Germination" | "Seedling" | "Vegetative" | "Mature" | "Bolting";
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

  height: number;
  rootLength: number;
  leafCount: number;
  freshBiomass: number;
  waterUptake: number;
  growthRate: number;
  boltingRisk: number;
  leafType: "Basal Fan" | "Transitional" | "Feathery Bolting";
  umbelFlowerCount: number;
  plantEffect: string;
}

export function getCorianderBoltingState(age: number): CorianderBoltingState {
  const t = Math.max(0, age);

  let phaseName = "Premature Bolting Induction";
  let stage: CorianderBoltingState["stage"] = "Vegetative";
  let health = 90;

  // Thermal stress parameters
  let ec = 1.35; let tds = 750; let pH = 6.60; let doVal = 6.2;
  let waterTemp = 24.5; // High root temperature triggers bolting
  let airTemp = 27.0;   // High ambient heat
  let humidity = 50;    // Low humidity accelerates transpiration
  let ledIntensity = 300; let lux = 18000;

  let height = 12.0;
  let rootLength = 14.0;
  let leafCount = 10;
  let freshBiomass = 25.0;
  let waterUptake = 95;
  let growthRate = 4.0;
  let boltingRisk = 0.65;
  let leafType: CorianderBoltingState["leafType"] = "Basal Fan";
  let umbelFlowerCount = 0;
  let plantEffect = "Thermal stress detected. High water temp (24.5°C) inducing bolting gene expression.";

  if (t <= 14) {
    // Early vegetative with high heat
    const r = t / 14;
    stage = t < 6 ? "Germination" : "Seedling";
    health = 95 - r * 5;
    height = 0.3 + r * 10.0;
    rootLength = 0.4 + r * 12.0;
    leafCount = Math.round(r * 10);
    freshBiomass = 0.1 + r * 20.0;
    waterUptake = 10 + r * 70;
    boltingRisk = 0.2 + r * 0.45;
    leafType = r > 0.7 ? "Transitional" : "Basal Fan";
    plantEffect = "Warm nutrient flow (24°C) stimulates early central meristem elongation.";
  } else if (t <= 25) {
    // Rapid stem bolt & leaf transformation
    const r = (t - 14) / 11;
    phaseName = "Central Stalk Bolt & Foliage Shift";
    stage = "Bolting";
    health = 90 - r * 20; // 70% commercial quality
    boltingRisk = 0.65 + r * 0.35; // reaches 1.0
    leafType = "Feathery Bolting";
    height = 10.3 + r * 22.0; // shoots from 10 to 32 cm!
    rootLength = 12.4 + r * 4.0;
    leafCount = 10 + Math.round(r * 14);
    freshBiomass = 20.1 + r * 35.0;
    waterUptake = 80 + r * 60;
    growthRate = 5.5 - r * 2.0;
    umbelFlowerCount = Math.round(r * 3);
    plantEffect = "Stem bolts rapidly upward. Basal fan leaves cease; feathery thread-like leaflets appear with first floral umbel buds.";
  } else {
    // Full inflorescence / seed setting
    const r = Math.min(1.0, (t - 25) / 15);
    phaseName = "Floral Umbel Bloom & Seed Setting";
    stage = "Bolting";
    health = Math.max(40, 70 - r * 30);
    boltingRisk = 1.0;
    leafType = "Feathery Bolting";
    height = 32.3 + r * 16.0; // up to 48 cm tall
    rootLength = 16.4 + r * 2.0;
    leafCount = 24 + Math.round(r * 8);
    freshBiomass = 55.1 - r * 15.0; // leaves dry out
    waterUptake = 140 - r * 40;
    growthRate = 1.0;
    umbelFlowerCount = 3 + Math.round(r * 5); // 3 to 8 umbel flower clusters
    plantEffect = "Compound white umbels in full bloom. Commercial leafy value lost; plant transitioning to coriander seed formation.";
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
    height: parseFloat(height.toFixed(1)),
    rootLength: parseFloat(rootLength.toFixed(1)),
    leafCount,
    freshBiomass: parseFloat(freshBiomass.toFixed(1)),
    waterUptake: Math.round(waterUptake),
    growthRate: parseFloat(growthRate.toFixed(1)),
    boltingRisk: parseFloat(boltingRisk.toFixed(2)),
    leafType,
    umbelFlowerCount,
    plantEffect,
  };
}

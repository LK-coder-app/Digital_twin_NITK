/**
 * Coriander (Coriandrum sativum) Normal Growth 45-Day NFT Simulation Engine
 *
 * Lifecycle: Days 0–45 (seed-to-prime harvest in NFT).
 * Phases:
 *  Phase 1 – Germination (Days 0–6):   Cool, moist, near-zero EC. Delicate hypocotyl.
 *  Phase 2 – Seedling (Days 7–15):     First serrated fan-shaped true leaves; EC 0.8–1.2.
 *  Phase 3 – Vegetative (Days 16–28):  Rapid leaf count gain; broad basal fan foliage; EC 1.4–1.6.
 *  Phase 4 – Prime Harvest (Days 29–40): Dense aromatic canopy ~120–160g, peak flavor.
 *  Phase 5 – Bolting / Flowering (Days 41–50+): Fine dissected feathery leaves, umbel flowers.
 */

export interface CorianderNormalGrowthState {
  t: number;
  phaseName: string;
  stage: "Germination" | "Seedling" | "Vegetative" | "Mature" | "Bolting";
  health: number;

  // Environment
  ec: number;
  tds: number;
  pH: number;
  doVal: number;
  waterTemp: number;
  airTemp: number;
  humidity: number;
  ledIntensity: number;
  lux: number;

  // Macronutrients (ppm)
  n: number;
  p: number;
  k: number;
  ca: number;
  mg: number;
  s: number;

  // Micronutrients (ppm)
  fe: number;
  mn: number;
  zn: number;
  cu: number;
  b: number;
  mo: number;
  cl: number;

  // Crop morphology
  height: number;          // cm
  rootLength: number;      // cm
  leafCount: number;       // count
  freshBiomass: number;    // grams
  waterUptake: number;     // mL/day
  growthRate: number;      // % daily
  boltingRisk: number;     // 0.0–1.0
  leafType: "Basal Fan" | "Transitional" | "Feathery Bolting";
  umbelFlowerCount: number;
  plantEffect: string;
}

export function getCorianderNormalGrowthState(age: number): CorianderNormalGrowthState {
  const t = Math.max(0, age);

  let phaseName = "Germination";
  let stage: CorianderNormalGrowthState["stage"] = "Germination";
  let health = 100;

  let ec = 0.10;
  let tds = 55;
  let pH = 6.40;
  let doVal = 8.6;
  let waterTemp = 18.0;
  let airTemp = 19.5;
  let humidity = 75;
  let ledIntensity = 90;
  let lux = 5500;

  let n = 12; let p = 6; let k = 15; let ca = 10; let mg = 5; let s = 6;
  let fe = 0.4;

  let height = 0.2;
  let rootLength = 0.3;
  let leafCount = 0;
  let freshBiomass = 0.02;
  let waterUptake = 6;
  let growthRate = 1.5;
  let boltingRisk = 0.0;
  let leafType: CorianderNormalGrowthState["leafType"] = "Basal Fan";
  let umbelFlowerCount = 0;
  let plantEffect = "Coriander split-seed imbibes nutrient-free water; radicle emerges.";

  if (t <= 6) {
    // Phase 1: Germination (Days 0–6)
    const r = t / 6;
    phaseName = "Germination & Radicle Emergence";
    stage = "Germination";
    ec = 0.10 + r * 0.25;
    tds = Math.round(55 + r * 140);
    pH = 6.40 - r * 0.10;
    doVal = 8.6 - r * 0.2;
    waterTemp = 18.2;
    airTemp = 19.5;
    humidity = 75 - r * 5;
    ledIntensity = 90 + r * 50;
    lux = Math.round(5500 + r * 3000);

    height = 0.2 + r * 2.2;
    rootLength = 0.3 + r * 3.5;
    leafCount = Math.round(r * 2);
    freshBiomass = 0.02 + r * 0.6;
    waterUptake = 6 + r * 12;
    growthRate = 1.5 + r * 2.0;
    boltingRisk = 0.02;
    leafType = "Basal Fan";
    umbelFlowerCount = 0;
    plantEffect = "Cotyledon pair opens. Slender hypocotyl reaches toward LED light.";
  } else if (t <= 15) {
    // Phase 2: Seedling & First True Fan Leaves (Days 7–15)
    const r = (t - 6) / 9;
    phaseName = "Seedling & Basal Rosette";
    stage = "Seedling";
    ec = 0.35 + r * 0.75; // 0.35 -> 1.10
    tds = Math.round(195 + r * 420);
    pH = 6.30 + r * 0.15; // ~6.45
    doVal = 8.4 - r * 0.4;
    waterTemp = 18.5 + r * 0.5;
    airTemp = 20.0;
    humidity = 70 - r * 5;
    ledIntensity = 140 + r * 80; // up to 220
    lux = Math.round(8500 + r * 5000);

    n = 12 + r * 70;
    p = 6 + r * 20;
    k = 15 + r * 85;
    ca = 10 + r * 50;
    mg = 5 + r * 20;
    s = 6 + r * 24;
    fe = 0.4 + r * 0.8;

    height = 2.4 + r * 6.5; // 2.4 -> 8.9 cm
    rootLength = 3.8 + r * 7.5; // 3.8 -> 11.3 cm
    leafCount = 2 + Math.round(r * 6); // 2 -> 8
    freshBiomass = 0.62 + r * 11.0;
    waterUptake = 18 + r * 45;
    growthRate = 3.5 + r * 2.5;
    boltingRisk = 0.05 + r * 0.05;
    leafType = "Basal Fan";
    umbelFlowerCount = 0;
    plantEffect = "Serrated basal fan leaves emerge with signature cilantro aroma.";
  } else if (t <= 28) {
    // Phase 3: Rapid Vegetative Canopy (Days 16–28)
    const r = (t - 15) / 13;
    phaseName = "Rapid Vegetative Canopy";
    stage = "Vegetative";
    ec = 1.10 + r * 0.45; // 1.10 -> 1.55 mS/cm
    tds = Math.round(615 + r * 260);
    pH = 6.45 + r * 0.05; // 6.50
    doVal = 8.0 - r * 0.5;
    waterTemp = 19.0;
    airTemp = 20.5;
    humidity = 65;
    ledIntensity = 220 + r * 40; // ~260 PPFD
    lux = Math.round(13500 + r * 2500);

    n = 82 + r * 68; // -> 150 ppm
    p = 26 + r * 14; // -> 40 ppm
    k = 100 + r * 80; // -> 180 ppm
    ca = 60 + r * 50; // -> 110 ppm
    mg = 25 + r * 15; // -> 40 ppm
    s = 30 + r * 20; // -> 50 ppm
    fe = 1.2 + r * 0.8; // -> 2.0 ppm

    height = 8.9 + r * 12.0; // 8.9 -> 20.9 cm
    rootLength = 11.3 + r * 10.0; // 11.3 -> 21.3 cm
    leafCount = 8 + Math.round(r * 14); // 8 -> 22
    freshBiomass = 11.6 + r * 68.0; // up to ~80g
    waterUptake = 63 + r * 110;
    growthRate = 6.0 - r * 1.5;
    boltingRisk = 0.10 + r * 0.10;
    leafType = "Basal Fan";
    umbelFlowerCount = 0;
    plantEffect = "Dense basal rosette with heavily divided aromatic fan leaves.";
  } else if (t <= 40) {
    // Phase 4: Prime Harvest Maturity (Days 29–40)
    const r = (t - 28) / 12;
    phaseName = "Prime Commercial Harvest";
    stage = "Mature";
    ec = 1.55 - r * 0.10; // steady ~1.50
    tds = Math.round(875 - r * 55);
    pH = 6.50 + r * 0.08;
    doVal = 7.5 - r * 0.3;
    waterTemp = 19.2;
    airTemp = 20.5;
    humidity = 62;
    ledIntensity = 250;
    lux = 15000;

    n = 150 - r * 15;
    p = 40;
    k = 180 - r * 10;
    ca = 110;
    mg = 40;
    s = 50;
    fe = 2.0;

    height = 20.9 + r * 5.5; // ~26.4 cm
    rootLength = 21.3 + r * 4.0; // ~25.3 cm
    leafCount = 22 + Math.round(r * 8); // ~30 leaves
    freshBiomass = 79.6 + r * 65.0; // ~145g
    waterUptake = 173 + r * 20;
    growthRate = 4.5 - r * 2.0;
    boltingRisk = 0.20 + r * 0.25; // climbing to 0.45
    leafType = r > 0.7 ? "Transitional" : "Basal Fan";
    umbelFlowerCount = 0;
    plantEffect = "Canopy fully packed; peak linalool aroma. Harvest before central stalk bolts.";
  } else {
    // Phase 5: Over-Mature / Bolting (Days 41–50+)
    const r = Math.min(1.0, (t - 40) / 10);
    phaseName = "Bolting & Inflorescence";
    stage = "Bolting";
    health = Math.max(30, 95 - r * 55);
    ec = 1.45 - r * 0.40;
    tds = Math.round(820 - r * 240);
    pH = 6.58 + r * 0.45;
    doVal = 7.2 - r * 1.5;
    waterTemp = 20.5;
    airTemp = 22.0;
    humidity = 58;
    ledIntensity = 250;
    lux = 15000;

    height = 26.4 + r * 22.0; // central stem shoots up to 48 cm
    rootLength = 25.3 + r * 2.0;
    leafCount = 30 + Math.round(r * 10); // feathery leaflets
    freshBiomass = 144.6 - r * 35.0; // stems get fibrous, loses commercial leaf weight
    waterUptake = 193 - r * 50;
    growthRate = Math.max(0.5, 2.5 - r * 2.0);
    boltingRisk = 0.45 + r * 0.55; // up to 1.0
    leafType = "Feathery Bolting";
    umbelFlowerCount = Math.round(1 + r * 5); // 1 to 6 umbels
    plantEffect = "Stem rapidly elongates; leaves transform into thread-like feathery segments; white umbels bloom.";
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
    n: Math.round(n),
    p: Math.round(p),
    k: Math.round(k),
    ca: Math.round(ca),
    mg: Math.round(mg),
    s: Math.round(s),
    fe: parseFloat(fe.toFixed(2)),
    mn: 0.40,
    zn: 0.15,
    cu: 0.04,
    b: 0.30,
    mo: 0.03,
    cl: 2.5,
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

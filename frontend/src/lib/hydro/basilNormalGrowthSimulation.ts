/**
 * Sweet Basil (Ocimum basilicum) Normal Growth 40-Day NFT Simulation Engine
 *
 * Lifecycle: Days 0–40 (seed-to-prime harvest in NFT).
 * Phases:
 *  Phase 1 – Germination (Days 0–5):   Warmth (24°C), moist, gelatinous mucilage coat on seed.
 *  Phase 2 – Seedling (Days 6–12):     First pair of opposite decussate true leaves; EC 0.8–1.1.
 *  Phase 3 – Vegetative (Days 13–24):  Axillary branching, characteristic square stem, cupped leaves.
 *  Phase 4 – Prime Harvest (Days 25–35): Maximum essential oil density (linalool/eugenol), ~180g biomass.
 *  Phase 5 – Inflorescence (Days 36–45+): Terminal flower spires emerge; stem woodiness.
 */

export interface BasilNormalGrowthState {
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
  aromaIndex: number;      // 0.0–1.0
  chillingInjuryIndex: number; // 0.0–1.0
  flowerSpikeCount: number;
  plantEffect: string;
}

export function getBasilNormalGrowthState(age: number): BasilNormalGrowthState {
  const t = Math.max(0, age);

  let phaseName = "Germination";
  let stage: BasilNormalGrowthState["stage"] = "Germination";
  let health = 100;

  let ec = 0.12;
  let tds = 65;
  let pH = 6.00;
  let doVal = 8.2;
  let waterTemp = 22.5;
  let airTemp = 24.5;
  let humidity = 70;
  let ledIntensity = 120;
  let lux = 7000;

  let n = 15; let p = 8; let k = 18; let ca = 14; let mg = 8; let s = 6;
  let fe = 0.5;

  let height = 0.3;
  let rootLength = 0.4;
  let leafCount = 0;
  let freshBiomass = 0.03;
  let waterUptake = 8;
  let growthRate = 2.0;
  let aromaIndex = 0.05;
  let chillingInjuryIndex = 0.0;
  let flowerSpikeCount = 0;
  let plantEffect = "Basil seeds swell with clear mucilaginous halo; radicle penetrates rockwool.";

  if (t <= 5) {
    // Phase 1: Germination (Days 0–5)
    const r = t / 5;
    phaseName = "Germination & Cotyledon Opening";
    stage = "Germination";
    ec = 0.12 + r * 0.28;
    tds = Math.round(65 + r * 155);
    pH = 6.00 + r * 0.05;
    doVal = 8.2 - r * 0.2;
    waterTemp = 22.8;
    airTemp = 24.8;
    humidity = 72 - r * 4;
    ledIntensity = 120 + r * 60;
    lux = Math.round(7000 + r * 3500);

    height = 0.3 + r * 2.5;
    rootLength = 0.4 + r * 3.6;
    leafCount = Math.round(r * 2);
    freshBiomass = 0.03 + r * 0.8;
    waterUptake = 8 + r * 15;
    growthRate = 2.0 + r * 2.5;
    aromaIndex = 0.05 + r * 0.10;
    plantEffect = "Opposite cotyledon leaves emerge; light peppery basil aroma begins.";
  } else if (t <= 12) {
    // Phase 2: Seedling & Decussate Leaves (Days 6–12)
    const r = (t - 5) / 7;
    phaseName = "Seedling Decussate Pairs";
    stage = "Seedling";
    ec = 0.40 + r * 0.65; // 0.40 -> 1.05 mS/cm
    tds = Math.round(220 + r * 365);
    pH = 6.05 + r * 0.05; // 6.10
    doVal = 8.0 - r * 0.4;
    waterTemp = 23.0;
    airTemp = 25.0;
    humidity = 68 - r * 5;
    ledIntensity = 180 + r * 100; // up to 280
    lux = Math.round(10500 + r * 5500);

    n = 15 + r * 75;
    p = 8 + r * 22;
    k = 18 + r * 92;
    ca = 14 + r * 66;
    mg = 8 + r * 24;
    s = 6 + r * 24;
    fe = 0.5 + r * 1.0;

    height = 2.8 + r * 6.2; // 2.8 -> 9.0 cm
    rootLength = 4.0 + r * 8.0; // 4.0 -> 12.0 cm
    leafCount = 2 + Math.round(r * 6); // 2 -> 8 leaves (4 pairs)
    freshBiomass = 0.83 + r * 14.0;
    waterUptake = 23 + r * 55;
    growthRate = 4.5 + r * 2.5;
    aromaIndex = 0.15 + r * 0.35;
    plantEffect = "Distinctive square stem forms; glossy convex cupped true leaves expand.";
  } else if (t <= 24) {
    // Phase 3: Rapid Vegetative Canopy (Days 13–24)
    const r = (t - 12) / 12;
    phaseName = "Vegetative Canopy & Axillary Shoots";
    stage = "Vegetative";
    ec = 1.05 + r * 0.40; // 1.05 -> 1.45 mS/cm
    tds = Math.round(585 + r * 225);
    pH = 6.10 + r * 0.05; // 6.15
    doVal = 7.6 - r * 0.5;
    waterTemp = 23.2;
    airTemp = 25.5;
    humidity = 63;
    ledIntensity = 280 + r * 70; // 350 PPFD
    lux = Math.round(16000 + r * 4000);

    n = 90 + r * 70; // 160 ppm
    p = 30 + r * 15; // 45 ppm
    k = 110 + r * 90; // 200 ppm
    ca = 80 + r * 60; // 140 ppm
    mg = 32 + r * 18; // 50 ppm
    s = 30 + r * 18; // 48 ppm
    fe = 1.5 + r * 1.0; // 2.5 ppm

    height = 9.0 + r * 15.0; // 9.0 -> 24.0 cm
    rootLength = 12.0 + r * 11.0; // 12.0 -> 23.0 cm
    leafCount = 8 + Math.round(r * 20); // 8 -> 28 leaves
    freshBiomass = 14.8 + r * 95.0; // up to ~110g
    waterUptake = 78 + r * 130;
    growthRate = 7.0 - r * 1.5;
    aromaIndex = 0.50 + r * 0.35; // climbing to 0.85
    plantEffect = "Vigorous axillary branch generation. Glossy cupped leaves rich in sweet linalool.";
  } else if (t <= 35) {
    // Phase 4: Prime Harvest Maturity (Days 25–35)
    const r = (t - 24) / 11;
    phaseName = "Prime Commercial Harvest";
    stage = "Mature";
    ec = 1.45 - r * 0.05; // steady 1.40 mS/cm
    tds = Math.round(810 - r * 30);
    pH = 6.15 + r * 0.05; // 6.20
    doVal = 7.1 - r * 0.3;
    waterTemp = 23.0;
    airTemp = 25.0;
    humidity = 60;
    ledIntensity = 350;
    lux = 20000;

    n = 160 - r * 10;
    p = 45;
    k = 200 - r * 10;
    ca = 140;
    mg = 50;
    s = 48;
    fe = 2.5;

    height = 24.0 + r * 6.0; // 24 -> 30 cm
    rootLength = 23.0 + r * 4.0; // 23 -> 27 cm
    leafCount = 28 + Math.round(r * 12); // ~40 leaves
    freshBiomass = 109.8 + r * 75.0; // ~185g
    waterUptake = 208 + r * 25;
    growthRate = 5.5 - r * 2.5;
    aromaIndex = 0.85 + r * 0.15; // 1.0 (peak aroma)
    flowerSpikeCount = 0;
    plantEffect = "Full aromatic bush canopy. Involute cupped leaves ready for commercial top harvest.";
  } else {
    // Phase 5: Over-Mature / Flowering Spike (Days 36–45+)
    const r = Math.min(1.0, (t - 35) / 10);
    phaseName = "Inflorescence & Woodiness";
    stage = "Bolting";
    health = Math.max(35, 95 - r * 50);
    ec = 1.40 - r * 0.35;
    tds = Math.round(780 - r * 200);
    pH = 6.20 + r * 0.35;
    doVal = 6.8 - r * 1.2;
    waterTemp = 23.5;
    airTemp = 26.0;
    humidity = 58;
    ledIntensity = 350;
    lux = 20000;

    height = 30.0 + r * 16.0; // spikes rise to 46 cm
    rootLength = 27.0 + r * 2.0;
    leafCount = 40 + Math.round(r * 8);
    freshBiomass = 184.8 - r * 30.0; // woodiness increases, commercial yield drops
    waterUptake = 233 - r * 45;
    growthRate = Math.max(0.5, 3.0 - r * 2.2);
    aromaIndex = 1.0 - r * 0.40; // bitter notes take over
    flowerSpikeCount = Math.round(1 + r * 4); // 1 to 5 flower spires
    plantEffect = "Terminal flower spires bloom with white/violet petals; lower stem becomes woody and leaves turn slightly bitter.";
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
    mn: 0.45,
    zn: 0.18,
    cu: 0.04,
    b: 0.35,
    mo: 0.03,
    cl: 2.0,
    height: parseFloat(height.toFixed(1)),
    rootLength: parseFloat(rootLength.toFixed(1)),
    leafCount,
    freshBiomass: parseFloat(freshBiomass.toFixed(1)),
    waterUptake: Math.round(waterUptake),
    growthRate: parseFloat(growthRate.toFixed(1)),
    aromaIndex: parseFloat(aromaIndex.toFixed(2)),
    chillingInjuryIndex: parseFloat(chillingInjuryIndex.toFixed(2)),
    flowerSpikeCount,
    plantEffect,
  };
}

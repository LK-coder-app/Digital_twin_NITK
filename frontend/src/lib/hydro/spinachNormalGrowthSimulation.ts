/**
 * Spinach (Spinacia oleracea) Normal Growth 45-Day NFT Simulation Engine
 *
 * Lifecycle: Days 0–45 (seed-to-harvest for NFT hybrid spinach).
 * Phases:
 *  Phase 1 – Germination (Days 0–7):   Cool, moist, near-zero EC.
 *  Phase 2 – Seedling (Days 8–14):     First true leaves; introduce nutrients.
 *  Phase 3 – Early Vegetative (Days 15–25): Rapid leaf production, N-dominant.
 *  Phase 4 – Late Vegetative/Harvest Ready (Days 26–35): Peak biomass ~200–250g.
 *  Phase 5 – Bolting Risk / Over-Mature (Days 36–45+): Stem elongation if untouched.
 *
 * Biological sources:
 *  - pH 6.0–6.5, EC 0–0.3 (germ), 0.6–1.0 (seedling), 1.4–1.8 (veg), 1.8–2.3 (mature).
 *  - Photoperiod kept ≤12h to suppress bolting.
 *  - Water temp 18–21°C critical for DO maintenance.
 */

export interface SpinachNormalGrowthState {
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
  plantEffect: string;
}

export function getSpinachNormalGrowthState(age: number): SpinachNormalGrowthState {
  const t = Math.max(0, age);

  let phaseName = "Germination";
  let stage: SpinachNormalGrowthState["stage"] = "Germination";
  let health = 100;

  let ec = 0.10;
  let tds = 60;
  let pH = 6.20;
  let doVal = 8.5;
  let waterTemp = 18.5;
  let airTemp = 20.0;
  let humidity = 80;
  let ledIntensity = 80;
  let lux = 5000;

  let n = 15; let p = 8; let k = 20; let ca = 12; let mg = 6; let s = 8;
  let fe = 0.5; let mn = 0.12; let zn = 0.04; let cu = 0.008; let b = 0.10; let mo = 0.012; let cl = 1.5;

  let height = 0.3;
  let rootLength = 0.4;
  let leafCount = 0;
  let freshBiomass = 0.03;
  let waterUptake = 8;
  let growthRate = 1.8;
  let boltingRisk = 0.0;
  let plantEffect = "Seed imbibition and radicle emergence. Cotyledons begin to open.";

  if (t <= 7) {
    // Phase 1: Germination (Days 0–7) — plain/near-zero EC water
    const r = t / 7;
    phaseName = "Germination & Imbibition";
    stage = "Germination";
    ec = parseFloat((0.05 + r * 0.15).toFixed(2));
    tds = Math.round(ec * 640);
    pH = parseFloat((6.20 - r * 0.10).toFixed(2));
    doVal = parseFloat((8.5 - r * 0.2).toFixed(1));
    waterTemp = 18.5;
    airTemp = 20.0;
    humidity = Math.round(80 - r * 5);
    ledIntensity = Math.round(70 + r * 50);
    lux = Math.round(4500 + r * 2000);

    n = Math.round(10 + r * 15); p = Math.round(6 + r * 5); k = Math.round(15 + r * 15);
    ca = Math.round(10 + r * 8); mg = Math.round(5 + r * 4); s = Math.round(6 + r * 5);
    fe = 0.5; mn = 0.12; zn = 0.04; cu = 0.008; b = 0.10; mo = 0.012; cl = 1.5;

    height = parseFloat((0.2 + r * 0.8).toFixed(1));
    rootLength = parseFloat((0.2 + r * 0.8).toFixed(1));
    leafCount = 0;
    freshBiomass = parseFloat((0.02 + r * 0.10).toFixed(2));
    waterUptake = Math.round(5 + r * 8);
    growthRate = 1.8;
    boltingRisk = 0.0;
    plantEffect = "Radicle emergence; cotyledons unfolding. Seed reserve utilization active.";

  } else if (t <= 14) {
    // Phase 2: Seedling (Days 8–14) — introduce light nutrients
    const r = (t - 7) / 7;
    phaseName = "Seedling & First True Leaves";
    stage = "Seedling";
    ec = parseFloat((0.60 + r * 0.40).toFixed(2));
    tds = Math.round(ec * 640);
    pH = parseFloat((6.20 - r * 0.05).toFixed(2));
    doVal = 8.2;
    waterTemp = 19.0;
    airTemp = 20.5;
    humidity = Math.round(75 - r * 3);
    ledIntensity = Math.round(120 + r * 60);
    lux = Math.round(7000 + r * 4000);

    n = Math.round(55 + r * 55); p = Math.round(18 + r * 8); k = Math.round(60 + r * 55);
    ca = Math.round(35 + r * 30); mg = Math.round(14 + r * 8); s = Math.round(18 + r * 10);
    fe = 0.8; mn = 0.18; zn = 0.08; cu = 0.012; b = 0.15; mo = 0.018; cl = 2.0;

    height = parseFloat((1.0 + r * 2.5).toFixed(1));
    rootLength = parseFloat((1.0 + r * 3.5).toFixed(1));
    leafCount = Math.round(r * 3);
    freshBiomass = parseFloat((0.12 + r * 1.88).toFixed(2));
    waterUptake = Math.round(13 + r * 20);
    growthRate = 2.2;
    boltingRisk = 0.0;
    plantEffect = "First true leaves appear; dark green, slightly glossy. Root mat starts forming on channel floor.";

  } else if (t <= 25) {
    // Phase 3: Early Vegetative (Days 15–25) — rapid N-dominant growth
    const r = (t - 14) / 11;
    phaseName = "Early Vegetative – Rapid Leaf Production";
    stage = "Vegetative";
    ec = parseFloat((1.40 + r * 0.40).toFixed(2));
    tds = Math.round(ec * 640);
    pH = 6.15;
    doVal = parseFloat((8.2 - r * 0.3).toFixed(1));
    waterTemp = parseFloat((19.0 + r * 1.5).toFixed(1));
    airTemp = parseFloat((20.5 + r * 1.5).toFixed(1));
    humidity = Math.round(72 - r * 5);
    ledIntensity = Math.round(180 + r * 50);
    lux = Math.round(11000 + r * 4000);

    n = Math.round(120 + r * 55); p = Math.round(28 + r * 6); k = Math.round(140 + r * 60);
    ca = Math.round(75 + r * 30); mg = Math.round(24 + r * 6); s = Math.round(32 + r * 10);
    fe = 1.2; mn = 0.28; zn = 0.12; cu = 0.018; b = 0.18; mo = 0.022; cl = 2.5;

    height = parseFloat((3.5 + r * 8.5).toFixed(1));
    rootLength = parseFloat((4.5 + r * 9.5).toFixed(1));
    leafCount = Math.round(3 + r * 6);
    freshBiomass = parseFloat((2.0 + r * 55.0).toFixed(1));
    waterUptake = Math.round(35 + r * 100);
    growthRate = 3.1;
    boltingRisk = 0.0;
    plantEffect = "Intense leaf production. Dark, broad, crinkled leaves with prominent midrib. Dense white root mat.";

  } else if (t <= 35) {
    // Phase 4: Maturation & Harvest Ready (Days 26–35) — peak biomass
    const r = (t - 25) / 10;
    phaseName = "Harvest Maturity";
    stage = "Mature";
    ec = parseFloat((1.80 + r * 0.30).toFixed(2));
    tds = Math.round(ec * 640);
    pH = 6.15;
    doVal = parseFloat((7.9 - r * 0.3).toFixed(1));
    waterTemp = parseFloat((20.5 + r * 0.5).toFixed(1));
    airTemp = parseFloat((22.0 + r * 0.5).toFixed(1));
    humidity = Math.round(67 - r * 4);
    ledIntensity = 230;
    lux = 15000;

    n = 200; p = 40; k = 250; ca = 120; mg = 32; s = 48;
    fe = 2.0; mn = 0.40; zn = 0.20; cu = 0.03; b = 0.25; mo = 0.03; cl = 3.5;

    height = parseFloat((12.0 + r * 10.0).toFixed(1));
    rootLength = parseFloat((14.0 + r * 4.0).toFixed(1));
    leafCount = Math.round(9 + r * 6);
    freshBiomass = parseFloat((57.0 + r * 163.0).toFixed(1));  // peaks ~220g
    waterUptake = Math.round(135 + r * 115);
    growthRate = 1.6;
    boltingRisk = parseFloat((r * 0.05).toFixed(2));  // very low if photoperiod controlled
    plantEffect = "Full commercial harvest size. Broad, dark-green leaves with dense rosette form. Harvest window open.";

  } else {
    // Phase 5: Bolting / Over-Mature (Days 36–70+)
    const r = Math.min(1.0, (t - 35) / 35);
    phaseName = "Bolting & Senescence";
    stage = "Bolting";
    ec = parseFloat((2.10 + r * 0.20).toFixed(2));
    tds = Math.round(ec * 640);
    pH = parseFloat((6.15 + r * 0.35).toFixed(2));
    doVal = Math.max(4.0, parseFloat((7.6 - r * 3.6).toFixed(1)));
    waterTemp = parseFloat((21.0 + r * 2.0).toFixed(1));
    airTemp = parseFloat((22.5 + r * 2.0).toFixed(1));
    humidity = Math.round(63 - r * 15);
    ledIntensity = 230;
    lux = 15000;

    n = Math.max(30, Math.round(200 - r * 150));
    p = Math.max(8, Math.round(40 - r * 30));
    k = Math.max(40, Math.round(250 - r * 180));
    ca = Math.max(20, Math.round(120 - r * 90));
    mg = Math.max(6, Math.round(32 - r * 24)); s = Math.max(8, Math.round(48 - r * 36));
    fe = 0.8; mn = 0.15; zn = 0.06; cu = 0.012; b = 0.10; mo = 0.015; cl = 2.0;

    height = parseFloat((22.0 + r * 18.0).toFixed(1));  // bolting stem elongation
    rootLength = parseFloat((18.0 - r * 5.0).toFixed(1));
    leafCount = Math.max(4, Math.round(15 - r * 8));
    freshBiomass = Math.max(20.0, parseFloat((220.0 - r * 190.0).toFixed(1)));
    waterUptake = Math.max(0, Math.round(250 - r * 250));
    health = Math.max(0, Math.round(100 - r * 100));
    growthRate = 0.0;
    boltingRisk = Math.min(1.0, parseFloat((0.1 + r * 0.9).toFixed(2)));
    plantEffect = r > 0.5
      ? "Stem elongation complete. Flower spikes emerge. Leaves bitter and unharvestable."
      : "Bolting has begun — central stem elongating rapidly. Leaves become smaller and more arrow-shaped.";
  }

  return {
    t: parseFloat(t.toFixed(2)),
    phaseName,
    stage,
    health,
    ec,
    tds,
    pH,
    doVal,
    waterTemp,
    airTemp,
    humidity,
    ledIntensity,
    lux,
    n, p, k, ca, mg, s,
    fe, mn, zn, cu, b, mo, cl,
    height,
    rootLength,
    leafCount,
    freshBiomass,
    waterUptake,
    growthRate,
    boltingRisk,
    plantEffect,
  };
}

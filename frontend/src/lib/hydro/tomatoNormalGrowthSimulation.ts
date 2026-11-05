/**
 * Tomato (Solanum lycopersicum) Normal Growth 120-Day NFT Simulation Engine
 *
 * Lifecycle: Days 0–120 (seed-to-final-harvest for determinate cherry tomato in NFT).
 * Phases:
 *  Phase 1 – Seedling/Establishment (Days 0–20): Germination → first true leaves.
 *  Phase 2 – Vegetative (Days 21–45): Stem elongation, canopy build, root mat expansion.
 *  Phase 3 – Flowering & Fruit Set (Days 46–70): Truss development, pollination.
 *  Phase 4 – Fruiting & Harvest (Days 71–100): Continuous ripening, peak EC/K demand.
 *  Phase 5 – Late / Senescence (Days 101–120+): Declining yield, crop termination.
 *
 * Biological sources:
 *  - EC: 0.8–1.2 (seedling) → 1.5–2.0 (veg) → 2.2–2.7 (flower) → 2.5–3.0+ (fruit).
 *  - pH: 5.5–5.8 (seedling) → 5.8–6.2 (veg) → 5.8–6.3 (fruit).
 *  - Ca:K ratio management critical to prevent Blossom-End Rot.
 */

export interface TomatoNormalGrowthState {
  t: number;
  phaseName: string;
  stage: "Seedling" | "Vegetative" | "Flowering" | "Fruiting" | "Senescent";
  health: number;
  phenoStage: "Seedling" | "Vegetative" | "Flowering" | "Fruiting" | "Senescent";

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
  trussCount: number;      // fruit trusses (clusters)
  fruitCount: number;      // individual fruits ripening
  freshBiomass: number;    // grams (shoot + fruit)
  fruitWeight: number;     // grams (accumulated fruit harvest weight)
  waterUptake: number;     // mL/day
  growthRate: number;      // % daily
  berRisk: number;         // Blossom-End Rot risk 0.0–1.0
  plantEffect: string;
}

export function getTomatoNormalGrowthState(age: number): TomatoNormalGrowthState {
  const t = Math.max(0, age);

  let phaseName = "Seedling & Establishment";
  let stage: TomatoNormalGrowthState["stage"] = "Seedling";
  let phenoStage: TomatoNormalGrowthState["stage"] = "Seedling";
  let health = 100;

  let ec = 0.90;
  let tds = Math.round(0.90 * 640);
  let pH = 5.70;
  let doVal = 8.5;
  let waterTemp = 20.0;
  let airTemp = 23.0;
  let humidity = 75;
  let ledIntensity = 200;
  let lux = 12000;

  let n = 120; let p = 45; let k = 180; let ca = 140; let mg = 45; let s = 65;
  let fe = 2.0; let mn = 0.30; let zn = 0.15; let cu = 0.025; let b = 0.30; let mo = 0.025; let cl = 1.5;

  let height = 1.0;
  let rootLength = 0.5;
  let leafCount = 0;
  let trussCount = 0;
  let fruitCount = 0;
  let freshBiomass = 0.05;
  let fruitWeight = 0.0;
  let waterUptake = 10;
  let growthRate = 2.5;
  let berRisk = 0.0;
  let plantEffect = "Germination and cotyledon emergence. Tap root enters NFT channel.";

  if (t <= 20) {
    // Phase 1: Seedling (Days 0–20)
    const r = t / 20;
    phaseName = "Seedling & Establishment";
    stage = "Seedling"; phenoStage = "Seedling";
    ec = parseFloat((0.80 + r * 0.50).toFixed(2));
    tds = Math.round(ec * 640);
    pH = parseFloat((5.55 + r * 0.20).toFixed(2));
    doVal = parseFloat((8.5 - r * 0.3).toFixed(1));
    waterTemp = 20.0;
    airTemp = parseFloat((22.0 + r * 1.5).toFixed(1));
    humidity = Math.round(75 - r * 5);
    ledIntensity = Math.round(180 + r * 80);
    lux = Math.round(11000 + r * 5000);

    n = Math.round(100 + r * 60); p = Math.round(40 + r * 15); k = Math.round(150 + r * 60);
    ca = Math.round(120 + r * 40); mg = Math.round(40 + r * 12); s = Math.round(55 + r * 20);
    fe = parseFloat((1.5 + r * 0.8).toFixed(1)); mn = 0.30; zn = 0.15; cu = 0.025; b = 0.30; mo = 0.025; cl = 1.5;

    height = parseFloat((0.5 + r * 20.0).toFixed(1));
    rootLength = parseFloat((0.3 + r * 8.0).toFixed(1));
    leafCount = Math.round(r * 8);
    trussCount = 0; fruitCount = 0;
    freshBiomass = parseFloat((0.05 + r * 19.95).toFixed(1));
    fruitWeight = 0.0;
    waterUptake = Math.round(10 + r * 60);
    growthRate = 2.5;
    berRisk = 0.0;
    plantEffect = "Cotyledons → first true leaves. Root hairs entering NFT channel. High phosphorus demand for root set.";

  } else if (t <= 45) {
    // Phase 2: Vegetative (Days 21–45)
    const r = (t - 20) / 25;
    phaseName = "Rapid Vegetative Growth";
    stage = "Vegetative"; phenoStage = "Vegetative";
    ec = parseFloat((1.50 + r * 0.60).toFixed(2));
    tds = Math.round(ec * 640);
    pH = parseFloat((5.85 + r * 0.20).toFixed(2));
    doVal = parseFloat((8.2 - r * 0.4).toFixed(1));
    waterTemp = parseFloat((20.0 + r * 1.0).toFixed(1));
    airTemp = parseFloat((23.5 + r * 1.0).toFixed(1));
    humidity = Math.round(70 - r * 5);
    ledIntensity = Math.round(260 + r * 80);
    lux = Math.round(16000 + r * 6000);

    n = Math.round(160 + r * 50); p = Math.round(55 + r * 10); k = Math.round(220 + r * 60);
    ca = Math.round(160 + r * 30); mg = Math.round(52 + r * 10); s = Math.round(75 + r * 15);
    fe = 2.5; mn = 0.40; zn = 0.22; cu = 0.035; b = 0.40; mo = 0.035; cl = 1.8;

    height = parseFloat((20.5 + r * 70.0).toFixed(1));
    rootLength = parseFloat((8.3 + r * 17.0).toFixed(1));
    leafCount = Math.round(8 + r * 16);
    trussCount = 0; fruitCount = 0;
    freshBiomass = parseFloat((20.0 + r * 130.0).toFixed(1));
    fruitWeight = 0.0;
    waterUptake = Math.round(70 + r * 180);
    growthRate = 3.5;
    berRisk = parseFloat((r * 0.03).toFixed(2));
    plantEffect = "Rapid internodal extension. Compound leaves with 5–7 leaflets emerge. Dense root mat fills NFT channel.";

  } else if (t <= 70) {
    // Phase 3: Flowering & Fruit Set (Days 46–70)
    const r = (t - 45) / 25;
    phaseName = "Flowering & Fruit Set";
    stage = "Flowering"; phenoStage = "Flowering";
    ec = parseFloat((2.10 + r * 0.60).toFixed(2));
    tds = Math.round(ec * 640);
    pH = parseFloat((6.05 + r * 0.15).toFixed(2));
    doVal = parseFloat((7.8 - r * 0.4).toFixed(1));
    waterTemp = parseFloat((21.0 + r * 0.5).toFixed(1));
    airTemp = parseFloat((24.5 + r * 0.5).toFixed(1));
    humidity = Math.round(65 - r * 5);
    ledIntensity = Math.round(340 + r * 40);
    lux = Math.round(22000 + r * 4000);

    n = Math.round(210 + r * 10); p = Math.round(65 + r * 10); k = Math.round(280 + r * 80);
    ca = Math.round(190 + r * 10); mg = Math.round(62 + r * 5); s = Math.round(90 + r * 10);
    fe = 3.0; mn = 0.48; zn = 0.28; cu = 0.045; b = 0.50; mo = 0.045; cl = 2.0;

    height = parseFloat((90.5 + r * 50.0).toFixed(1));
    rootLength = parseFloat((25.3 + r * 10.0).toFixed(1));
    leafCount = Math.round(24 + r * 10);
    trussCount = Math.round(r * 5);
    fruitCount = Math.round(r * 15);
    freshBiomass = parseFloat((150.0 + r * 100.0).toFixed(1));
    fruitWeight = parseFloat((r * 50.0).toFixed(1));
    waterUptake = Math.round(250 + r * 100);
    growthRate = 2.0;
    berRisk = parseFloat((0.03 + r * 0.05).toFixed(2));
    plantEffect = `Truss ${Math.round(r * 5)} flowering. Yellow 5-petaled flowers require gentle vibration/air movement for pollination. Boron critical for pollen viability.`;

  } else if (t <= 100) {
    // Phase 4: Fruiting & Harvest (Days 71–100)
    const r = (t - 70) / 30;
    phaseName = "Fruiting & Continuous Harvest";
    stage = "Fruiting"; phenoStage = "Fruiting";
    ec = parseFloat((2.70 + r * 0.30).toFixed(2));
    tds = Math.round(ec * 640);
    pH = parseFloat((6.20 + r * 0.10).toFixed(2));
    doVal = parseFloat((7.4 - r * 0.5).toFixed(1));
    waterTemp = parseFloat((21.5 + r * 0.5).toFixed(1));
    airTemp = 25.0;
    humidity = Math.round(60 - r * 5);
    ledIntensity = Math.round(380 + r * 20);
    lux = Math.round(26000 + r * 2000);

    n = Math.round(220 - r * 20); p = Math.round(75 + r * 5); k = Math.round(360 + r * 50);
    ca = Math.round(200 - r * 20); mg = Math.round(67 - r * 5); s = Math.round(100 - r * 5);
    fe = 3.0; mn = 0.50; zn = 0.30; cu = 0.05; b = 0.50; mo = 0.05; cl = 2.0;

    height = parseFloat((140.5 + r * 30.0).toFixed(1));
    rootLength = parseFloat((35.3 + r * 5.0).toFixed(1));
    leafCount = Math.round(34 + r * 5);
    trussCount = Math.round(5 + r * 8);
    fruitCount = Math.round(15 + r * 40);
    freshBiomass = parseFloat((250.0 + r * 150.0).toFixed(1));
    fruitWeight = parseFloat((50.0 + r * 700.0).toFixed(1));  // Accumulated harvest ~750g
    waterUptake = Math.round(350 + r * 50);
    growthRate = 0.8;
    berRisk = parseFloat((0.08 + r * 0.04).toFixed(2));
    plantEffect = `${Math.round(15 + r * 40)} fruits sizing and ripening. Green → turning yellow → red. Potassium peaks for fruit sugar (°Brix) accumulation.`;

  } else {
    // Phase 5: Senescence (Days 101–120+)
    const r = Math.min(1.0, (t - 100) / 20);
    phaseName = "Late Season & Senescence";
    stage = "Senescent"; phenoStage = "Senescent";
    ec = parseFloat((3.00 - r * 0.80).toFixed(2));
    tds = Math.round(ec * 640);
    pH = parseFloat((6.30 + r * 0.20).toFixed(2));
    doVal = Math.max(4.0, parseFloat((6.9 - r * 2.9).toFixed(1)));
    waterTemp = 22.0;
    airTemp = 25.0;
    humidity = Math.round(55 - r * 10);
    ledIntensity = 380;
    lux = 28000;

    n = Math.max(40, Math.round(200 - r * 140));
    p = Math.max(15, Math.round(80 - r * 55));
    k = Math.max(80, Math.round(410 - r * 300));
    ca = Math.max(30, Math.round(180 - r * 140));
    mg = Math.max(10, Math.round(62 - r * 48)); s = Math.max(15, Math.round(95 - r * 75));
    fe = 1.2; mn = 0.20; zn = 0.10; cu = 0.02; b = 0.20; mo = 0.02; cl = 1.5;

    health = Math.max(0, Math.round(100 - r * 100));
    height = parseFloat((170.5 - r * 30.0).toFixed(1));
    rootLength = parseFloat((40.3 - r * 15.0).toFixed(1));
    leafCount = Math.max(5, Math.round(39 - r * 30));
    trussCount = Math.round(13 - r * 5);
    fruitCount = Math.max(0, Math.round(55 - r * 50));
    freshBiomass = Math.max(50.0, parseFloat((400.0 - r * 350.0).toFixed(1)));
    fruitWeight = parseFloat((750.0 + r * 150.0).toFixed(1)); // final total harvest
    waterUptake = Math.max(0, Math.round(400 - r * 400));
    growthRate = 0.0;
    berRisk = parseFloat((0.12 + r * 0.08).toFixed(2));
    plantEffect = "Lower leaves yellowing and dropping. Final trusses ripening. Prepare for crop termination and system sterilization.";
  }

  return {
    t: parseFloat(t.toFixed(2)),
    phaseName,
    stage,
    health,
    phenoStage,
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
    trussCount,
    fruitCount,
    freshBiomass,
    fruitWeight,
    waterUptake,
    growthRate,
    berRisk,
    plantEffect,
  };
}

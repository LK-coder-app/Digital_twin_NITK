/**
 * Spinach Bolting Stress Scenario (analogous to Lettuce Tipburn)
 *
 * For spinach, the equivalent of tipburn is BOLTING STRESS — triggered by:
 *  - Long photoperiod (>14h light) — spinach is a long-day obligate bolter.
 *  - Air temperature >22°C sustained.
 *  - High humidity >80% which suppresses transpiration and stresses Ca uptake.
 *
 * This scenario uses an intentionally high 16h photoperiod + 24°C air temp
 * to demonstrate how spinach bolts even when nutrient solution is perfect.
 */

export interface SpinachBoltingState {
  t: number; phaseName: string;
  stage: "Germination" | "Seedling" | "Vegetative" | "Bolting" | "Decaying";
  health: number; boltingSeverity: number;
  ec: number; tds: number; pH: number; doVal: number; waterTemp: number;
  airTemp: number; humidity: number; ledIntensity: number; lux: number;
  photoperiod: number;
  n: number; p: number; k: number; ca: number; mg: number; s: number; fe: number;
  height: number; rootLength: number; leafCount: number; freshBiomass: number;
  waterUptake: number; growthRate: number; plantEffect: string;
}

export function getSpinachBoltingState(age: number): SpinachBoltingState {
  const t = Math.max(0, age);
  let phaseName = "Normal Germination"; let stage: SpinachBoltingState["stage"] = "Germination";
  let health = 100; let boltingSeverity = 0.0;
  let ec = 0.10; let tds = 64; let pH = 6.20; let doVal = 8.5;
  let waterTemp = 18.5; let airTemp = 20.0; let humidity = 80;
  let ledIntensity = 80; let lux = 5000; let photoperiod = 12; // starts correct
  let n = 15; let p = 8; let k = 20; let ca = 12; let mg = 6; let s = 8; let fe = 0.5;
  let height = 0.3; let rootLength = 0.4; let leafCount = 0; let freshBiomass = 0.03;
  let waterUptake = 8; let growthRate = 1.8;
  let plantEffect = "Normal germination at correct 12h photoperiod.";

  if (t <= 5) {
    const r = t / 5; phaseName = "Normal Germination (12h Photoperiod)"; stage = "Germination";
    photoperiod = 12; // correct
    ec = parseFloat((0.10 + r * 0.10).toFixed(2)); tds = Math.round(ec * 640);
    doVal = 8.5; waterTemp = 18.5; airTemp = 20.0; humidity = 80;
    ledIntensity = Math.round(70 + r * 30); lux = Math.round(4500 + r * 1500);
    n = Math.round(10 + r * 10); p = Math.round(6 + r * 4); k = Math.round(15 + r * 12); ca = Math.round(10 + r * 6); mg = 6; s = 8; fe = 0.5;
    height = parseFloat((0.2 + r * 0.5).toFixed(1)); rootLength = parseFloat((0.2 + r * 0.5).toFixed(1));
    leafCount = 0; freshBiomass = parseFloat((0.02 + r * 0.06).toFixed(2)); waterUptake = Math.round(5 + r * 5);
    health = 100; boltingSeverity = 0.0;
    plantEffect = "Germinating under correct 12h photoperiod. Cotyledons flat, healthy pale green.";

  } else if (t <= 10) {
    const r = (t - 5) / 5; phaseName = "Healthy Seedling"; stage = "Seedling";
    photoperiod = 12; // still correct
    ec = parseFloat((0.60 + r * 0.30).toFixed(2)); tds = Math.round(ec * 640);
    doVal = 8.2; waterTemp = 19.0; airTemp = 20.5; humidity = 78;
    ledIntensity = Math.round(110 + r * 50); lux = Math.round(7000 + r * 3000);
    n = Math.round(55 + r * 35); p = Math.round(18 + r * 7); k = Math.round(60 + r * 40); ca = Math.round(35 + r * 20); mg = Math.round(14 + r * 5); s = Math.round(18 + r * 7); fe = 0.8;
    height = parseFloat((0.7 + r * 1.5).toFixed(1)); rootLength = parseFloat((0.7 + r * 2.0).toFixed(1));
    leafCount = Math.round(r * 2); freshBiomass = parseFloat((0.08 + r * 0.80).toFixed(2)); waterUptake = Math.round(10 + r * 15);
    health = 100; boltingSeverity = 0.0;
    plantEffect = "First true leaves opening. Perfect conditions maintained.";

  } else if (t <= 17) {
    const r = (t - 10) / 7; phaseName = "Photoperiod Extended – Bolting Initiation"; stage = "Vegetative";
    photoperiod = Math.round(12 + r * 4); // ramps from 12h to 16h
    // Temperature also rising to simulate summer conditions
    airTemp = parseFloat((20.5 + r * 3.5).toFixed(1)); waterTemp = parseFloat((19.0 + r * 2.0).toFixed(1));
    humidity = Math.round(78 + r * 7); // rising humidity suppresses transpiration
    ec = parseFloat((1.40 + r * 0.20).toFixed(2)); tds = Math.round(ec * 640);
    doVal = parseFloat((8.2 - r * 0.5).toFixed(1));
    ledIntensity = Math.round(160 + r * 40); lux = Math.round(10000 + r * 3000);
    n = Math.round(120 + r * 30); p = Math.round(28 + r * 5); k = Math.round(140 + r * 40); ca = Math.round(75 + r * 20); mg = Math.round(24 + r * 5); s = Math.round(32 + r * 8); fe = 1.2;
    height = parseFloat((2.2 + r * 5.0).toFixed(1)); rootLength = parseFloat((2.7 + r * 6.0).toFixed(1));
    leafCount = Math.round(2 + r * 4); freshBiomass = parseFloat((0.88 + r * 12.0).toFixed(1)); waterUptake = Math.round(25 + r * 60);
    health = Math.round(100 - r * 3); boltingSeverity = parseFloat((r * 0.15).toFixed(2));
    growthRate = 2.8;
    plantEffect = `Photoperiod extended to ${Math.round(12 + r * 4)}h. Temperature ${parseFloat((20.5 + r * 3.5).toFixed(1))}°C. Plant registering long-day signal — bolting hormones (GAs) rising.`;

  } else if (t <= 25) {
    const r = (t - 17) / 8; phaseName = "Visible Bolting – Stem Elongation"; stage = "Bolting";
    photoperiod = 16; // full long day
    airTemp = parseFloat((24.0 + r * 1.0).toFixed(1)); waterTemp = parseFloat((21.0 + r * 1.0).toFixed(1));
    humidity = Math.round(85 + r * 3);
    ec = parseFloat((1.80 + r * 0.10).toFixed(2)); tds = Math.round(ec * 640);
    doVal = parseFloat((7.7 - r * 0.5).toFixed(1));
    ledIntensity = 200; lux = 13000;
    // Ca uptake drops as transpiration suppressed by high humidity
    ca = Math.round(95 - r * 25); n = Math.round(150 - r * 20); p = Math.round(33 - r * 5); k = Math.round(180 - r * 20); mg = Math.round(29 - r * 4); s = Math.round(40 - r * 5); fe = 1.0;
    height = parseFloat((7.2 + r * 15.0).toFixed(1)); // Rapid bolting stem extension
    rootLength = parseFloat((8.7 + r * 3.0).toFixed(1));
    leafCount = Math.round(6 + r * 4); freshBiomass = parseFloat((12.88 + r * 30.0).toFixed(1)); waterUptake = Math.round(85 - r * 20);
    health = Math.round(97 - r * 15); boltingSeverity = parseFloat((0.15 + r * 0.50).toFixed(2));
    growthRate = 1.5;
    plantEffect = `BOLTING: Central stem elongating at ${parseFloat((7.2 + r * 15.0).toFixed(1))} cm. Leaves becoming progressively arrow-shaped (hastate). Bitter taste compounds accumulating.`;

  } else if (t <= 35) {
    const r = (t - 25) / 10; phaseName = "Flowering – Market Value Loss"; stage = "Bolting";
    photoperiod = 16; airTemp = 25.0; waterTemp = 22.0; humidity = 88;
    ec = 1.90; tds = Math.round(1.90 * 640); doVal = parseFloat((7.2 - r * 0.5).toFixed(1));
    ledIntensity = 200; lux = 13000;
    ca = Math.round(70 - r * 20); n = Math.round(130 - r * 30); p = Math.round(28 - r * 8); k = Math.round(160 - r * 40); mg = Math.round(25 - r * 8); s = Math.round(35 - r * 10); fe = 0.8;
    height = parseFloat((22.2 + r * 20.0).toFixed(1)); rootLength = parseFloat((11.7 + r * 1.0).toFixed(1));
    leafCount = Math.round(10 + r * 2); freshBiomass = parseFloat((42.88 + r * 20.0).toFixed(1)); waterUptake = Math.round(65 - r * 30);
    health = Math.round(82 - r * 20); boltingSeverity = parseFloat((0.65 + r * 0.30).toFixed(2));
    growthRate = 0.5;
    plantEffect = `MARKET VALUE LOST: Flower buds forming on elongated stem. Leaves now bitter, hastate and too small to harvest commercially. Spinach crop at ${Math.round((1 - boltingSeverity) * 100)}% sellable quality.`;

  } else {
    const r = Math.min(1.0, (t - 35) / 20); phaseName = "Seed Development & Crop End"; stage = "Decaying";
    photoperiod = 16; airTemp = 25.5; waterTemp = 22.5; humidity = 88;
    ec = parseFloat((1.90 - r * 0.50).toFixed(2)); tds = Math.round(ec * 640); doVal = Math.max(4.5, parseFloat((6.7 - r * 2.2).toFixed(1)));
    ledIntensity = 200; lux = 13000;
    n = Math.max(15, Math.round(100 - r * 80)); p = Math.max(5, Math.round(20 - r * 15)); k = Math.max(20, Math.round(120 - r * 95)); ca = Math.max(10, Math.round(50 - r * 40)); mg = Math.max(3, Math.round(17 - r * 14)); s = Math.max(5, Math.round(25 - r * 20)); fe = 0.4;
    height = parseFloat((42.2 + r * 10.0).toFixed(1));
    rootLength = Math.max(2.0, parseFloat((12.7 - r * 10.0).toFixed(1)));
    leafCount = Math.max(2, Math.round(12 - r * 10)); freshBiomass = Math.max(5.0, parseFloat((62.88 - r * 55.0).toFixed(1))); waterUptake = Math.max(0, Math.round(35 - r * 35));
    health = Math.max(0, Math.round(62 - r * 62)); boltingSeverity = 1.0; growthRate = 0.0;
    plantEffect = "Seed pods forming. Plant energy fully redirected to reproduction. Zero commercial harvest value. System requires crop removal and reset.";
  }

  return {
    t: parseFloat(t.toFixed(2)), phaseName, stage, health, boltingSeverity,
    ec, tds, pH, doVal, waterTemp, airTemp, humidity, ledIntensity, lux, photoperiod,
    n, p, k, ca, mg, s, fe,
    height, rootLength, leafCount, freshBiomass, waterUptake, growthRate, plantEffect,
  };
}

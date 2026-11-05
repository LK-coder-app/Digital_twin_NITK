/**
 * Tomato Tipburn / Ca-Deficiency Stress Scenario (Solanum lycopersicum)
 *
 * Equivalent to lettuce tipburn but in tomatoes causes:
 *  - Blossom-End Rot (BER): Ca deficit in rapidly-expanding fruit cells.
 *  - Marginal leaf scorch (leaf tipburn) on rapidly growing young leaves.
 *  - Triggered by high humidity (>80%) suppressing transpirational Ca flow.
 *  - Or by high K:Ca ratio (>3:1) — K antagonizes Ca uptake.
 *
 * Scenario: Good Ca in reservoir but excessive K and high humidity during
 * flowering prevents adequate Ca transport to expanding tissues.
 */

export interface TomatoTipburnState {
  t: number; phaseName: string;
  stage: "Seedling" | "Vegetative" | "Flowering" | "Fruiting" | "Decaying";
  health: number; tipburnSeverity: number; berSeverity: number;
  ec: number; tds: number; pH: number; doVal: number; waterTemp: number;
  airTemp: number; humidity: number; ledIntensity: number; lux: number;
  n: number; p: number; k: number; ca: number; mg: number; s: number; fe: number;
  height: number; rootLength: number; leafCount: number; trussCount: number;
  freshBiomass: number; fruitWeight: number; waterUptake: number; growthRate: number;
  plantEffect: string;
}

export function getTomatoTipburnState(age: number): TomatoTipburnState {
  const t = Math.max(0, age);
  let phaseName = "Healthy Seedling"; let stage: TomatoTipburnState["stage"] = "Seedling";
  let health = 100; let tipburnSeverity = 0.0; let berSeverity = 0.0;
  let ec = 0.90; let tds = Math.round(0.90 * 640); let pH = 5.70; let doVal = 8.5;
  let waterTemp = 20.0; let airTemp = 23.0; let humidity = 65; let ledIntensity = 200; let lux = 12000;
  let n = 120; let p = 45; let k = 200; let ca = 150; let mg = 45; let s = 65; let fe = 2.0;
  let height = 1.0; let rootLength = 0.5; let leafCount = 0; let trussCount = 0;
  let freshBiomass = 0.05; let fruitWeight = 0.0; let waterUptake = 10; let growthRate = 2.5;
  let plantEffect = "Healthy tomato establishment.";

  if (t <= 20) {
    const r = t / 20; phaseName = "Normal Seedling & Vegetative"; stage = t <= 10 ? "Seedling" : "Vegetative";
    ec = parseFloat((0.90 + r * 0.80).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((5.55 + r * 0.35).toFixed(2)); doVal = parseFloat((8.5 - r * 0.3).toFixed(1));
    waterTemp = 20.0; airTemp = parseFloat((23.0 + r * 1.0).toFixed(1)); humidity = Math.round(65 - r * 3);
    ledIntensity = Math.round(200 + r * 100); lux = Math.round(12000 + r * 8000);
    n = Math.round(120 + r * 80); p = Math.round(45 + r * 20); k = Math.round(200 + r * 80); ca = Math.round(150 + r * 40); mg = Math.round(45 + r * 15); s = Math.round(65 + r * 20); fe = parseFloat((2.0 + r * 0.8).toFixed(1));
    height = parseFloat((1.0 + r * 79.0).toFixed(1)); rootLength = parseFloat((0.5 + r * 24.5).toFixed(1));
    leafCount = Math.round(r * 22); trussCount = 0;
    freshBiomass = parseFloat((0.05 + r * 144.95).toFixed(1)); fruitWeight = 0.0;
    waterUptake = Math.round(10 + r * 250); health = 100; tipburnSeverity = 0.0; berSeverity = 0.0; growthRate = 3.0;
    plantEffect = "Perfect conditions. Tomato in vigorous vegetative growth approaching first flower truss initiation.";

  } else if (t <= 30) {
    const r = (t - 20) / 10; phaseName = "High-K Imbalance Begins"; stage = "Flowering";
    // K is over-dosed, exceeding optimal K:Ca ratio (>3:1)
    k = Math.round(280 + r * 80); ca = Math.round(190 + r * 5); // Ca good in reservoir but K antagonizes
    const kCaRatio = k / Math.max(1, ca);
    ec = parseFloat((1.80 + r * 0.40).toFixed(2)); tds = Math.round(ec * 640);
    pH = 6.00; doVal = 7.9; waterTemp = 21.0; airTemp = 24.5;
    humidity = Math.round(65 + r * 20); // Humidity rising — suppresses transpiration
    ledIntensity = 350; lux = 23000;
    n = Math.round(210 - r * 10); p = 65; mg = 60; s = 90; fe = 2.8;
    height = parseFloat((80.0 + r * 25.0).toFixed(1)); rootLength = parseFloat((25.0 + r * 5.0).toFixed(1));
    leafCount = Math.round(22 + r * 6); trussCount = Math.round(r * 2);
    freshBiomass = parseFloat((145.0 + r * 60.0).toFixed(1)); fruitWeight = 0.0;
    waterUptake = Math.round(260 + r * 50); health = Math.round(100 - r * 5);
    tipburnSeverity = parseFloat((r * 0.15).toFixed(2));
    berSeverity = parseFloat((r * 0.05).toFixed(2));
    growthRate = 2.5;
    plantEffect = `High K:Ca ratio (${kCaRatio.toFixed(1)}:1) beginning to antagonize Ca uptake. First flower trusses appear. Inner leaves showing slight marginal yellowing.`;

  } else if (t <= 50) {
    const r = (t - 30) / 20; phaseName = "Leaf Tipburn & Early BER"; stage = "Flowering";
    k = Math.round(360 - r * 20); ca = Math.round(195 - r * 10); // Ca dropping
    const kCaRatio = k / Math.max(1, ca);
    ec = parseFloat((2.20 + r * 0.30).toFixed(2)); tds = Math.round(ec * 640);
    pH = 6.05; doVal = parseFloat((7.9 - r * 0.4).toFixed(1)); waterTemp = 21.5; airTemp = 25.0;
    humidity = Math.round(85 + r * 5); // Very high humidity — Ca transport severely impaired
    ledIntensity = 400; lux = 26000; // High PPFD driving rapid growth faster than Ca transport
    n = 200; p = 68; mg = 62; s = 92; fe = 2.8;
    height = parseFloat((105.0 + r * 30.0).toFixed(1)); rootLength = parseFloat((30.0 + r * 5.0).toFixed(1));
    leafCount = Math.round(28 + r * 6); trussCount = Math.round(2 + r * 4);
    freshBiomass = parseFloat((205.0 + r * 80.0).toFixed(1)); fruitWeight = parseFloat((r * 30.0).toFixed(1)); // BER-affected fruit
    waterUptake = Math.round(310 + r * 40); health = Math.round(95 - r * 15);
    tipburnSeverity = parseFloat((0.15 + r * 0.50).toFixed(2));
    berSeverity = parseFloat((0.05 + r * 0.40).toFixed(2));
    growthRate = 1.8;
    plantEffect = `K:Ca ratio ${kCaRatio.toFixed(1)}:1. Humidity ${Math.round(85 + r * 5)}% suppressing transpiration → Ca starvation in growing tips. Brown necrotic margins on young leaves. ${Math.round(berSeverity * 100)}% BER on developing fruit.`;

  } else if (t <= 70) {
    const r = (t - 50) / 20; phaseName = "Severe BER & Leaf Necrosis"; stage = "Fruiting";
    k = 340; ca = Math.round(185 - r * 30); ec = 2.60; tds = Math.round(2.60 * 640);
    pH = 6.10; doVal = parseFloat((7.5 - r * 0.5).toFixed(1)); waterTemp = 22.0; airTemp = 25.5; humidity = 90;
    ledIntensity = 400; lux = 26000;
    n = Math.round(200 - r * 20); p = 65; mg = Math.round(62 - r * 5); s = 90; fe = 2.5;
    height = parseFloat((135.0 + r * 15.0).toFixed(1)); rootLength = parseFloat((35.0 - r * 5.0).toFixed(1));
    leafCount = Math.round(34 - r * 5); trussCount = Math.round(6 + r * 3);
    freshBiomass = parseFloat((285.0 + r * 50.0).toFixed(1));
    fruitWeight = parseFloat((30.0 + r * 60.0).toFixed(1)); // mostly BER-affected
    waterUptake = Math.round(350 - r * 50); health = Math.round(80 - r * 20);
    tipburnSeverity = parseFloat((0.65 + r * 0.25).toFixed(2));
    berSeverity = parseFloat((0.45 + r * 0.40).toFixed(2));
    growthRate = 0.5;
    plantEffect = `SEVERE DISORDER: ${Math.round(berSeverity * 100)}% of fruit showing BER (dark leathery bottom rot). Ca at ${ca} ppm — below critical threshold for fast-expanding fruit. ${Math.round(tipburnSeverity * 100)}% leaf tipburn on young growth.`;

  } else {
    const r = Math.min(1.0, (t - 70) / 30); phaseName = "Crop Downgrade – Minimal Harvest"; stage = "Decaying";
    ec = 2.60; tds = Math.round(2.60 * 640); pH = 6.20; doVal = parseFloat((7.0 - r * 3.0).toFixed(1));
    waterTemp = 22.5; airTemp = 26.0; humidity = 90; ledIntensity = 400; lux = 26000;
    k = 340; ca = Math.max(50, Math.round(155 - r * 100)); n = Math.max(30, Math.round(180 - r * 140)); p = Math.max(10, Math.round(65 - r * 50)); mg = Math.max(8, Math.round(57 - r * 45)); s = Math.max(12, Math.round(90 - r * 70)); fe = 1.0;
    height = parseFloat((150.0 - r * 40.0).toFixed(1)); rootLength = Math.max(5.0, parseFloat((30.0 - r * 25.0).toFixed(1)));
    leafCount = Math.max(4, Math.round(29 - r * 22)); trussCount = Math.max(0, Math.round(9 - r * 9));
    freshBiomass = Math.max(30.0, parseFloat((335.0 - r * 300.0).toFixed(1)));
    fruitWeight = parseFloat((90.0 + r * 30.0).toFixed(1)); // some usable fruit, mostly BER waste
    waterUptake = Math.max(0, Math.round(300 - r * 300)); health = Math.max(0, Math.round(60 - r * 60));
    tipburnSeverity = 1.0; berSeverity = Math.min(1.0, parseFloat((0.85 + r * 0.15).toFixed(2)));
    growthRate = 0.0;
    plantEffect = `MARKET VALUE SEVERELY DOWNGRADED: ~${Math.round(berSeverity * 100)}% crop loss from BER. Only outer mature fruit harvestable. Ca-K imbalance permanently damaged yield.`;
  }

  return {
    t: parseFloat(t.toFixed(2)), phaseName, stage, health, tipburnSeverity, berSeverity,
    ec, tds, pH, doVal, waterTemp, airTemp, humidity, ledIntensity, lux,
    n, p, k, ca, mg, s, fe,
    height, rootLength, leafCount, trussCount, freshBiomass, fruitWeight, waterUptake, growthRate, plantEffect,
  };
}

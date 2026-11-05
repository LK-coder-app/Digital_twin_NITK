/**
 * Tomato Algae Bloom Scenario (Solanum lycopersicum in NFT)
 *
 * Tomato is LESS susceptible to algae than leafy greens due to:
 *  - Higher flow rates (1.5–2 L/min) physically disrupt algal mats.
 *  - But its very high EC and nutrient profile makes algae deadly when it strikes.
 *  - Major threat: Algae block Ca uptake → Blossom-End Rot accelerates.
 *  - Fruiting stage plants are devastated due to Ca-K imbalance from algal N/P draw.
 * Timeline: 70-day simulation (covers vegetative → flowering period).
 */

export interface TomatoAlgaeState {
  t: number;
  phaseName: string;
  stage: "Seedling" | "Vegetative" | "Flowering" | "Fruiting" | "Decaying";
  health: number;
  algaeDensity: number;
  berRisk: number;

  waterVol: number;
  ec: number;
  tds: number;
  pH: number;
  doVal: number;
  waterTemp: number;
  airTemp: number;
  humidity: number;
  ledIntensity: number;
  lux: number;
  turbidity: number;

  n: number; p: number; k: number; ca: number; mg: number; s: number; fe: number;

  height: number;
  rootLength: number;
  leafCount: number;
  trussCount: number;
  fruitCount: number;
  freshBiomass: number;
  fruitWeight: number;
  waterUptake: number;
  growthRate: number;
  growthPotential: number;
  rootColor: string;
  plantEffect: string;
}

export function getTomatoAlgaeState(age: number): TomatoAlgaeState {
  const t = Math.max(0, age);

  let phaseName = "Clean System"; let stage: TomatoAlgaeState["stage"] = "Seedling";
  let health = 100; let algaeDensity = 0.0; let berRisk = 0.0;
  let waterVol = 50.0;
  let ec = 0.90; let tds = Math.round(0.90 * 640); let pH = 5.70; let doVal = 8.5;
  let waterTemp = 20.0; let airTemp = 23.0; let humidity = 75; let ledIntensity = 200; let lux = 12000;
  let turbidity = 1.8;
  let n = 120; let p = 45; let k = 180; let ca = 140; let mg = 45; let s = 65; let fe = 2.0;
  let height = 1.0; let rootLength = 0.5; let leafCount = 0; let trussCount = 0; let fruitCount = 0;
  let freshBiomass = 0.05; let fruitWeight = 0.0; let waterUptake = 10; let growthRate = 2.5;
  let growthPotential = 1.0;
  let rootColor = "#f8fafc";
  let plantEffect = "Healthy seedling system. Clean reservoir. NFT channels clear.";

  if (t <= 7) {
    const r = t / 7;
    phaseName = "Clean Seedling System"; stage = "Seedling";
    ec = parseFloat((0.80 + r * 0.30).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((5.55 + r * 0.10).toFixed(2)); doVal = 8.5; turbidity = 1.8;
    n = Math.round(100 + r * 30); p = Math.round(40 + r * 8); k = Math.round(150 + r * 30); ca = Math.round(120 + r * 20); mg = Math.round(40 + r * 5); s = 65; fe = 2.0;
    height = parseFloat((0.5 + r * 5.0).toFixed(1)); rootLength = parseFloat((0.3 + r * 2.5).toFixed(1));
    leafCount = Math.round(r * 3); trussCount = 0; fruitCount = 0;
    freshBiomass = parseFloat((0.05 + r * 4.95).toFixed(1)); fruitWeight = 0.0;
    waterUptake = Math.round(10 + r * 20); health = 100; algaeDensity = 0.0; berRisk = 0.0;
    growthPotential = 1.0; rootColor = "#f8fafc";
    plantEffect = "Clean, healthy tomato seedlings. First true leaves unfurling. No contamination.";

  } else if (t <= 20) {
    const r = (t - 7) / 13;
    phaseName = "Algae Spore Settlement"; stage = "Vegetative";
    algaeDensity = parseFloat((r * 0.15).toFixed(2));
    waterVol = parseFloat((50.0 - r * 2.5).toFixed(1));
    ec = parseFloat((1.30 + r * 0.40).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((5.75 + r * 0.15).toFixed(2)); doVal = parseFloat((8.5 - r * 0.4).toFixed(1));
    waterTemp = parseFloat((20.0 + r * 1.0).toFixed(1)); airTemp = parseFloat((23.0 + r * 0.5).toFixed(1));
    humidity = Math.round(73 - r * 3); ledIntensity = Math.round(210 + r * 50); lux = Math.round(13000 + r * 4000);
    turbidity = parseFloat((1.8 + r * 4.0).toFixed(1));
    n = Math.round(140 + r * 20); p = Math.round(50 + r * 8); k = Math.round(190 + r * 30); ca = Math.round(145 + r * 15); mg = Math.round(45 + r * 5); s = Math.round(65 + r * 8); fe = 2.5;
    height = parseFloat((5.5 + r * 25.0).toFixed(1)); rootLength = parseFloat((2.8 + r * 8.0).toFixed(1));
    leafCount = Math.round(3 + r * 8); trussCount = 0; fruitCount = 0;
    freshBiomass = parseFloat((5.0 + r * 45.0).toFixed(1)); fruitWeight = 0.0;
    waterUptake = Math.round(30 + r * 80); health = 100; berRisk = 0.0;
    growthPotential = 0.97; rootColor = "#f8fafc";
    plantEffect = "Faint biofilm patches on reservoir walls. Tomato growing well but algae slowly establishing.";

  } else if (t <= 35) {
    const r = (t - 20) / 15;
    phaseName = "Algae Boom – Ca Lockout Risk"; stage = "Vegetative";
    algaeDensity = parseFloat((0.15 + r * 0.45).toFixed(2));
    waterVol = parseFloat((47.5 - r * 7.0).toFixed(1));
    ec = parseFloat((1.80 + r * 0.35).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((5.90 + r * 0.40).toFixed(2)); doVal = parseFloat((8.1 - r * 0.9).toFixed(1));
    waterTemp = parseFloat((21.0 + r * 2.0).toFixed(1)); airTemp = parseFloat((23.5 + r * 1.5).toFixed(1));
    humidity = Math.round(70 - r * 6); ledIntensity = Math.round(260 + r * 60); lux = Math.round(17000 + r * 5000);
    turbidity = parseFloat((5.8 + r * 22.0).toFixed(1));
    // Algae stealing Ca & Fe
    ca = Math.round(160 - r * 30); fe = parseFloat((2.5 - r * 1.0).toFixed(1));
    berRisk = parseFloat((r * 0.25).toFixed(2));
    n = Math.round(170 - r * 20); p = Math.round(58 - r * 8); k = Math.round(235 - r * 30); mg = Math.round(52 - r * 5); s = Math.round(78 - r * 8);
    height = parseFloat((30.5 + r * 35.0).toFixed(1)); rootLength = parseFloat((10.8 + r * 8.0).toFixed(1));
    leafCount = Math.round(11 + r * 8); trussCount = 0; fruitCount = 0;
    freshBiomass = parseFloat((50.0 + r * 80.0).toFixed(1)); fruitWeight = 0.0;
    waterUptake = Math.round(110 + r * 100); health = Math.round(100 - r * 12);
    growthPotential = 0.80; rootColor = "#eab308";
    plantEffect = `Algae competing heavily for Calcium (${ca} ppm). BER Risk rising to ${Math.round(berRisk * 100)}%. Roots starting to yellow with biofilm coating.`;

  } else if (t <= 55) {
    const r = (t - 35) / 20;
    phaseName = "Flowering Disruption – BER Onset"; stage = "Flowering";
    algaeDensity = parseFloat((0.60 + r * 0.30).toFixed(2));
    waterVol = parseFloat((40.5 - r * 10.0).toFixed(1));
    ec = parseFloat((2.15 + r * 0.25).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((6.30 + r * 0.35).toFixed(2)); doVal = parseFloat((7.2 - r * 1.2).toFixed(1));
    waterTemp = parseFloat((23.0 + r * 1.5).toFixed(1)); airTemp = parseFloat((25.0 + r * 0.5).toFixed(1));
    humidity = Math.round(64 - r * 4); ledIntensity = 340; lux = 22000;
    turbidity = parseFloat((27.8 + r * 40.0).toFixed(1));
    ca = Math.round(130 - r * 40); fe = parseFloat((1.5 - r * 0.8).toFixed(1));
    berRisk = parseFloat((0.25 + r * 0.45).toFixed(2));
    n = Math.round(150 - r * 30); p = Math.round(50 - r * 10); k = Math.round(205 - r * 40); mg = Math.round(47 - r * 8); s = Math.round(70 - r * 12);
    height = parseFloat((65.5 + r * 35.0).toFixed(1)); rootLength = parseFloat((18.8 + r * 4.0).toFixed(1));
    leafCount = Math.round(19 + r * 5); trussCount = Math.round(r * 3); fruitCount = Math.round(r * 8);
    freshBiomass = parseFloat((130.0 + r * 50.0).toFixed(1));
    fruitWeight = parseFloat((r * 20.0).toFixed(1)); // Stunted, BER-affected fruit
    waterUptake = Math.round(210 - r * 50); health = Math.round(88 - r * 20);
    growthPotential = 0.55; rootColor = "#ca8a04";
    plantEffect = `BLOSSOM-END ROT developing on ${Math.round(r * 8)} fruits. Ca deficiency (${ca} ppm) from algal competition preventing Ca transport to fruit. BER risk at ${Math.round(berRisk * 100)}%.`;

  } else {
    const r = Math.min(1.0, (t - 55) / 20);
    phaseName = "Algae Crash & Crop Failure"; stage = "Decaying";
    algaeDensity = Math.max(0.05, parseFloat((0.90 - r * 0.85).toFixed(2)));
    waterVol = Math.max(2.0, parseFloat((30.5 - r * 28.0).toFixed(1)));
    ec = parseFloat((2.40 + r * 0.60).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((6.65 + r * 0.85).toFixed(2)); doVal = Math.max(0.2, parseFloat((6.0 - r * 5.8).toFixed(1)));
    waterTemp = 25.0; airTemp = 25.0; humidity = 50; ledIntensity = 340; lux = 22000;
    turbidity = Math.min(180, parseFloat((67.8 + r * 110.0).toFixed(1)));
    ca = Math.max(10, Math.round(90 - r * 80)); fe = Math.max(0.05, parseFloat((0.7 - r * 0.65).toFixed(2)));
    berRisk = Math.min(1.0, parseFloat((0.70 + r * 0.30).toFixed(2)));
    n = Math.max(15, Math.round(120 - r * 100)); p = Math.max(5, Math.round(40 - r * 35)); k = Math.max(20, Math.round(165 - r * 140)); mg = Math.max(5, Math.round(39 - r * 34)); s = Math.max(8, Math.round(58 - r * 50));
    height = parseFloat((100.5 - r * 30.0).toFixed(1)); rootLength = Math.max(5.0, parseFloat((22.8 - r * 18.0).toFixed(1)));
    leafCount = Math.max(3, Math.round(24 - r * 18)); trussCount = Math.max(0, Math.round(3 - r * 3)); fruitCount = Math.max(0, Math.round(8 - r * 8));
    freshBiomass = Math.max(20.0, parseFloat((180.0 - r * 150.0).toFixed(1)));
    fruitWeight = Math.max(0.0, parseFloat((20.0 - r * 20.0).toFixed(1))); // Total crop loss
    waterUptake = Math.max(0, Math.round(160 - r * 160)); health = Math.max(0, Math.round(68 - r * 68));
    growthPotential = 0.0; rootColor = "#451a03";
    plantEffect = `TOTAL CROP LOSS: ${Math.round(berRisk * 100)}% BER on all developing fruit. Root system black and necrotic from anaerobic algal collapse. Zero marketable tomatoes.`;
  }

  return {
    t: parseFloat(t.toFixed(2)), phaseName, stage, health, algaeDensity, berRisk,
    waterVol, ec, tds, pH, doVal, waterTemp, airTemp, humidity, ledIntensity, lux, turbidity,
    n, p, k, ca, mg, s, fe,
    height, rootLength, leafCount, trussCount, fruitCount, freshBiomass, fruitWeight,
    waterUptake, growthRate, growthPotential, rootColor, plantEffect,
  };
}

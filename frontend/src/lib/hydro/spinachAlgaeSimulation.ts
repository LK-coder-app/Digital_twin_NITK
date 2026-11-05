/**
 * Spinach Algae Bloom Scenario (Spinacia oleracea in NFT)
 *
 * Spinach is MORE sensitive to algae bloom than lettuce because:
 *  - It requires higher iron (2.0 ppm) which algae sequester aggressively.
 *  - Dense root mat traps algal sludge, blocking oxygen transfer faster.
 *  - Higher EC (1.8–2.2) provides richer algal nutrition (more N & P substrate).
 * Timeline: 45-day simulation with algae colonization from Day 5.
 */

export interface SpinachAlgaeState {
  t: number;
  phaseName: string;
  stage: "Germination" | "Seedling" | "Vegetative" | "Mature" | "Decaying";
  health: number;
  algaeDensity: number;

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
  freshBiomass: number;
  waterUptake: number;
  growthRate: number;
  growthPotential: number;
  rootColor: string;
  plantEffect: string;
}

export function getSpinachAlgaeState(age: number): SpinachAlgaeState {
  const t = Math.max(0, age);

  let phaseName = "Clean System";
  let stage: SpinachAlgaeState["stage"] = "Germination";
  let health = 100;
  let algaeDensity = 0.0;
  let waterVol = 50.0;
  let ec = 0.10; let tds = 64; let pH = 6.20; let doVal = 8.5;
  let waterTemp = 18.5; let airTemp = 20.0; let humidity = 80;
  let ledIntensity = 80; let lux = 5000; let turbidity = 1.5;
  let n = 15; let p = 8; let k = 20; let ca = 12; let mg = 6; let s = 8; let fe = 0.5;
  let height = 0.3; let rootLength = 0.4; let leafCount = 0;
  let freshBiomass = 0.03; let waterUptake = 8; let growthRate = 1.8;
  let growthPotential = 1.0;
  let rootColor = "#f8fafc";
  let plantEffect = "Clean reservoir. Spinach germinating under cool, low-EC conditions.";

  if (t <= 4) {
    const r = t / 4;
    phaseName = "Clean System"; stage = "Germination";
    algaeDensity = 0.0; waterVol = parseFloat((50.0 - r * 0.5).toFixed(1));
    ec = parseFloat((0.10 + r * 0.15).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((6.20 - r * 0.05).toFixed(2)); doVal = 8.5;
    turbidity = 1.5;
    n = Math.round(10 + r * 15); p = Math.round(6 + r * 5); k = Math.round(15 + r * 15); ca = Math.round(10 + r * 8); mg = 6; s = 8; fe = 0.5;
    height = parseFloat((0.2 + r * 0.6).toFixed(1)); rootLength = parseFloat((0.2 + r * 0.6).toFixed(1));
    leafCount = 0; freshBiomass = parseFloat((0.02 + r * 0.08).toFixed(2)); waterUptake = Math.round(5 + r * 5);
    health = 100; growthPotential = 1.0; rootColor = "#f8fafc";
    plantEffect = "Clean system. Spinach germinating under cool conditions with minimal nutrients.";

  } else if (t <= 10) {
    const r = (t - 4) / 6;
    phaseName = "Initial Algae Colonization"; stage = "Seedling";
    algaeDensity = parseFloat((r * 0.20).toFixed(2));
    waterVol = parseFloat((49.5 - r * 2.0).toFixed(1));
    ec = parseFloat((0.60 + r * 0.40).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((6.20 + r * 0.15).toFixed(2)); doVal = 8.2;
    waterTemp = 19.0; airTemp = 20.5; humidity = 75;
    ledIntensity = Math.round(110 + r * 50); lux = Math.round(7000 + r * 3000);
    turbidity = parseFloat((1.5 + r * 3.5).toFixed(1));
    n = Math.round(55 + r * 40); p = Math.round(18 + r * 5); k = Math.round(60 + r * 40); ca = Math.round(35 + r * 20); mg = Math.round(14 + r * 5); s = Math.round(18 + r * 7); fe = 0.8;
    height = parseFloat((0.8 + r * 2.2).toFixed(1)); rootLength = parseFloat((0.8 + r * 3.0).toFixed(1));
    leafCount = Math.round(r * 3); freshBiomass = parseFloat((0.10 + r * 1.90).toFixed(2)); waterUptake = Math.round(13 + r * 20);
    health = 100; growthPotential = 0.97; rootColor = "#f8fafc";
    plantEffect = "Faint green biofilm forming on reservoir walls where light penetrates. Spinach seedlings healthy but algae spores colonizing.";

  } else if (t <= 20) {
    const r = (t - 10) / 10;
    phaseName = "Early Bloom – Iron Competition"; stage = "Vegetative";
    algaeDensity = parseFloat((0.20 + r * 0.40).toFixed(2));
    waterVol = parseFloat((47.5 - r * 6.0).toFixed(1));
    ec = parseFloat((1.20 + r * 0.30).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((6.35 + r * 0.25).toFixed(2)); doVal = parseFloat((8.2 - r * 0.8).toFixed(1));
    waterTemp = parseFloat((19.5 + r * 1.5).toFixed(1)); airTemp = parseFloat((20.5 + r * 1.5).toFixed(1));
    humidity = Math.round(73 - r * 5); ledIntensity = Math.round(160 + r * 50); lux = Math.round(10000 + r * 4000);
    turbidity = parseFloat((5.0 + r * 18.0).toFixed(1));
    // Algae competing strongly for Iron
    n = Math.round(100 - r * 15); p = Math.round(26 - r * 3); k = Math.round(110 - r * 15); ca = Math.round(58 - r * 8); mg = Math.round(20 - r * 3); s = Math.round(28 - r * 4);
    fe = parseFloat((0.8 - r * 0.4).toFixed(1)); // Iron depleted by algae
    height = parseFloat((3.0 + r * 5.0).toFixed(1)); rootLength = parseFloat((3.8 + r * 5.2).toFixed(1));
    leafCount = Math.round(2 + r * 4); freshBiomass = parseFloat((2.0 + r * 22.0).toFixed(1)); waterUptake = Math.round(33 + r * 55);
    health = Math.round(100 - r * 8); growthPotential = 0.88; rootColor = "#fef08a";
    plantEffect = "Green algal patches on channel walls. Iron competition causes subtle interveinal yellowing on young spinach leaves.";

  } else if (t <= 30) {
    const r = (t - 20) / 10;
    phaseName = "Peak Bloom – Anaerobic Zone"; stage = "Vegetative";
    algaeDensity = parseFloat((0.60 + r * 0.35).toFixed(2));
    waterVol = parseFloat((41.5 - r * 9.0).toFixed(1));
    ec = parseFloat((1.50 + r * 0.20).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((6.60 + r * 0.30).toFixed(2)); doVal = parseFloat((7.4 - r * 1.2).toFixed(1));
    waterTemp = parseFloat((21.0 + r * 2.0).toFixed(1)); airTemp = parseFloat((22.0 + r * 1.5).toFixed(1));
    humidity = Math.round(68 - r * 5); ledIntensity = 210; lux = 14000;
    turbidity = parseFloat((23.0 + r * 40.0).toFixed(1));
    n = Math.round(85 - r * 20); p = Math.round(23 - r * 5); k = Math.round(95 - r * 25); ca = Math.round(50 - r * 12); mg = Math.round(17 - r * 4); s = Math.round(24 - r * 5);
    fe = parseFloat((0.40 - r * 0.20).toFixed(1)); // Near depletion
    height = parseFloat((8.0 + r * 5.0).toFixed(1)); rootLength = parseFloat((9.0 + r * 2.0).toFixed(1));
    leafCount = Math.round(6 + r * 3); freshBiomass = parseFloat((24.0 + r * 46.0).toFixed(1)); waterUptake = Math.round(88 + r * 60);
    health = Math.round(92 - r * 16); growthPotential = 0.68; rootColor = "#eab308";
    plantEffect = "Dense algal mats choking NFT channels. Root mat partially coated with green slime. Iron deficiency chlorosis spreading across spinach leaves.";

  } else if (t <= 40) {
    const r = (t - 30) / 10;
    phaseName = "Algae Collapse & Root Rot"; stage = "Mature";
    algaeDensity = parseFloat((0.95 - r * 0.40).toFixed(2));
    waterVol = parseFloat((32.5 - r * 11.0).toFixed(1));
    ec = parseFloat((1.70 + r * 0.20).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((6.90 + r * 0.30).toFixed(2)); doVal = parseFloat((6.2 - r * 1.2).toFixed(1));
    waterTemp = parseFloat((23.0 + r * 1.5).toFixed(1)); airTemp = 24.0; humidity = 60;
    ledIntensity = 210; lux = 14000;
    turbidity = parseFloat((63.0 + r * 30.0).toFixed(1));
    n = Math.round(65 - r * 20); p = Math.round(18 - r * 5); k = Math.round(70 - r * 25); ca = Math.round(38 - r * 13); mg = Math.round(13 - r * 4); s = Math.round(19 - r * 7);
    fe = parseFloat((0.20 - r * 0.10).toFixed(2));
    height = parseFloat((13.0 + r * 3.0).toFixed(1)); rootLength = parseFloat((11.0 - r * 2.0).toFixed(1));
    leafCount = Math.max(3, Math.round(9 - r * 4)); freshBiomass = parseFloat((70.0 + r * 30.0).toFixed(1)); waterUptake = Math.round(148 - r * 70);
    health = Math.round(76 - r * 20); growthPotential = 0.42; rootColor = "#ca8a04";
    plantEffect = "Algal senescence releases toxic organic acids. Root tips turn brown-orange. Spinach leaves show severe yellowing and border necrosis.";

  } else {
    const r = Math.min(1.0, (t - 40) / 25);
    phaseName = "Sludge Formation & Crop Loss"; stage = "Decaying";
    algaeDensity = Math.max(0.05, parseFloat((0.55 - r * 0.50).toFixed(2)));
    waterVol = Math.max(2.0, parseFloat((21.5 - r * 19.0).toFixed(1)));
    ec = parseFloat((1.90 + r * 0.60).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((7.20 + r * 1.0).toFixed(2)); doVal = Math.max(0.2, parseFloat((5.0 - r * 4.8).toFixed(1)));
    waterTemp = 25.0; airTemp = 25.0; humidity = 50; ledIntensity = 210; lux = 14000;
    turbidity = Math.min(160, parseFloat((93.0 + r * 60.0).toFixed(1)));
    n = Math.max(10, Math.round(45 - r * 35)); p = Math.max(3, Math.round(13 - r * 10)); k = Math.max(10, Math.round(45 - r * 35)); ca = Math.max(5, Math.round(25 - r * 20)); mg = Math.max(2, Math.round(9 - r * 7)); s = Math.max(3, Math.round(12 - r * 9));
    fe = 0.05;
    height = parseFloat((16.0 - r * 8.0).toFixed(1)); rootLength = Math.max(2.0, parseFloat((9.0 - r * 7.0).toFixed(1)));
    leafCount = Math.max(1, Math.round(5 - r * 4)); freshBiomass = Math.max(5.0, parseFloat((100.0 - r * 90.0).toFixed(1)));
    waterUptake = Math.max(0, Math.round(78 - r * 78));
    health = Math.max(0, Math.round(56 - r * 56)); growthPotential = 0.0; rootColor = "#451a03";
    plantEffect = "Black organic sludge coats all surfaces. Spinach fully necrotic. Root system destroyed. Zero marketable yield.";
  }

  return {
    t: parseFloat(t.toFixed(2)), phaseName, stage, health, algaeDensity,
    waterVol, ec, tds, pH, doVal, waterTemp, airTemp, humidity, ledIntensity, lux, turbidity,
    n, p, k, ca, mg, s, fe,
    height, rootLength, leafCount, freshBiomass, waterUptake, growthRate, growthPotential, rootColor, plantEffect,
  };
}

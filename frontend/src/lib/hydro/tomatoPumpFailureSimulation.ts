/**
 * Tomato Pump Failure Scenario (Solanum lycopersicum in NFT)
 *
 * Tomato is HIGHLY sensitive to pump failure because:
 *  - Bare roots in NFT dry out within 30–60 minutes without film.
 *  - Large vegetative mass = high transpirational demand → wilting within hours.
 *  - If failure occurs during fruit set → Blossom-End Rot accelerates due to Ca transport disruption.
 *  - Pump failure at Day 35 (mid-vegetative, before flowering begins).
 */

export interface TomatoPumpFailureState {
  t: number; phaseName: string;
  stage: "Seedling" | "Vegetative" | "Flowering" | "Fruiting" | "Decaying";
  health: number; pumpRunning: boolean; pumpSpeed: number; flowRate: number;
  waterVol: number; ec: number; tds: number; pH: number; doVal: number;
  waterTemp: number; airTemp: number; humidity: number; ledIntensity: number;
  n: number; p: number; k: number; ca: number; mg: number; s: number; fe: number;
  height: number; rootLength: number; leafCount: number; trussCount: number;
  freshBiomass: number; fruitWeight: number; waterUptake: number; growthRate: number;
  rootColor: string; failureStage: number; berRisk: number; plantEffect: string;
}

export function getTomatoPumpFailureState(age: number): TomatoPumpFailureState {
  const t = Math.max(0, age);
  let phaseName = "Healthy Seedling"; let stage: TomatoPumpFailureState["stage"] = "Seedling";
  let health = 100; let pumpRunning = true; let pumpSpeed = 100; let flowRate = 1.8;
  let waterVol = 50.0; let ec = 0.90; let tds = 576; let pH = 5.70; let doVal = 8.5;
  let waterTemp = 20.0; let airTemp = 23.0; let humidity = 75; let ledIntensity = 200;
  let n = 120; let p = 45; let k = 180; let ca = 140; let mg = 45; let s = 65; let fe = 2.0;
  let height = 1.0; let rootLength = 0.5; let leafCount = 0; let trussCount = 0;
  let freshBiomass = 0.05; let fruitWeight = 0.0; let waterUptake = 10;
  let growthRate = 2.5; let rootColor = "#f8fafc"; let failureStage = 1; let berRisk = 0.0;
  let plantEffect = "Healthy tomato seedling with continuous NFT flow.";

  if (t <= 35) {
    const r = t / 35;
    phaseName = "Healthy Seedling & Vegetative"; stage = t <= 20 ? "Seedling" : "Vegetative";
    pumpRunning = true; pumpSpeed = 100; flowRate = 1.8;
    waterVol = parseFloat((50.0 - r * 1.5).toFixed(1));
    ec = parseFloat((0.90 + r * 0.75).toFixed(2)); tds = Math.round(ec * 640);
    pH = parseFloat((5.55 + r * 0.35).toFixed(2)); doVal = parseFloat((8.5 - r * 0.3).toFixed(1));
    waterTemp = parseFloat((20.0 + r * 1.0).toFixed(1)); airTemp = parseFloat((23.0 + r * 1.0).toFixed(1));
    humidity = Math.round(75 - r * 6); ledIntensity = Math.round(200 + r * 80);
    n = Math.round(120 + r * 70); p = Math.round(45 + r * 15); k = Math.round(180 + r * 70); ca = Math.round(140 + r * 30); mg = Math.round(45 + r * 10); s = Math.round(65 + r * 15); fe = parseFloat((2.0 + r * 0.5).toFixed(1));
    height = parseFloat((1.0 + r * 79.0).toFixed(1)); rootLength = parseFloat((0.5 + r * 24.0).toFixed(1));
    leafCount = Math.round(r * 20); trussCount = 0;
    freshBiomass = parseFloat((0.05 + r * 144.95).toFixed(1)); fruitWeight = 0.0;
    waterUptake = Math.round(10 + r * 240); health = 100; berRisk = 0.0; growthRate = 3.0;
    rootColor = "#f8fafc"; failureStage = 1;
    plantEffect = "Vigorous vegetative growth. Dense root mat filling NFT channel. Ready to start first flower trusses.";

  } else if (t <= 42) {
    const r = (t - 35) / 7;
    phaseName = t < 36.5 ? "PUMP FAILURE (Day 35)" : "Acute Root Desiccation";
    stage = "Vegetative"; pumpRunning = false; pumpSpeed = 0; flowRate = 0.0;
    waterVol = 48.5;
    pH = parseFloat((5.90 + r * 0.20).toFixed(2));
    doVal = parseFloat((8.2 - r * 3.2).toFixed(1)); // Catastrophic DO crash — large root mass
    waterTemp = parseFloat((21.0 + r * 2.5).toFixed(1)); airTemp = parseFloat((24.0 + r * 1.5).toFixed(1));
    humidity = 70; ledIntensity = 280;
    n = Math.round(190 - r * 30); p = Math.round(60 - r * 8); k = Math.round(250 - r * 40); ca = Math.round(170 - r * 30); mg = Math.round(55 - r * 8); s = Math.round(80 - r * 10); fe = 2.5;
    berRisk = parseFloat((r * 0.15).toFixed(2));
    height = parseFloat((80.0 + r * 5.0).toFixed(1)); rootLength = parseFloat((24.5 + r * 2.0).toFixed(1));
    leafCount = 20; trussCount = 0;
    freshBiomass = parseFloat((145.0 + r * 10.0).toFixed(1)); fruitWeight = 0.0;
    waterUptake = Math.round(250 - r * 180); health = Math.round(100 - r * 15);
    growthRate = 1.5; rootColor = "#fef08a"; failureStage = 1;
    plantEffect = "PUMP FAILED: Large tomato canopy experiencing immediate turgor loss. Leaf edges curling inward within hours.";

  } else if (t <= 55) {
    const r = (t - 42) / 13;
    phaseName = "Wilting & Flower Abortion"; stage = "Flowering";
    pumpRunning = false; pumpSpeed = 0; flowRate = 0.0;
    waterVol = 47.0;
    pH = parseFloat((6.10 + r * 0.30).toFixed(2));
    doVal = parseFloat((5.0 - r * 1.0).toFixed(1));
    waterTemp = parseFloat((23.5 + r * 1.5).toFixed(1)); airTemp = 25.0; humidity = 65; ledIntensity = 320;
    n = Math.round(160 - r * 40); p = Math.round(52 - r * 12); k = Math.round(210 - r * 50); ca = Math.round(140 - r * 40); mg = Math.round(47 - r * 12); s = Math.round(70 - r * 18); fe = 1.8;
    berRisk = parseFloat((0.15 + r * 0.35).toFixed(2));
    height = parseFloat((85.0 + r * 5.0).toFixed(1)); rootLength = parseFloat((26.5 - r * 3.0).toFixed(1));
    leafCount = Math.round(20 - r * 3); trussCount = Math.round(r * 2); // flowers aborting
    freshBiomass = parseFloat((155.0 - r * 30.0).toFixed(1)); fruitWeight = 0.0;
    waterUptake = Math.round(70 - r * 65); health = Math.round(85 - r * 30);
    growthRate = 0.3; rootColor = "#eab308"; failureStage = 2;
    plantEffect = `Severe wilt — leaves drooping >45°. First flower trusses aborting due to water and Ca stress. BER risk at ${Math.round(berRisk * 100)}%.`;

  } else if (t <= 70) {
    const r = (t - 55) / 15;
    phaseName = "Root Rot & Crop Failure"; stage = "Decaying";
    pumpRunning = false; pumpSpeed = 0; flowRate = 0.0;
    waterVol = 46.0;
    pH = parseFloat((6.40 + r * 0.40).toFixed(2));
    doVal = Math.max(0.0, parseFloat((4.0 - r * 4.0).toFixed(1)));
    waterTemp = parseFloat((25.0 + r * 1.0).toFixed(1)); airTemp = 25.5; humidity = 58; ledIntensity = 380;
    n = Math.round(120 - r * 80); p = Math.round(40 - r * 28); k = Math.round(160 - r * 110); ca = Math.round(100 - r * 75); mg = Math.round(35 - r * 25); s = Math.round(52 - r * 38); fe = 0.8;
    berRisk = parseFloat((0.50 + r * 0.40).toFixed(2));
    height = parseFloat((90.0 - r * 20.0).toFixed(1)); rootLength = Math.max(3.0, parseFloat((23.5 - r * 18.0).toFixed(1)));
    leafCount = Math.max(3, Math.round(17 - r * 12)); trussCount = 0;
    freshBiomass = Math.max(20.0, parseFloat((125.0 - r * 100.0).toFixed(1))); fruitWeight = 0.0;
    waterUptake = 0; health = Math.max(0, Math.round(55 - r * 55));
    growthRate = 0.0; rootColor = t > 62 ? "#3e1c07" : "#b45309"; failureStage = t > 62 ? 4 : 3;
    plantEffect = "Anaerobic root collapse. Stems blackening at base. All flowering structures dead. Complete crop failure.";

  } else {
    const r = Math.min(1.0, (t - 70) / 30);
    phaseName = "System Decomposition"; stage = "Decaying";
    pumpRunning = false; pumpSpeed = 0; flowRate = 0.0;
    waterVol = Math.max(3.0, parseFloat((46.0 - r * 43.0).toFixed(1)));
    pH = 7.5; doVal = 0.0; waterTemp = 26.0; airTemp = 26.0; humidity = 50; ledIntensity = 380;
    n = 8; p = 3; k = 12; ca = 5; mg = 2; s = 4; fe = 0.05; berRisk = 1.0;
    height = 20.0; rootLength = 2.0; leafCount = 1; trussCount = 0; fruitWeight = 0.0;
    freshBiomass = 10.0; waterUptake = 0; health = 0; growthRate = 0.0;
    rootColor = "#090a0f"; failureStage = 4;
    plantEffect = "Complete plant collapse and organic matter liquefaction. Channel sterilization required.";
  }

  return {
    t: parseFloat(t.toFixed(2)), phaseName, stage, health, pumpRunning, pumpSpeed, flowRate,
    waterVol, ec, tds, pH, doVal, waterTemp, airTemp, humidity, ledIntensity,
    n, p, k, ca, mg, s, fe,
    height, rootLength, leafCount, trussCount, freshBiomass, fruitWeight, waterUptake, growthRate, rootColor, failureStage, berRisk, plantEffect,
  };
}

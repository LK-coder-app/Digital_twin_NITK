/**
 * Spinach Pump Failure Scenario
 * Spinach is HIGHLY vulnerable to pump failure due to:
 *  - Dense root mat (blocks residual moisture drainage fast).
 *  - Low heat tolerance: pump failure + rising water temp > 22°C → immediate bolting trigger.
 *  - Pump fails at Day 8 (just into seedling phase).
 */

export interface SpinachPumpFailureState {
  t: number; phaseName: string;
  stage: "Germination" | "Seedling" | "Vegetative" | "Mature" | "Decaying";
  health: number; pumpRunning: boolean; pumpSpeed: number; flowRate: number;
  waterVol: number; ec: number; tds: number; pH: number; doVal: number;
  waterTemp: number; airTemp: number; humidity: number; ledIntensity: number;
  n: number; p: number; k: number; ca: number; mg: number; s: number; fe: number;
  height: number; rootLength: number; leafCount: number; freshBiomass: number;
  waterUptake: number; growthRate: number; rootColor: string; failureStage: number;
  boltingRisk: number; plantEffect: string;
}

export function getSpinachPumpFailureState(age: number): SpinachPumpFailureState {
  const t = Math.max(0, age);
  let phaseName = "Normal Germination"; let stage: SpinachPumpFailureState["stage"] = "Germination";
  let health = 100; let pumpRunning = true; let pumpSpeed = 100; let flowRate = 1.5;
  let waterVol = 50.0; let ec = 0.10; let tds = 64; let pH = 6.20; let doVal = 8.5;
  let waterTemp = 18.5; let airTemp = 20.0; let humidity = 80; let ledIntensity = 80;
  let n = 15; let p = 8; let k = 20; let ca = 12; let mg = 6; let s = 8; let fe = 0.5;
  let height = 0.3; let rootLength = 0.4; let leafCount = 0; let freshBiomass = 0.03;
  let waterUptake = 8; let growthRate = 1.8; let rootColor = "#f8fafc"; let failureStage = 1;
  let boltingRisk = 0.0;
  let plantEffect = "Normal germination with continuous flow.";

  if (t <= 7) {
    const r = t / 7; phaseName = "Normal Germination"; stage = "Germination";
    pumpRunning = true; pumpSpeed = 100; flowRate = 1.5;
    ec = parseFloat((0.10 + r * 0.15).toFixed(2)); tds = Math.round(ec * 640);
    doVal = 8.5; waterTemp = 18.5; airTemp = 20.0; humidity = 80;
    n = Math.round(10 + r * 15); p = Math.round(6 + r * 4); k = Math.round(15 + r * 15); ca = Math.round(10 + r * 8); mg = 6; s = 8; fe = 0.5;
    height = parseFloat((0.2 + r * 0.8).toFixed(1)); rootLength = parseFloat((0.2 + r * 0.8).toFixed(1));
    freshBiomass = parseFloat((0.02 + r * 0.10).toFixed(2)); waterUptake = Math.round(5 + r * 8);
    health = 100; rootColor = "#f8fafc"; failureStage = 1; boltingRisk = 0.0;
    plantEffect = "Normal germination under continuous NFT flow.";

  } else if (t <= 12) {
    const r = (t - 7) / 5;
    phaseName = t < 8.5 ? "PUMP FAILURE (Day 8)" : "Early Root Anoxia";
    stage = "Seedling"; pumpRunning = false; pumpSpeed = 0; flowRate = 0.0;
    waterVol = 49.5; ec = 0.65; tds = 416;
    pH = parseFloat((6.20 + r * 0.15).toFixed(2));
    doVal = parseFloat((8.5 - r * 2.5).toFixed(1)); // Rapid DO crash in spinach (dense root mat)
    waterTemp = parseFloat((18.5 + r * 2.5).toFixed(1)); // Water temp rising fast
    airTemp = parseFloat((20.0 + r * 2.0).toFixed(1)); humidity = 75; ledIntensity = 120;
    n = Math.round(25 - r * 5); p = Math.round(12 - r * 2); k = Math.round(32 - r * 5); ca = Math.round(20 - r * 3); mg = 8; s = 10; fe = 0.7;
    height = parseFloat((1.0 + r * 1.0).toFixed(1)); rootLength = parseFloat((1.0 + r * 1.5).toFixed(1));
    leafCount = Math.round(r * 2); freshBiomass = parseFloat((0.12 + r * 1.0).toFixed(2));
    waterUptake = Math.round(13 - r * 8); health = Math.round(100 - r * 12);
    growthRate = 1.2; rootColor = "#fef08a"; failureStage = 1;
    boltingRisk = parseFloat((r * 0.05).toFixed(2)); // Water temp rise increases bolting risk
    plantEffect = "PUMP FAILED: Spinach root mat trapping residual water — DO crashes quickly. Root zone heating begins.";

  } else if (t <= 20) {
    const r = (t - 12) / 8;
    phaseName = "Root Heat Stress & Wilt"; stage = "Vegetative";
    pumpRunning = false; pumpSpeed = 0; flowRate = 0.0;
    waterVol = 48.5;
    pH = parseFloat((6.35 + r * 0.20).toFixed(2));
    doVal = parseFloat((6.0 - r * 1.5).toFixed(1));
    waterTemp = parseFloat((21.0 + r * 2.0).toFixed(1)); // Exceeds 22°C → bolting onset
    airTemp = parseFloat((22.0 + r * 1.5).toFixed(1)); humidity = 70; ledIntensity = 160;
    n = Math.round(65 - r * 20); p = Math.round(22 - r * 5); k = Math.round(80 - r * 20); ca = Math.round(48 - r * 12); mg = 15; s = 22; fe = 0.5;
    height = parseFloat((2.0 + r * 4.0).toFixed(1)); rootLength = parseFloat((2.5 + r * 3.0).toFixed(1));
    leafCount = Math.round(2 + r * 2); freshBiomass = parseFloat((1.12 + r * 5.0).toFixed(1));
    waterUptake = Math.round(5 - r * 5); health = Math.round(88 - r * 18);
    growthRate = 0.5; rootColor = "#eab308"; failureStage = 2;
    boltingRisk = parseFloat((0.05 + r * 0.30).toFixed(2)); // Bolting risk surges as water >22°C
    plantEffect = "Wilting and marginal leaf scorch. Root-zone overheating (>22°C) triggers bolting hormones — central stem beginning to elongate.";

  } else if (t <= 30) {
    const r = (t - 20) / 10;
    phaseName = "Bolting & Root Rot"; stage = "Vegetative";
    pumpRunning = false; pumpSpeed = 0; flowRate = 0.0;
    waterVol = 47.0;
    pH = parseFloat((6.55 + r * 0.30).toFixed(2));
    doVal = parseFloat((4.5 - r * 1.5).toFixed(1));
    waterTemp = parseFloat((23.0 + r * 1.5).toFixed(1));
    airTemp = parseFloat((23.5 + r * 1.0).toFixed(1)); humidity = 65; ledIntensity = 180;
    n = Math.round(45 - r * 20); p = Math.round(17 - r * 5); k = Math.round(60 - r * 25); ca = Math.round(36 - r * 16); mg = 10; s = 15; fe = 0.25;
    height = parseFloat((6.0 + r * 8.0).toFixed(1)); // Bolting elongation
    rootLength = parseFloat((5.5 - r * 2.0).toFixed(1));
    leafCount = Math.round(4 + r * 2); freshBiomass = parseFloat((6.12 + r * 5.0).toFixed(1));
    waterUptake = 0; health = Math.round(70 - r * 35);
    growthRate = 0.1; rootColor = "#b45309"; failureStage = 3;
    boltingRisk = parseFloat((0.35 + r * 0.50).toFixed(2));
    plantEffect = `BOLTING in progress — stem elongating to ${parseFloat((6.0 + r * 8.0).toFixed(1))} cm. Roots rotting anaerobic. Leaves becoming bitter and narrow.`;

  } else {
    const r = Math.min(1.0, (t - 30) / 25);
    phaseName = "Complete Crop Loss"; stage = "Decaying";
    pumpRunning = false; pumpSpeed = 0; flowRate = 0.0;
    waterVol = Math.max(5.0, parseFloat((47.0 - r * 42.0).toFixed(1)));
    pH = 7.20; doVal = 0.0; waterTemp = 25.0; airTemp = 25.0; humidity = 50; ledIntensity = 180;
    n = 8; p = 3; k = 10; ca = 5; mg = 2; s = 3; fe = 0.05;
    height = Math.max(3.0, parseFloat((14.0 - r * 8.0).toFixed(1)));
    rootLength = 2.0; leafCount = Math.max(0, Math.round(6 - r * 6)); freshBiomass = Math.max(1.0, parseFloat((11.0 - r * 10.0).toFixed(1)));
    waterUptake = 0; health = 0; growthRate = 0.0; rootColor = "#090a0f"; failureStage = 4;
    boltingRisk = 1.0;
    plantEffect = "Fully bolted and collapsed. Bitter, fibrous stems. Root system completely necrotic. Total crop loss.";
  }

  return {
    t: parseFloat(t.toFixed(2)), phaseName, stage, health, pumpRunning, pumpSpeed, flowRate,
    waterVol, ec, tds, pH, doVal, waterTemp, airTemp, humidity, ledIntensity,
    n, p, k, ca, mg, s, fe,
    height, rootLength, leafCount, freshBiomass, waterUptake, growthRate, rootColor, failureStage, boltingRisk, plantEffect,
  };
}

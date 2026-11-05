/**
 * Sweet Basil Algae Bloom Scenario (Ocimum basilicum in NFT)
 *
 * Basil characteristics under algae bloom:
 *  - Algae consume available dissolved oxygen; basil roots are oxygen-demanding.
 *  - High pH (>7.8) caused by algae locks out iron and magnesium, leading to
 *    chlorotic, pale yellow convex leaves without gloss.
 *  - Root zone foul odor and brown biofilm coverage by Day 18.
 */

export interface BasilAlgaeState {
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
  aromaIndex: number;
  rootColor: string;
  plantEffect: string;
}

export function getBasilAlgaeState(age: number): BasilAlgaeState {
  const t = Math.max(0, age);

  let phaseName = "Clean Warm NFT";
  let stage: BasilAlgaeState["stage"] = "Germination";
  let health = 100;
  let algaeDensity = 0.0;
  let waterVol = 50.0;
  let ec = 0.12; let tds = 65; let pH = 6.05; let doVal = 8.2;
  let waterTemp = 22.5; let airTemp = 24.5; let humidity = 70;
  let ledIntensity = 120; let lux = 7000; let turbidity = 1.0;
  let n = 15; let p = 8; let k = 18; let ca = 14; let mg = 8; let s = 6; let fe = 0.5;
  let height = 0.3; let rootLength = 0.4; let leafCount = 0;
  let freshBiomass = 0.03; let waterUptake = 8; let growthRate = 2.0;
  let growthPotential = 1.0;
  let aromaIndex = 0.10;
  let rootColor = "#f8fafc";
  let plantEffect = "Clean warm reservoir. Basil hypocotyl expanding into rockwool.";

  if (t <= 5) {
    const r = t / 5;
    phaseName = "Early Colonization";
    stage = "Germination";
    algaeDensity = r * 0.15;
    health = 98 - r * 6;
    turbidity = 1.0 + r * 3.2;
    ec = 0.20 + r * 0.25;
    tds = Math.round(110 + r * 140);
    pH = 6.05 + r * 0.35;
    doVal = 8.2 - r * 1.0;
    height = 0.3 + r * 2.2;
    rootLength = 0.4 + r * 2.8;
    leafCount = Math.round(r * 2);
    freshBiomass = 0.03 + r * 0.6;
    waterUptake = 8 + r * 12;
    aromaIndex = 0.10 + r * 0.08;
    rootColor = "#f1f5f9";
    plantEffect = "Warm temperature (22.5°C) promotes rapid unicellular green algae proliferation.";
  } else if (t <= 14) {
    const r = (t - 5) / 9;
    phaseName = "Algal Bloom Rapid Infiltration";
    stage = "Seedling";
    algaeDensity = 0.15 + r * 0.55;
    health = 92 - r * 32; // drops to 60%
    turbidity = 4.2 + r * 15.0;
    ec = 0.45 + r * 0.45;
    tds = Math.round(250 + r * 250);
    pH = 6.40 + r * 1.30; // swings up to 7.70
    doVal = 7.2 - r * 3.5; // down to 3.7 mg/L
    height = 2.5 + r * 4.5;
    rootLength = 3.2 + r * 4.0;
    leafCount = 2 + Math.round(r * 4);
    freshBiomass = 0.63 + r * 6.5;
    waterUptake = 20 + r * 22;
    growthRate = Math.max(1.0, 4.0 - r * 2.5);
    growthPotential = 0.65 - r * 0.35;
    aromaIndex = Math.max(0.2, 0.18 + r * 0.15);
    rootColor = r > 0.5 ? "#a1a1aa" : "#e2e8f0";
    plantEffect = "Algal biofilm coats root crowns; pH rise prevents iron and magnesium absorption; leaf cupping flattens.";
  } else if (t <= 25) {
    const r = (t - 14) / 11;
    phaseName = "Severe Hypoxia & Interveinal Chlorosis";
    stage = "Vegetative";
    algaeDensity = 0.70 + r * 0.25;
    health = 60 - r * 35; // drops to 25%
    turbidity = 19.2 + r * 13.0;
    ec = 0.90 - r * 0.30;
    tds = Math.round(500 - r * 160);
    pH = 7.70 + r * 0.55; // up to 8.25
    doVal = 3.7 - r * 2.0; // down to 1.7 mg/L
    height = 7.0 + r * 3.5;
    rootLength = 7.2 - r * 1.8; // root tip necrosis
    leafCount = 6 + Math.round(r * 3);
    freshBiomass = 7.13 + r * 5.0;
    waterUptake = 42 - r * 22;
    growthRate = 0.6;
    growthPotential = 0.20;
    aromaIndex = 0.25 - r * 0.15;
    rootColor = "#71717a";
    plantEffect = "Severe root hypoxia. Basil leaves exhibit chlorotic interveinal yellowing; sweet aroma lost.";
  } else {
    const r = Math.min(1.0, (t - 25) / 15);
    phaseName = "Pythium Complex & Plant Decay";
    stage = "Decaying";
    algaeDensity = Math.min(1.0, 0.95 + r * 0.05);
    health = Math.max(5, 25 - r * 20);
    turbidity = 32.2 + r * 16.0;
    ec = 0.60 - r * 0.25;
    tds = Math.round(340 - r * 140);
    pH = 8.25 - r * 0.70;
    doVal = Math.max(0.8, 1.7 - r * 0.9);
    height = 10.5;
    rootLength = Math.max(3.0, 5.4 - r * 2.2);
    leafCount = Math.max(4, 9 - Math.round(r * 5));
    freshBiomass = Math.max(4.0, 12.1 - r * 6.0);
    waterUptake = Math.max(3, 20 - r * 17);
    growthRate = 0.1;
    growthPotential = 0.05;
    aromaIndex = 0.05;
    rootColor = "#3f3f46";
    plantEffect = "Black root rot. Basil foliage blackened and sloughing off; total crop destruction.";
  }

  return {
    t,
    phaseName,
    stage,
    health: Math.round(health),
    algaeDensity: parseFloat(algaeDensity.toFixed(2)),
    waterVol: parseFloat(waterVol.toFixed(1)),
    ec: parseFloat(ec.toFixed(2)),
    tds,
    pH: parseFloat(pH.toFixed(2)),
    doVal: parseFloat(doVal.toFixed(1)),
    waterTemp: parseFloat(waterTemp.toFixed(1)),
    airTemp: parseFloat(airTemp.toFixed(1)),
    humidity: Math.round(humidity),
    ledIntensity: Math.round(ledIntensity),
    lux,
    turbidity: parseFloat(turbidity.toFixed(1)),
    n: Math.round(n), p: Math.round(p), k: Math.round(k), ca: Math.round(ca), mg: Math.round(mg), s: Math.round(s),
    fe: parseFloat(fe.toFixed(2)),
    height: parseFloat(height.toFixed(1)),
    rootLength: parseFloat(rootLength.toFixed(1)),
    leafCount,
    freshBiomass: parseFloat(freshBiomass.toFixed(1)),
    waterUptake: Math.round(waterUptake),
    growthRate: parseFloat(growthRate.toFixed(1)),
    growthPotential: parseFloat(growthPotential.toFixed(2)),
    aromaIndex: parseFloat(aromaIndex.toFixed(2)),
    rootColor,
    plantEffect,
  };
}

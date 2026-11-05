/**
 * Coriander Algae Bloom Scenario (Coriandrum sativum in NFT)
 *
 * Coriander characteristics under algae bloom:
 *  - Fragile root filaments easily smothered by cyanobacterial mats.
 *  - DO starvation (<4.5 mg/L) causes rapid root dieback and wilting of slender stems.
 *  - Light algae colonization starts Day 4, blooms by Day 15, choking NFT channel.
 */

export interface CorianderAlgaeState {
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

export function getCorianderAlgaeState(age: number): CorianderAlgaeState {
  const t = Math.max(0, age);

  let phaseName = "Clean System";
  let stage: CorianderAlgaeState["stage"] = "Germination";
  let health = 100;
  let algaeDensity = 0.0;
  let waterVol = 50.0;
  let ec = 0.10; let tds = 55; let pH = 6.40; let doVal = 8.6;
  let waterTemp = 18.2; let airTemp = 19.5; let humidity = 75;
  let ledIntensity = 90; let lux = 5500; let turbidity = 1.2;
  let n = 12; let p = 6; let k = 15; let ca = 10; let mg = 5; let s = 6; let fe = 0.4;
  let height = 0.2; let rootLength = 0.3; let leafCount = 0;
  let freshBiomass = 0.02; let waterUptake = 6; let growthRate = 1.5;
  let growthPotential = 1.0;
  let rootColor = "#f8fafc";
  let plantEffect = "Clean reservoir. Coriander radicle emerging normally.";

  if (t <= 5) {
    const r = t / 5;
    phaseName = "Early Colonization";
    stage = "Germination";
    algaeDensity = r * 0.12;
    health = 98 - r * 5;
    turbidity = 1.2 + r * 2.8;
    ec = 0.20 + r * 0.20;
    tds = Math.round(110 + r * 110);
    pH = 6.40 + r * 0.25;
    doVal = 8.6 - r * 0.8;
    height = 0.2 + r * 1.8;
    rootLength = 0.3 + r * 2.5;
    leafCount = Math.round(r * 2);
    freshBiomass = 0.02 + r * 0.4;
    waterUptake = 6 + r * 10;
    rootColor = "#f1f5f9";
    plantEffect = "Microscopic green algae films coat net pots; mild nutrient competition.";
  } else if (t <= 14) {
    const r = (t - 5) / 9;
    phaseName = "Algal Bloom Rapid Phase";
    stage = "Seedling";
    algaeDensity = 0.12 + r * 0.58;
    health = 93 - r * 28; // drops to 65%
    turbidity = 4.0 + r * 14.0;
    ec = 0.40 + r * 0.50;
    tds = Math.round(220 + r * 280);
    pH = 6.65 + r * 1.15; // swings up to 7.80
    doVal = 7.8 - r * 3.6; // drops to 4.2
    height = 2.0 + r * 4.5;
    rootLength = 2.8 + r * 3.5;
    leafCount = 2 + Math.round(r * 4);
    freshBiomass = 0.42 + r * 5.0;
    waterUptake = 16 + r * 18;
    growthRate = Math.max(1.0, 3.5 - r * 2.2);
    growthPotential = 0.70 - r * 0.35;
    rootColor = r > 0.5 ? "#a1a1aa" : "#e2e8f0";
    plantEffect = "Algal slime smothers fine coriander root hairs; pH spikes alkaline; iron uptake locked.";
  } else if (t <= 25) {
    const r = (t - 14) / 11;
    phaseName = "Root Hypoxia & Chlorosis";
    stage = "Vegetative";
    algaeDensity = 0.70 + r * 0.25;
    health = 65 - r * 35; // drops to 30%
    turbidity = 18.0 + r * 12.0;
    ec = 0.90 - r * 0.35;
    tds = Math.round(500 - r * 180);
    pH = 7.80 + r * 0.50; // up to 8.30
    doVal = 4.2 - r * 2.0; // down to 2.2 mg/L
    height = 6.5 + r * 3.0;
    rootLength = 6.3 - r * 1.5; // root decay
    leafCount = 6 + Math.round(r * 2);
    freshBiomass = 5.42 + r * 4.0;
    waterUptake = 34 - r * 16;
    growthRate = 0.5;
    growthPotential = 0.25;
    rootColor = "#71717a";
    plantEffect = "Severe root hypoxia. Coriander fan leaves turn pale yellow with necrotic tips; stems sag.";
  } else {
    const r = Math.min(1.0, (t - 25) / 15);
    phaseName = "Channel Occlusion & System Collapse";
    stage = "Decaying";
    algaeDensity = Math.min(1.0, 0.95 + r * 0.05);
    health = Math.max(8, 30 - r * 22);
    turbidity = 30.0 + r * 15.0;
    ec = 0.55 - r * 0.25;
    tds = Math.round(320 - r * 140);
    pH = 8.30 - r * 0.60;
    doVal = Math.max(1.0, 2.2 - r * 1.0);
    height = 9.5;
    rootLength = Math.max(2.5, 4.8 - r * 2.0);
    leafCount = Math.max(3, 8 - Math.round(r * 4));
    freshBiomass = Math.max(3.0, 9.4 - r * 5.0);
    waterUptake = Math.max(4, 18 - r * 14);
    growthRate = 0.1;
    growthPotential = 0.05;
    rootColor = "#3f3f46";
    plantEffect = "Total root rot. Anaerobic decomposition in NFT channel; coriander foliage desiccated and dead.";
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
    rootColor,
    plantEffect,
  };
}

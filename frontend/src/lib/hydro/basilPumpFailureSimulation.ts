/**
 * Sweet Basil Pump Failure Simulation (Ocimum basilicum in NFT)
 *
 * Sweet basil has high water content in its fleshy leaves and stems.
 * When pump stops on Day 8:
 *  - Thin film dries rapidly under 24°C warmth and LED light.
 *  - Opposite leaf pairs lose turgor within 4–6 hours, drooping flat against channel floor.
 *  - High leaf surface area causes rapid transpiration desiccation.
 */

export interface BasilPumpFailureState {
  t: number;
  phaseName: string;
  stage: "Germination" | "Seedling" | "Vegetative" | "Mature" | "Decaying";
  health: number;
  pumpRunning: boolean;

  ec: number;
  tds: number;
  pH: number;
  doVal: number;
  waterTemp: number;
  airTemp: number;
  humidity: number;
  ledIntensity: number;
  lux: number;
  channelWaterMm: number;

  height: number;
  rootLength: number;
  leafCount: number;
  freshBiomass: number;
  waterUptake: number;
  growthRate: number;
  aromaIndex: number;
  plantEffect: string;
}

export function getBasilPumpFailureState(age: number): BasilPumpFailureState {
  const t = Math.max(0, age);

  let phaseName = "Normal Warm Circulation";
  let stage: BasilPumpFailureState["stage"] = "Seedling";
  let health = 100;
  let pumpRunning = true;
  let channelWaterMm = 3.0;

  let ec = 0.65; let tds = 360; let pH = 6.08; let doVal = 7.9;
  let waterTemp = 22.8; let airTemp = 24.8; let humidity = 66;
  let ledIntensity = 220; let lux = 13000;

  let height = 4.8;
  let rootLength = 6.2;
  let leafCount = 4;
  let freshBiomass = 3.2;
  let waterUptake = 34;
  let growthRate = 4.2;
  let aromaIndex = 0.35;
  let plantEffect = "Optimal flow: Warm nutrient film bathing active basil roots.";

  if (t < 8.0) {
    const r = t / 8.0;
    stage = t < 5 ? "Germination" : "Seedling";
    health = 100;
    ec = 0.20 + r * 0.45;
    tds = Math.round(110 + r * 250);
    pH = 6.05;
    doVal = 8.2 - r * 0.3;
    height = 0.4 + r * 4.4;
    rootLength = 0.5 + r * 5.7;
    leafCount = Math.round(r * 4);
    freshBiomass = 0.05 + r * 3.15;
    waterUptake = 10 + r * 24;
    growthRate = 2.0 + r * 2.2;
    aromaIndex = 0.10 + r * 0.25;
    channelWaterMm = 3.0;
    plantEffect = "Healthy square-stemmed seedling growing vigorously.";
  } else if (t < 8.5) {
    // 0–12 hours post failure
    const r = (t - 8.0) / 0.5;
    phaseName = "Pump Failure & Channel Evaporation";
    pumpRunning = false;
    channelWaterMm = Math.max(0.1, 3.0 - r * 2.9);
    health = 100 - r * 25;
    doVal = 7.6 - r * 5.0; // DO drops rapidly
    waterTemp = 22.8 + r * 3.5;
    height = 4.8 - r * 0.6;
    waterUptake = Math.max(3, 34 - r * 26);
    growthRate = 0.2;
    aromaIndex = 0.25;
    plantEffect = "EMERGENCY: Pump failure! Channel dry within 60 mins. Fleshy basil leaves limp and drooping.";
  } else if (t < 11.0) {
    const r = (t - 8.5) / 2.5;
    phaseName = "Acute Dehydration & Leaf Crisp";
    stage = "Seedling";
    pumpRunning = false;
    channelWaterMm = 0.0;
    health = 75 - r * 55; // down to 20%
    doVal = 2.6 - r * 1.8;
    waterTemp = 26.0;
    airTemp = 25.5;
    humidity = 52;
    height = Math.max(2.2, 4.2 - r * 1.8);
    rootLength = 6.2;
    leafCount = Math.max(2, 4 - Math.round(r * 2));
    freshBiomass = Math.max(0.8, 3.2 - r * 2.2);
    waterUptake = 1;
    growthRate = 0.0;
    aromaIndex = 0.10;
    plantEffect = "Severe wilting: Tender opposite leaf pairs collapsed against channel plastic; roots dry and brown.";
  } else {
    const r = Math.min(1.0, (t - 11.0) / 10.0);
    phaseName = "Desiccation Death & Cell Lysis";
    stage = "Decaying";
    pumpRunning = false;
    channelWaterMm = 0.0;
    health = Math.max(2, 20 - r * 18);
    doVal = 0.6;
    height = 2.0;
    leafCount = 1;
    freshBiomass = 0.4;
    waterUptake = 0;
    growthRate = 0.0;
    aromaIndex = 0.0;
    plantEffect = "Total crop failure. Basil foliage blackened and brittle from complete vascular desiccation.";
  }

  return {
    t,
    phaseName,
    stage,
    health: Math.round(health),
    pumpRunning,
    ec: parseFloat(ec.toFixed(2)),
    tds,
    pH: parseFloat(pH.toFixed(2)),
    doVal: parseFloat(doVal.toFixed(1)),
    waterTemp: parseFloat(waterTemp.toFixed(1)),
    airTemp: parseFloat(airTemp.toFixed(1)),
    humidity: Math.round(humidity),
    ledIntensity: Math.round(ledIntensity),
    lux,
    channelWaterMm: parseFloat(channelWaterMm.toFixed(1)),
    height: parseFloat(height.toFixed(1)),
    rootLength: parseFloat(rootLength.toFixed(1)),
    leafCount,
    freshBiomass: parseFloat(freshBiomass.toFixed(1)),
    waterUptake: Math.round(waterUptake),
    growthRate: parseFloat(growthRate.toFixed(1)),
    aromaIndex: parseFloat(aromaIndex.toFixed(2)),
    plantEffect,
  };
}

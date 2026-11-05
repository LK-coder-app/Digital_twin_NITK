/**
 * Coriander Pump Failure Simulation (Coriandrum sativum in NFT)
 *
 * NFT channels hold minimal buffer volume (~2–3 mm thin film).
 * When pump stops on Day 8:
 *  - Channel dries in ~45–90 minutes.
 *  - Coriander's thin petioles lose turgor pressure within 4–8 hours (rapid limpness).
 *  - High transpiration without water causes irreversible leaf scorch and root desiccation by Day 11.
 */

export interface CorianderPumpFailureState {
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
  plantEffect: string;
}

export function getCorianderPumpFailureState(age: number): CorianderPumpFailureState {
  const t = Math.max(0, age);

  let phaseName = "Normal Circulation";
  let stage: CorianderPumpFailureState["stage"] = "Seedling";
  let health = 100;
  let pumpRunning = true;
  let channelWaterMm = 3.0;

  let ec = 0.55; let tds = 310; let pH = 6.42; let doVal = 8.2;
  let waterTemp = 18.5; let airTemp = 20.0; let humidity = 68;
  let ledIntensity = 180; let lux = 11000;

  let height = 4.2;
  let rootLength = 5.5;
  let leafCount = 4;
  let freshBiomass = 2.4;
  let waterUptake = 26;
  let growthRate = 3.8;
  let plantEffect = "Circulation normal. Slender coriander stems thriving in fresh nutrient film.";

  if (t < 8.0) {
    // Normal seedling up to pump failure on Day 8
    const r = t / 8.0;
    stage = t < 6 ? "Germination" : "Seedling";
    health = 100;
    ec = 0.15 + r * 0.40;
    tds = Math.round(80 + r * 230);
    pH = 6.40;
    doVal = 8.5 - r * 0.3;
    height = 0.3 + r * 3.9;
    rootLength = 0.4 + r * 5.1;
    leafCount = Math.round(r * 4);
    freshBiomass = 0.05 + r * 2.35;
    waterUptake = 8 + r * 18;
    growthRate = 1.8 + r * 2.0;
    channelWaterMm = 3.0;
    plantEffect = "Healthy seedling progression. Roots anchored securely in channel.";
  } else if (t < 8.5) {
    // 0–12 hours post failure
    const r = (t - 8.0) / 0.5;
    phaseName = "Pump Cutoff & Film Drainage";
    pumpRunning = false;
    channelWaterMm = Math.max(0.1, 3.0 - r * 2.9);
    health = 100 - r * 20;
    doVal = 7.9 - r * 4.5; // DO plummets
    waterTemp = 18.5 + r * 4.0;
    height = 4.2 - r * 0.4;
    waterUptake = Math.max(2, 26 - r * 20);
    growthRate = 0.2;
    plantEffect = "CRITICAL: Pump stopped. Nutrient film fully drained. Thin coriander petioles begin drooping.";
  } else if (t < 11.0) {
    // Days 8.5–11.0: Acute Desiccation
    const r = (t - 8.5) / 2.5;
    phaseName = "Acute Dehydration & Canopy Wilt";
    stage = "Seedling";
    pumpRunning = false;
    channelWaterMm = 0.0;
    health = 80 - r * 55; // drops to 25%
    doVal = 3.4 - r * 2.4;
    waterTemp = 22.5 + r * 3.0;
    airTemp = 21.0;
    humidity = 55;
    height = Math.max(2.0, 3.8 - r * 1.5);
    rootLength = 5.5;
    leafCount = Math.max(2, 4 - Math.round(r * 2));
    freshBiomass = Math.max(0.6, 2.4 - r * 1.6);
    waterUptake = 1;
    growthRate = 0.0;
    plantEffect = "Severe wilting: Coriander petioles completely prostrate across channel dry floor; root tips shriveled.";
  } else {
    // Day 11+: Irreversible Collapse
    const r = Math.min(1.0, (t - 11.0) / 10.0);
    phaseName = "Desiccation Necrosis & Plant Death";
    stage = "Decaying";
    pumpRunning = false;
    channelWaterMm = 0.0;
    health = Math.max(2, 25 - r * 23);
    doVal = 0.8;
    height = 1.8;
    leafCount = 1;
    freshBiomass = 0.3;
    waterUptake = 0;
    growthRate = 0.0;
    plantEffect = "Total crop failure. Coriander tissue crisp-dry and brown. Irreversible vascular collapse.";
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
    plantEffect,
  };
}

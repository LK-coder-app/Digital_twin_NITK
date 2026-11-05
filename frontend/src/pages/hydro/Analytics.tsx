import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Leaf } from "lucide-react";
import ControlsPanel from "../../components/hydro/ControlsPanel";
import PlantVisualizer from "../../components/hydro/PlantVisualizer";
import type { PlantType } from "../../components/hydro/PlantVisualizer";
import type { LettuceEnvironmentalStats, ReservoirStats, LettuceMetrics, NutrientSolution } from "../../types";
import { assessLettuceConditions, LETTUCE_REFERENCE_RECIPE } from "../../lib/hydro/lettuceModel";
import { assessSpinachConditions, SPINACH_REFERENCE_RECIPE } from "../../lib/hydro/spinachModel";
import { assessTomatoConditions, TOMATO_REFERENCE_RECIPE } from "../../lib/hydro/tomatoModel";
import { CORIANDER_REFERENCE_RECIPE } from "../../lib/hydro/corianderModel";
import { BASIL_REFERENCE_RECIPE } from "../../lib/hydro/basilModel";
import { getUnattendedDecayState } from "../../lib/hydro/decaySimulation";
import { getAlgaeBloomState } from "../../lib/hydro/algaeSimulation";
import { getNormalGrowthState } from "../../lib/hydro/normalGrowthSimulation";
import { getSpinachNormalGrowthState } from "../../lib/hydro/spinachNormalGrowthSimulation";
import { getTomatoNormalGrowthState } from "../../lib/hydro/tomatoNormalGrowthSimulation";
import { getCorianderNormalGrowthState } from "../../lib/hydro/corianderNormalGrowthSimulation";
import { getBasilNormalGrowthState } from "../../lib/hydro/basilNormalGrowthSimulation";
import { getSpinachAlgaeState } from "../../lib/hydro/spinachAlgaeSimulation";
import { getTomatoAlgaeState } from "../../lib/hydro/tomatoAlgaeSimulation";
import { getCorianderAlgaeState } from "../../lib/hydro/corianderAlgaeSimulation";
import { getBasilAlgaeState } from "../../lib/hydro/basilAlgaeSimulation";
import { getSpinachPumpFailureState } from "../../lib/hydro/spinachPumpFailureSimulation";
import { getTomatoPumpFailureState } from "../../lib/hydro/tomatoPumpFailureSimulation";
import { getCorianderPumpFailureState } from "../../lib/hydro/corianderPumpFailureSimulation";
import { getBasilPumpFailureState } from "../../lib/hydro/basilPumpFailureSimulation";
import { getSpinachBoltingState } from "../../lib/hydro/spinachBoltingSimulation";
import { getTomatoTipburnState } from "../../lib/hydro/tomatoTipburnSimulation";
import { getCorianderBoltingState } from "../../lib/hydro/corianderBoltingSimulation";
import { getBasilChillingState } from "../../lib/hydro/basilChillingSimulation";
import { getUnmonitoredState } from "../../lib/hydro/unmonitoredSimulation";
import { getPumpFailureState } from "../../lib/hydro/pumpFailureSimulation";
import { getTipburnState } from "../../lib/hydro/tipburnSimulation";
import { getStageTargetForDay, executeAutoDoseTelemetry } from "../../lib/hydro/autoDoser";
import { useTheme } from "../../components/ThemeProvider";

function hexToRgba(hex: string, alpha: number = 1): string {
  let c = hex.replace('#', '');
  if (c.length === 3) {
    c = c.split('').map((char) => char + char).join('');
  }
  const num = parseInt(c, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getPlantStateForScenario(scenario: string, crop: PlantType, age: number) {
  if (scenario === "Normal Growth") {
    if (crop === "Spinach") return getSpinachNormalGrowthState(age);
    if (crop === "Tomato") return getTomatoNormalGrowthState(age);
    if (crop === "Coriander") return getCorianderNormalGrowthState(age);
    if (crop === "Basil") return getBasilNormalGrowthState(age);
    return getNormalGrowthState(age);
  }
  if (scenario === "Algae Bloom") {
    if (crop === "Spinach") return getSpinachAlgaeState(age);
    if (crop === "Tomato") return getTomatoAlgaeState(age);
    if (crop === "Coriander") return getCorianderAlgaeState(age);
    if (crop === "Basil") return getBasilAlgaeState(age);
    return getAlgaeBloomState(age);
  }
  if (scenario.startsWith("Pump Failure")) {
    if (crop === "Spinach") return getSpinachPumpFailureState(age);
    if (crop === "Tomato") return getTomatoPumpFailureState(age);
    if (crop === "Coriander") return getCorianderPumpFailureState(age);
    if (crop === "Basil") return getBasilPumpFailureState(age);
    return getPumpFailureState(age);
  }
  if (scenario === "Tipburn Risk") {
    if (crop === "Spinach") return getSpinachBoltingState(age);
    if (crop === "Tomato") return getTomatoTipburnState(age);
    if (crop === "Coriander") return getCorianderBoltingState(age);
    if (crop === "Basil") return getBasilChillingState(age);
    return getTipburnState(age);
  }
  return getUnattendedDecayState(age);
}

const getBiometricsForAge = (age: number, crop: PlantType = "Lettuce") => {
  if (crop === "Spinach") {
    const s = getSpinachNormalGrowthState(age);
    return { leafCount: s.leafCount, rootLength: s.rootLength };
  }
  if (crop === "Tomato") {
    const t = getTomatoNormalGrowthState(age);
    return { leafCount: t.leafCount, rootLength: t.rootLength };
  }
  if (crop === "Coriander") {
    const c = getCorianderNormalGrowthState(age);
    return { leafCount: c.leafCount, rootLength: c.rootLength };
  }
  if (crop === "Basil") {
    const b = getBasilNormalGrowthState(age);
    return { leafCount: b.leafCount, rootLength: b.rootLength };
  }
  const norm = getNormalGrowthState(age);
  return { leafCount: norm.leafCount, rootLength: norm.rootLength };
};

const getTimelineProgressPercent = (age: number, crop: PlantType = "Lettuce"): number => {
  if (age <= 0) return 0;
  if (crop === "Tomato") {
    if (age <= 20) return (age / 20) * 25;
    if (age <= 45) return 25 + ((age - 20) / 25) * 25;
    if (age <= 75) return 50 + ((age - 45) / 30) * 25;
    if (age <= 120) return 75 + ((age - 75) / 45) * 25;
    return 100;
  }
  if (crop === "Spinach") {
    if (age <= 7) return (age / 7) * 25;
    if (age <= 15) return 25 + ((age - 7) / 8) * 25;
    if (age <= 35) return 50 + ((age - 15) / 20) * 25;
    if (age <= 70) return 75 + ((age - 35) / 35) * 25;
    return 100;
  }
  if (crop === "Coriander") {
    if (age <= 7) return (age / 7) * 25;
    if (age <= 16) return 25 + ((age - 7) / 9) * 25;
    if (age <= 29) return 50 + ((age - 16) / 13) * 25;
    if (age <= 45) return 75 + ((age - 29) / 16) * 25;
    return 100;
  }
  if (crop === "Basil") {
    if (age <= 6) return (age / 6) * 25;
    if (age <= 13) return 25 + ((age - 6) / 7) * 25;
    if (age <= 25) return 50 + ((age - 13) / 12) * 25;
    if (age <= 40) return 75 + ((age - 25) / 15) * 25;
    return 100;
  }
  if (age <= 5) return (age / 5) * 25;
  if (age <= 14) return 25 + ((age - 5) / 9) * 25;
  if (age <= 28) return 50 + ((age - 14) / 14) * 25;
  if (age <= 70) return 75 + ((age - 28) / 42) * 25;
  return 100;
};

export const getCropStageForAge = (crop: PlantType, age: number): string => {
  if (crop === "Tomato") {
    if (age < 20) return "Seedling";
    if (age < 45) return "Vegetative";
    if (age < 75) return "Flowering";
    return "Fruiting";
  }
  if (crop === "Spinach") {
    if (age < 7) return "Germination";
    if (age < 15) return "Seedling";
    if (age < 35) return "Vegetative";
    return "Harvest";
  }
  if (crop === "Coriander") {
    if (age < 7) return "Germination";
    if (age < 16) return "Seedling";
    if (age < 29) return "Vegetative";
    return "Harvest";
  }
  if (crop === "Basil") {
    if (age < 6) return "Germination";
    if (age < 13) return "Seedling";
    if (age < 25) return "Vegetative";
    return "Harvest";
  }
  if (age < 5) return "Germination";
  if (age < 14) return "Seedling";
  if (age < 28) return "Vegetative";
  return "Mature";
};

export default function Analytics() {
  const { theme } = useTheme();
  const isDark = theme !== "light";

  // Simulation States
  const [scenario, setScenario] = useState<string>("Normal Growth");
  const [activeStatusTab, setActiveStatusTab] = useState<"macro" | "micro" | "fertilizers" | "additives">("macro");
  const [_growthStage, setGrowthStage] = useState<string>("Germination");
  const [cropType, setCropType] = useState<PlantType>("Lettuce");
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [realTime, setRealTime] = useState<boolean>(true);
  const [warpFactor, setWarpFactor] = useState<number>(1);
  const [autoCorrect, setAutoCorrect] = useState<boolean>(false);
  const [simMinutes, setSimMinutes] = useState<number>(0);
  const [turbidity, setTurbidity] = useState<number>(4.2);
  const [tankVolume, setTankVolume] = useState<number>(50); // actual tank capacity in litres

  // Accumulators
  const [waterUptake, setWaterUptake] = useState<number>(1.0);
  const [nutrientsFed, setNutrientsFed] = useState<number>(0.0);

  // Core Environmental States
  const [environmentalStats, setEnvironmentalStats] = useState<LettuceEnvironmentalStats>({
    ledIntensity: 350,
    photoperiod: 16,
    pumpSpeed: 100,
    flowRate: 1.5,
    waterTemp: 21.0,
    airTemp: 23.0,
    humidity: 60,
    targetPH: 6.0,
    targetEC: 1.4,
    nutrientDoseAmount: 50,
  });

  // Detailed Macronutrient Solutes State (ppm)
  const [nutrients, setNutrients] = useState<NutrientSolution>({
    ...LETTUCE_REFERENCE_RECIPE,
  });

  // Reservoir States
  const [reservoir, setReservoir] = useState<ReservoirStats>({
    volume: 47.5,          // 95% of 50 L tank
    maxVolume: 50.0,
    ec: 1.4,
    tds: 900,
    pH: 6.00,
    nutrientPercentage: 100,
    waterConsumptionToday: 0.05,
    predictedRefillDays: 24,
    predictedNutrientRefillDays: 30,
  });

  // Biological Metrics States
  const [metrics, setMetrics] = useState<LettuceMetrics>({
    age: 0,
    stage: "Germination",
    height: 0.5,
    leafCount: 2,
    leafAreaIndex: 0.02,
    rootLength: 1.2,
    freshBiomass: 0.1,
    dryBiomass: 0.01,
    estimatedHarvestWeight: 185.0,
    health: 100.0,
    growthRate: 2.1,
    photosynthesisRate: 14.5,
    waterConsumption: 0.05,
    nutrientConsumption: 12.0,
  });



  // Simulation Timeline Log
  const [timeline, setTimeline] = useState<string[]>([
    "[00:00] Simulation initialized for Lettuce (Germination stage).",
    "[00:00] System checks: NFT pump active, LED arrays online.",
    "[00:00] Lactuca sativa physiology synchronized: current health 100%."
  ]);



  const timelineEndRef = useRef<HTMLDivElement>(null);
  const prevHourRef = useRef<number>(0);
  const lastRoutineLogRef = useRef<string>("");

  const renderStatusProgressBar = (
    value: number,
    max: number,
    label: string,
    unit: string,
    minLimit: number,
    target: number,
    maxLimit: number,
    hexColor: string,
  ) => {
    const isDeficient = value < minLimit;
    const isExcessive = value > maxLimit;
    const percent = Math.min(100, Math.max(0, (value / max) * 100));

    const baseColor = isDeficient ? "#f59e0b" : isExcessive ? "#ef4444" : hexColor || "#3b82f6";
    const glowColor = hexToRgba(baseColor, 0.85);
    const glowColorSoft = hexToRgba(baseColor, 0.45);
    const trackBg = isDark ? "#070810" : "#e2e8f0";
    const trackBorderColor = hexToRgba(baseColor, isDark ? 0.28 : 0.5);

    return (
      <div className="flex flex-col space-y-1.5 w-full" key={label}>
        {/* Header */}
        <div className={`flex justify-between items-baseline font-mono ${isDark ? "text-slate-300" : "text-slate-800"}`}>
          <div className="flex flex-col">
            <span className="text-[11px] font-black tracking-wide">{label}</span>
            <span className={`text-[8px] uppercase tracking-widest font-bold ${isDark ? "text-slate-600" : "text-slate-400"}`}>Current: ppm</span>
          </div>
          <span className={`text-sm font-black tabular-nums ${isDark ? "text-white" : "text-slate-900"}`}>
            {value} <span className="text-[10px] font-normal opacity-70">{unit}</span>
          </span>
        </div>

        {/* Volumetric Laser Conduit Track */}
        <div
          className="h-5 rounded-full relative border select-none"
          style={{
            overflow: "visible",
            backgroundColor: trackBg,
            borderColor: trackBorderColor,
            boxShadow: isDark
              ? "inset 0 2px 8px rgba(0,0,0,0.95), inset 0 -1px 2px rgba(0,0,0,0.6)"
              : "inset 0 2px 6px rgba(0,0,0,0.18)",
          }}
        >
          {/* Inner clip container — keeps fill inside track */}
          <div className="absolute inset-0 rounded-full overflow-hidden">
            {/* Core laser fill beam — teardrop gradient, smooth 400ms ease-out */}
            <div
              className={`absolute inset-y-0 left-0 rounded-full transition-[width] ease-out ${
                isDeficient || isExcessive ? "animate-pulse" : ""
              }`}
              style={{
                width: `${percent}%`,
                transitionDuration: "400ms",
                background: `linear-gradient(90deg,
                  ${hexToRgba(baseColor, isDark ? 0.08 : 0.15)} 0%,
                  ${hexToRgba(baseColor, isDark ? 0.35 : 0.55)} 18%,
                  ${hexToRgba(baseColor, isDark ? 0.72 : 0.88)} 55%,
                  ${baseColor} 100%)`,
                boxShadow: `0 0 20px ${glowColor}, 0 0 40px ${glowColorSoft}`,
              }}
            >
              {/* Animated plasma energy wave layer */}
              <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none">
                <svg
                  className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave"
                  viewBox="0 0 1200 32"
                  preserveAspectRatio="none"
                >
                  {/* Upper wave crest ripple */}
                  <path
                    d="M 0 16 Q 100 4, 200 16 T 400 16 T 600 16 T 800 16 T 1000 16 T 1200 16 L 1200 32 L 0 32 Z"
                    fill={isDark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.35)"}
                  />
                  {/* Bright focal horizon line */}
                  <path
                    d="M 0 16 Q 100 8, 200 16 T 400 16 T 600 16 T 800 16 T 1000 16 T 1200 16"
                    fill="none"
                    stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.9)"}
                    strokeWidth="1.5"
                  />
                  {/* Secondary deeper wave */}
                  <path
                    d="M 0 22 Q 150 14, 300 22 T 600 22 T 900 22 T 1200 22"
                    fill="none"
                    stroke={isDark ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.5)"}
                    strokeWidth="1"
                  />
                </svg>
              </div>

              {/* White-hot focal centerline */}
              <div
                className="absolute inset-x-0 top-1/2 -translate-y-1/2 pointer-events-none mix-blend-overlay"
                style={{ height: "30%" }}
              >
                <div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" />
              </div>
            </div>
          </div>
        </div>

        {/* Min / Target / Max footer labels */}
        <div className={`flex justify-between text-[9px] uppercase font-mono font-extrabold px-0.5 ${isDark ? "text-slate-600" : "text-slate-500"}`}>
          <span>Min: {minLimit}</span>
          <span>Target: {target}</span>
          <span>Max: {maxLimit}</span>
        </div>
      </div>
    );
  };

  // Auto-scroll timeline logs
  useEffect(() => {
    timelineEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [timeline]);

  // Clock Formatting (e.g. "08:14")
  const formattedClock = useMemo(() => {
    const hours = Math.floor(simMinutes / 60) % 24;
    const mins = simMinutes % 60;
    return `${hours.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}`;
  }, [simMinutes]);



  // Derive growthStage from metrics or fall back to the state value
  const growthStage = String(metrics.stage ?? _growthStage);

  // Map currentTurbidity to refer directly to turbidity state for seamless UI updates
  const currentTurbidity = turbidity;
  const plantAssessment = useMemo(() => {
    if (cropType === "Spinach") {
      const res = assessSpinachConditions(
        {
          airTemp: environmentalStats.airTemp,
          waterTemp: environmentalStats.waterTemp,
          humidity: environmentalStats.humidity,
          ledIntensity: environmentalStats.ledIntensity,
          photoperiod: environmentalStats.photoperiod,
        },
        { pH: reservoir.pH, ec: reservoir.ec },
      );
      return {
        solutionStrength: res.solutionStrength,
        growthFactor: res.growthFactor,
        qualityFactor: res.qualityFactor,
        antioxidantFactor: res.qualityFactor,
        recommendation: res.recommendation,
        mode: res.mode,
      };
    }
    if (cropType === "Tomato") {
      const pheno = growthStage === "Mature" ? "Fruiting" : growthStage === "Vegetative" ? "Vegetative" : "Seedling";
      const res = assessTomatoConditions(
        {
          airTemp: environmentalStats.airTemp,
          waterTemp: environmentalStats.waterTemp,
          humidity: environmentalStats.humidity,
          ledIntensity: environmentalStats.ledIntensity,
        },
        { pH: reservoir.pH, ec: reservoir.ec, ca: nutrients.calcium, k: nutrients.potassium },
        pheno as any,
      );
      return {
        solutionStrength: res.solutionStrength,
        growthFactor: res.growthFactor,
        qualityFactor: res.qualityFactor,
        antioxidantFactor: res.fruitSetEfficiency,
        recommendation: res.recommendation,
        mode: res.mode,
      };
    }
    return assessLettuceConditions(environmentalStats, reservoir);
  }, [cropType, environmentalStats, reservoir, nutrients, growthStage]);

  const lettuceAssessment = plantAssessment;



  // Active deficiencies evaluation
  const activeDeficiencies = useMemo(() => {
    if (autoCorrect || scenario === "Normal Growth") return [];
    const issues: string[] = [];
    if (nutrients.nitrogen   < 50) issues.push("Nitrogen Deficient");
    if (nutrients.nitrogen   > 220) issues.push("Nitrogen Toxic");
    if (nutrients.phosphorus < 10) issues.push("Phosphorus Deficient");
    if (nutrients.potassium  < 50) issues.push("Potassium Deficient");
    if (nutrients.calcium    < 30) issues.push("Calcium Deficient");
    if (nutrients.magnesium  < 10) issues.push("Magnesium Deficient");
    return issues;
  }, [nutrients, autoCorrect, scenario]);

  // Real-time concise simulation alerts for ControlsPanel slot
  const activeAlerts = useMemo(() => {
    const alerts: { id: string; type: "critical" | "warning" | "info"; message: string }[] = [];

    if (scenario === "Algae Bloom") {
      const age = metrics.age;
      if (age <= 4) {
        alerts.push({ id: "algae-phase1", type: "info", message: "Nominal: Incubation & Spore Activation (Days 0-4)" });
      } else if (age <= 10) {
        alerts.push({ id: "algae-phase2", type: "warning", message: "Warning: Exponential Algae Bloom (Days 5-10)" });
      } else if (age <= 18) {
        alerts.push({ id: "algae-phase3", type: "critical", message: "Critical: Root Choking & Lockout Crisis (Days 11-18)" });
      } else if (age <= 35) {
        alerts.push({ id: "algae-phase4", type: "critical", message: "Decay: Plant Necrosis & Algae Crash (Days 19-35)" });
      } else if (age <= 55) {
        alerts.push({ id: "algae-phase5", type: "critical", message: "Decomposition: Deep Microbial Decomposition (Days 36-55)" });
      } else {
        alerts.push({ id: "algae-phase6", type: "critical", message: "Stasis: System Desiccation & Chemical Stasis (Days 56-70)" });
      }

      if (reservoir.pH > 7.5) {
        alerts.push({ id: "fe-lockout-algae", type: "critical", message: "Severe Chlorosis / Iron Lockout" });
      }
      if ((reservoir.do ?? metrics.dissolvedOxygen ?? 8.0) < 3.0) {
        alerts.push({ id: "anoxia-algae", type: "critical", message: "Root Anoxia Warning" });
      }

      return alerts;
    }

    if (scenario === "Unattended System Decay (70 Days)") {
      const age = metrics.age;
      if (age <= 14) {
        alerts.push({ id: "decay-nominal", type: "info", message: "Nominal: System operating under initial baseline (Days 0-14)" });
      } else if (age <= 30) {
        alerts.push({ id: "decay-warning", type: "warning", message: "Warning: High Alkaline Drift & Iron Lockout" });
      } else if (age <= 50) {
        alerts.push({ id: "decay-critical", type: "critical", message: "Critical: Root Hypoxia & Submersible Pump Cavitation" });
      } else {
        alerts.push({ id: "decay-collapse", type: "critical", message: "System Collapse: Total Crop Loss" });
      }

      if (reservoir.pH > 7.2) {
        alerts.push({ id: "fe-lockout-alert", type: "warning", message: "ALERT: Micronutrient Lockout (Iron & Manganese precipitate out)" });
      }
      if (reservoir.volume <= 14.0) {
        alerts.push({ id: "pump-hazard-alert", type: "critical", message: "ALERT: Pump Sucking Air / Dry Run Hazard" });
      }

      return alerts;
    }

    // Reservoir pH
    if (reservoir.pH < 5.5) {
      alerts.push({ id: "ph-low", type: "critical", message: `pH low (${reservoir.pH.toFixed(2)} < 5.5)` });
    } else if (reservoir.pH > 6.5) {
      alerts.push({ id: "ph-high", type: "critical", message: `pH high (${reservoir.pH.toFixed(2)} > 6.5)` });
    }

    // Reservoir EC
    if (reservoir.ec < 1.0) {
      alerts.push({ id: "ec-low", type: "warning", message: `EC low (${reservoir.ec.toFixed(2)} < 1.0 mS/cm)` });
    } else if (reservoir.ec > 1.8) {
      alerts.push({ id: "ec-high", type: "warning", message: `EC high (${reservoir.ec.toFixed(2)} > 1.8 mS/cm)` });
    }

    // Reservoir Volume
    const volPercent = (reservoir.volume / reservoir.maxVolume) * 100;
    if (volPercent < 25) {
      alerts.push({ id: "vol-low", type: "critical", message: `Low Reservoir (${reservoir.volume.toFixed(1)}L / ${volPercent.toFixed(0)}%)` });
    }

    // Water Temp
    if (environmentalStats.waterTemp > 24) {
      alerts.push({ id: "wtemp-high", type: "warning", message: `Water temp high (${environmentalStats.waterTemp}°C)` });
    } else if (environmentalStats.waterTemp < 18) {
      alerts.push({ id: "wtemp-low", type: "warning", message: `Water temp low (${environmentalStats.waterTemp}°C)` });
    }

    // Air Temp
    if (environmentalStats.airTemp > 28) {
      alerts.push({ id: "atemp-high", type: "warning", message: `Air temp high (${environmentalStats.airTemp}°C)` });
    }

    // Humidity
    if (environmentalStats.humidity < 40) {
      alerts.push({ id: "hum-low", type: "warning", message: `Humidity low (${environmentalStats.humidity}%)` });
    } else if (environmentalStats.humidity > 80) {
      alerts.push({ id: "hum-high", type: "warning", message: `Humidity high (${environmentalStats.humidity}%)` });
    }

    // Nutrients
    if (nutrients.nitrogen < 100) alerts.push({ id: "n-low", type: "warning", message: `N low (${nutrients.nitrogen} ppm)` });
    if (nutrients.nitrogen > 200) alerts.push({ id: "n-high", type: "warning", message: `N high (${nutrients.nitrogen} ppm)` });
    if (nutrients.phosphorus < 20) alerts.push({ id: "p-low", type: "warning", message: `P low (${nutrients.phosphorus} ppm)` });
    if (nutrients.potassium < 150) alerts.push({ id: "k-low", type: "warning", message: `K low (${nutrients.potassium} ppm)` });
    if (nutrients.calcium < 60) alerts.push({ id: "ca-low", type: "critical", message: `Ca low (${nutrients.calcium} ppm)` });
    if (nutrients.magnesium < 15) alerts.push({ id: "mg-low", type: "warning", message: `Mg low (${nutrients.magnesium} ppm)` });
    if (nutrients.sulfur < 20) alerts.push({ id: "s-low", type: "warning", message: `S low (${nutrients.sulfur} ppm)` });

    return alerts;
  }, [reservoir, environmentalStats, nutrients, scenario, metrics.age]);



  // Handle Nutrient Sliders Change
  const handleNutrientChange = (key: keyof NutrientSolution, val: number) => {
    setNutrients((prev) => {
      const updated = { ...prev, [key]: val };
      
      // Compute total PPM (macronutrients + static micro elements)
      const totalPpm = Math.round(
        updated.nitrogen +
        updated.phosphorus +
        updated.potassium +
        updated.calcium +
        updated.magnesium +
        updated.sulfur +
        (updated.iron || 4.5) +
        (updated.manganese || 0.5) +
        (updated.boron || 0.5) +
        (updated.zinc || 0.05) +
        (updated.copper || 0.02) +
        (updated.molybdenum || 0.01)
      );

      // standard EC proxy calculation (TDS / 640)
      const nextEC = parseFloat((totalPpm / 640).toFixed(2));

      setReservoir((prevRes) => ({
        ...prevRes,
        ec: nextEC,
        tds: totalPpm,
      }));

      return updated;
    });
  };

  // Reset Nutrients Formula
  const handleResetNutrients = () => {
    const baseNutrients: NutrientSolution = { ...LETTUCE_REFERENCE_RECIPE };
    setNutrients(baseNutrients);
    setReservoir((prevRes) => ({
      ...prevRes,
      ec: 1.4,
      tds: 900,
    }));
    setTimeline((prev) => [
      ...prev,
      `[${formattedClock}] Nutrients reset: Restored the supplied study's reference recipe; reservoir remains at 3/4-strength (EC ~1.4 mS/cm).`
    ]);
  };

  // Reset all microclimate sliders, reservoir EC/pH, and nutrient solution recipe back to normal required plant baseline
  const handleResetNormalInputs = () => {
    setEnvironmentalStats({
      ledIntensity: 350,
      photoperiod: 16,
      pumpSpeed: 100,
      flowRate: 1.5,
      airTemp: 23.0,
      waterTemp: 21.0,
      humidity: 60,
      targetEC: 1.4,
      targetPH: 6.0,
      nutrientDoseAmount: 50,
    });
    setReservoir((prev) => ({
      ...prev,
      pH: 6.0,
      ec: 1.4,
      tds: 900,
    }));
    setTurbidity(4.2);
    setNutrients({ ...LETTUCE_REFERENCE_RECIPE });
    setScenario("Normal Growth");
    setTimeline((prev) => [
      ...prev,
      `[${formattedClock}] 🔄 Reset to Normal Inputs: Microclimate parameters, reservoir EC/pH, and nutrient recipe restored to optimal required plant baseline.`
    ]);
  };

  // Handle Scenario Change
  // Handle Scenario Change
  const handleScenarioChange = (newScen: string) => {
    setScenario(newScen);
    const clockLabel = formattedClock;

    if (newScen === "Unattended System Decay (70 Days)" || newScen.toLowerCase().includes("unmonitored")) {
      const initUnmonitored = getUnmonitoredState(0);
      setTankVolume(50.0);
      setAutoCorrect(false);
      setEnvironmentalStats((prev) => ({
        ...prev,
        waterTemp: initUnmonitored.waterTemp,
        airTemp: initUnmonitored.airTemp,
        humidity: initUnmonitored.humidity,
        ledIntensity: initUnmonitored.ledIntensity,
        photoperiod: 16,
        flowRate: 1.5,
        pumpSpeed: 100,
      }));
      setReservoir((prev) => ({
        ...prev,
        volume: initUnmonitored.waterVol,
        maxVolume: 50.0,
        pH: initUnmonitored.pH,
        ec: initUnmonitored.ec,
        tds: initUnmonitored.tds,
        do: initUnmonitored.doVal,
      }));
      setNutrients((prev) => ({
        ...prev,
        nitrogen: initUnmonitored.n,
        phosphorus: initUnmonitored.p,
        potassium: initUnmonitored.k,
        calcium: initUnmonitored.ca,
        magnesium: initUnmonitored.mg,
        sulfur: initUnmonitored.s,
        iron: initUnmonitored.fe,
      }));
      setMetrics((prev) => ({
        ...prev,
        age: 0,
        stage: "Germination",
        health: 100,
        height: initUnmonitored.height,
        leafCount: initUnmonitored.leafCount,
        rootLength: initUnmonitored.rootLength,
        freshBiomass: initUnmonitored.freshBiomass,
        dissolvedOxygen: initUnmonitored.doVal,
        pythiumRootRot: false,
        feAvailability: initUnmonitored.fe,
        phaseName: initUnmonitored.phaseName,
      }));
      setSimMinutes(0);
      setTimeline((prev) => [
        ...prev,
        `[${clockLabel}] SCENARIO LOADED: ${cropType} — Unmonitored System (28 Days + 70-day desiccation). Auto-correct disabled.`
      ]);
      return;
    }

    const st = getPlantStateForScenario(newScen, cropType, 0);
    const initialStage = (st.stage as string) || getCropStageForAge(cropType, 0);
    setGrowthStage(initialStage);
    setMetrics((prev) => ({
      ...prev,
      age: 0,
      stage: initialStage as any,
      health: st.health,
      height: st.height,
      leafCount: st.leafCount,
      rootLength: st.rootLength,
      freshBiomass: st.freshBiomass,
      dissolvedOxygen: (st as any).doVal ?? (st as any).do ?? 8.0,
      growthRate: (st as any).growthRate ?? 2.0,
      phaseName: st.phaseName,
      ...(newScen === "Tipburn Risk" ? { tipburnSeverity: (st as any).tipburnSeverity ?? (st as any).boltingSeverity ?? 0 } : {}),
      ...(newScen === "Algae Bloom" ? { growthPotential: (st as any).growthPotential } : {}),
      ...(newScen.startsWith("Pump Failure") ? { failureStage: (st as any).failureStage } : {}),
    }));

    setReservoir((prev) => ({
      ...prev,
      volume: (st as any).waterVol ?? 50.0,
      maxVolume: 50.0,
      pH: (st as any).pH ?? prev.pH,
      ec: (st as any).ec ?? prev.ec,
      tds: (st as any).tds ?? prev.tds,
      do: (st as any).doVal ?? (st as any).do ?? 8.0,
    }));

    setEnvironmentalStats((prev) => ({
      ...prev,
      waterTemp: (st as any).waterTemp ?? prev.waterTemp,
      airTemp: (st as any).airTemp ?? prev.airTemp,
      humidity: (st as any).humidity ?? prev.humidity,
      ledIntensity: (st as any).ledIntensity ?? prev.ledIntensity,
      flowRate: (st as any).flowRate !== undefined ? (st as any).flowRate : 1.5,
      pumpSpeed: (st as any).pumpSpeed !== undefined ? (st as any).pumpSpeed : 100,
    }));

    setTurbidity((st as any).turbidity ?? 4.2);
    setSimMinutes(0);
    setTimeline((prev) => [
      ...prev,
      `[${clockLabel}] Scenario changed: ${cropType} — ${newScen} loaded (Day 0). Physiology synchronized.`
    ]);
  };

  // Handle Growth Stage Change
  const handleStageChange = (stage: string) => {
    setGrowthStage(stage);
    let targetAge = 0;
    if (cropType === "Tomato") {
      if (stage === "Seedling") targetAge = 0;
      else if (stage === "Vegetative") targetAge = 20;
      else if (stage === "Flowering") targetAge = 45;
      else if (stage === "Fruiting" || stage === "Mature") targetAge = 75;
    } else if (cropType === "Spinach") {
      if (stage === "Germination") targetAge = 0;
      else if (stage === "Seedling") targetAge = 7;
      else if (stage === "Vegetative") targetAge = 15;
      else if (stage === "Harvest" || stage === "Mature") targetAge = 35;
    } else if (cropType === "Coriander") {
      if (stage === "Germination") targetAge = 0;
      else if (stage === "Seedling") targetAge = 7;
      else if (stage === "Vegetative") targetAge = 16;
      else if (stage === "Harvest" || stage === "Mature") targetAge = 29;
    } else if (cropType === "Basil") {
      if (stage === "Germination") targetAge = 0;
      else if (stage === "Seedling") targetAge = 6;
      else if (stage === "Vegetative") targetAge = 13;
      else if (stage === "Harvest" || stage === "Mature") targetAge = 25;
    } else {
      if (stage === "Germination") targetAge = 0;
      else if (stage === "Seedling") targetAge = 5;
      else if (stage === "Vegetative") targetAge = 14;
      else if (stage === "Mature" || stage === "Harvest") targetAge = 28;
    }

    handleAgeChange(targetAge);
  };

  // Handle Plant Age Change (Direct Day Interpolation)
  const handleAgeChange = (newAge: number) => {
    if (scenario === "Unattended System Decay (70 Days)" || scenario.toLowerCase().includes("unmonitored")) {
      const uState = getUnmonitoredState(newAge);
      const safeStage: "Germination" | "Seedling" | "Vegetative" | "Mature" =
        uState.stage === "Germination" ? "Germination"
        : uState.stage === "Seedling" ? "Seedling"
        : uState.stage === "Vegetative" ? "Vegetative"
        : "Mature";
      setGrowthStage(safeStage);
      setMetrics((prev) => ({
        ...prev,
        age: uState.t,
        stage: uState.stage,
        health: uState.health,
        height: uState.height,
        leafCount: uState.leafCount,
        rootLength: uState.rootLength,
        freshBiomass: uState.freshBiomass,
        dissolvedOxygen: uState.doVal,
        growthRate: uState.growthRate,
        pythiumRootRot: uState.pythiumRootRot,
        feAvailability: uState.fe,
        phaseName: uState.phaseName,
      }));
      setReservoir((prev) => ({
        ...prev,
        volume: uState.waterVol,
        maxVolume: 50.0,
        pH: uState.pH,
        ec: uState.ec,
        tds: uState.tds,
        do: uState.doVal,
      }));
      setEnvironmentalStats((prev) => ({
        ...prev,
        waterTemp: uState.waterTemp,
        airTemp: uState.airTemp,
        humidity: uState.humidity,
        ledIntensity: uState.ledIntensity,
      }));
      setNutrients((prev) => ({
        ...prev,
        nitrogen: uState.n,
        phosphorus: uState.p,
        potassium: uState.k,
        calcium: uState.ca,
        magnesium: uState.mg,
        sulfur: uState.s,
        iron: uState.fe,
      }));
      setSimMinutes(Math.round(newAge * 1440));
      const clockLabel = formattedClock;
      setTimeline((prev) => [
        ...prev,
        `[${clockLabel}] Time Jump: ${cropType} (Unmonitored) updated to Day ${newAge.toFixed(1)} (${uState.phaseName}). Dynamics synchronized.`
      ]);
      return;
    }

    const st = getPlantStateForScenario(scenario, cropType, newAge);
    const resolvedStage = (st.stage as string) || getCropStageForAge(cropType, newAge);
    const bio = getBiometricsForAge(st.t, cropType);
    setGrowthStage(resolvedStage);
    setMetrics((prev) => ({
      ...prev,
      age: st.t,
      stage: resolvedStage as any,
      health: st.health,
      height: st.height,
      leafCount: st.leafCount ?? bio.leafCount,
      rootLength: st.rootLength ?? bio.rootLength,
      freshBiomass: st.freshBiomass,
      dissolvedOxygen: (st as any).doVal ?? (st as any).do ?? 8.0,
      growthRate: (st as any).growthRate ?? 1.5,
      phaseName: st.phaseName,
      ...(scenario === "Tipburn Risk" ? { tipburnSeverity: (st as any).tipburnSeverity ?? (st as any).boltingSeverity ?? 0 } : {}),
      ...(scenario === "Algae Bloom" ? { growthPotential: (st as any).growthPotential, feAvailability: (st as any).fe } : {}),
      ...(scenario.startsWith("Pump Failure") ? { failureStage: (st as any).failureStage } : {}),
    }));

    setReservoir((prev) => ({
      ...prev,
      volume: (st as any).waterVol ?? 50.0,
      pH: (st as any).pH ?? prev.pH,
      ec: (st as any).ec ?? prev.ec,
      tds: (st as any).tds ?? prev.tds,
      do: (st as any).doVal ?? (st as any).do ?? prev.do,
    }));

    setEnvironmentalStats((prev) => ({
      ...prev,
      waterTemp: (st as any).waterTemp ?? prev.waterTemp,
      airTemp: (st as any).airTemp ?? prev.airTemp,
      ...((st as any).humidity ? { humidity: (st as any).humidity } : {}),
      ...((st as any).ledIntensity ? { ledIntensity: (st as any).ledIntensity } : {}),
      ...((st as any).pumpSpeed !== undefined ? { pumpSpeed: (st as any).pumpSpeed } : {}),
      ...((st as any).flowRate !== undefined ? { flowRate: (st as any).flowRate } : {}),
    }));

    if ((st as any).turbidity !== undefined) {
      setTurbidity((st as any).turbidity);
    }

    if ((st as any).n !== undefined) {
      setNutrients((prev) => ({
        ...prev,
        nitrogen: (st as any).n,
        phosphorus: (st as any).p,
        potassium: (st as any).k,
        calcium: (st as any).ca,
        magnesium: (st as any).mg,
        sulfur: (st as any).s,
        iron: (st as any).fe ?? (st as any).feAvailability ?? prev.iron,
      }));
    }

    setSimMinutes(Math.round(newAge * 1440));
    const clockLabel = formattedClock;
    setTimeline((prev) => [
      ...prev,
      `[${clockLabel}] Time Jump: ${cropType} (${scenario}) updated to Day ${newAge.toFixed(1)} (${st.phaseName}). Physiology synchronized.`
    ]);
  };

  // Handle Crop Variety Change
  const handleCropChange = (crop: PlantType) => {
    setCropType(crop);
    setSimMinutes(0); // Reset simulation to Day 0 for new plant
    const clockLabel = formattedClock;
    setTimeline((prev) => [...prev, `[${clockLabel}] 🌱 Crop switched to: ${crop}. Simulation reset to Day 0.`]);

    // Auto-adjust environmental and nutrient targets per crop botanical requirements
    let targetEC = 1.4;
    let targetPH = 6.0;
    let ledIntensity = 350;
    let waterTemp = 21.0;
    let airTemp = 23.0;
    let humidity = 60;
    let flowRate = 1.5;

    if (crop === "Spinach") {
      // Spinach: cooler temps, shorter photoperiod, higher EC at maturity, pH slightly higher
      targetEC = 1.8;
      targetPH = 6.2;
      ledIntensity = 200;    // Lower PPFD — spinach prefers 150–250 µmol/m²/s
      waterTemp = 19.0;      // Cool root zone — spinach sensitive to heat (>22°C = bolt risk)
      airTemp = 20.0;
      humidity = 75;
      flowRate = 1.5;
      setNutrients({ ...(SPINACH_REFERENCE_RECIPE as unknown as NutrientSolution) });
    } else if (crop === "Tomato") {
      // Tomato: warmer, high light, much higher EC during fruiting, heavier flow
      targetEC = 2.2;
      targetPH = 5.9;
      ledIntensity = 400;    // High PPFD — tomatoes need 350–500+ µmol/m²/s
      waterTemp = 20.5;
      airTemp = 24.0;
      humidity = 65;
      flowRate = 1.8;        // Higher flow for large biomass / fruit load
      setNutrients({ ...(TOMATO_REFERENCE_RECIPE as unknown as NutrientSolution) });
    } else if (crop === "Coriander") {
      // Coriander: cool root zone to avoid premature bolting, moderate EC, slightly higher pH
      targetEC = 1.5;
      targetPH = 6.5;
      ledIntensity = 240;
      waterTemp = 18.5;      // Water temp > 22°C triggers bolting
      airTemp = 20.0;
      humidity = 65;
      flowRate = 1.4;
      setNutrients({ ...(CORIANDER_REFERENCE_RECIPE as unknown as NutrientSolution) });
    } else if (crop === "Basil") {
      // Basil: warm root zone (chilling shock < 16°C), lower EC, higher Mg, bright light
      targetEC = 1.4;
      targetPH = 6.1;
      ledIntensity = 320;
      waterTemp = 23.0;      // Warm-loving herb
      airTemp = 25.0;
      humidity = 65;
      flowRate = 1.5;
      setNutrients({ ...(BASIL_REFERENCE_RECIPE as unknown as NutrientSolution) });
    } else {
      // Lettuce defaults
      targetEC = 1.4;
      targetPH = 6.0;
      ledIntensity = 350;
      waterTemp = 21.0;
      airTemp = 23.0;
      humidity = 60;
      flowRate = 1.5;
      setNutrients({ ...LETTUCE_REFERENCE_RECIPE });
    }

    setEnvironmentalStats((prev) => ({
      ...prev,
      targetEC,
      targetPH,
      ledIntensity,
      waterTemp,
      airTemp,
      humidity,
      flowRate,
    }));

    // Immediately re-sync scenario metrics at Day 0 for the selected plant species
    const st = getPlantStateForScenario(scenario, crop, 0);
    const initialStage = getCropStageForAge(crop, 0);
    setGrowthStage(initialStage);
    setMetrics((prev) => ({
      ...prev,
      age: 0,
      stage: initialStage as any,
      health: st.health,
      height: st.height,
      leafCount: st.leafCount,
      rootLength: st.rootLength,
      freshBiomass: st.freshBiomass,
      dissolvedOxygen: (st as any).doVal ?? (st as any).do ?? 8.0,
      growthRate: (st as any).growthRate ?? 2.0,
      phaseName: st.phaseName,
      ...(scenario === "Tipburn Risk" ? { tipburnSeverity: 0 } : {}),
      ...(scenario === "Algae Bloom" ? { growthPotential: 1.0 } : {}),
      ...(scenario.startsWith("Pump Failure") ? { failureStage: 1 } : {}),
    }));
  };

  // Manual dosing (Tuning tool)
  const handleManualDose = () => {
    const clockLabel = formattedClock;
    setReservoir((prev) => {
      const nextEC = parseFloat(Math.min(3.0, prev.ec + 0.15).toFixed(2));
      return {
        ...prev,
        ec: nextEC,
        tds: Math.round(nextEC * 640),
      };
    });
    setNutrientsFed((f) => f + 1.2);
    setTimeline((prev) => [
      ...prev,
      `[${clockLabel}] Manual dosing: Injected 50 mL concentrated macronutrients. EC increased by +0.15 mS/cm.`
    ]);
  };

  // Manual water refill
  const handleManualRefill = () => {
    const clockLabel = formattedClock;
    setReservoir((prev) => ({
      ...prev,
      volume: 95.0,
    }));
    setTimeline((prev) => [
      ...prev,
      `[${clockLabel}] Reservoir top-off: Replenished water level back to 95.0 Liters.`
    ]);
  };

  // Reset Simulation back to Day 0 for the current active scenario
  const handleReset = () => {
    setSimMinutes(0);
    setWaterUptake(1.0);
    setNutrientsFed(0.0);
    prevHourRef.current = 0;
    lastRoutineLogRef.current = "";
    
    // Synchronize Day 0 state for current active scenario
    handleAgeChange(0);

    const clockLabel = formattedClock;
    setTimeline((prev) => [
      ...prev,
      `[${clockLabel}] 🔄 Simulation reset to Day 0. Active scenario (${scenario}) retained.`
    ]);
  };

  // Interactive Harvest Event
  const handleHarvest = () => {
    const clockLabel = formattedClock;
    const finalWeight = metrics.freshBiomass;
    setTimeline((prev) => [
      ...prev,
      `[${clockLabel}] ✂️ HARVEST EVENT: Harvested delicious Green Coral ${cropType}! Fresh weight yield: ${finalWeight.toFixed(1)}g.`,
      `[${clockLabel}] Re-seeding new crops in NFT channels...`
    ]);
    handleStageChange(cropType === "Tomato" ? "Seedling" : "Germination");
  };

  // Instantaneous Fast Growth Time Warp Jump
  const handleTimeJump = useCallback((hours: number) => {
    const clockLabel = formattedClock;

    if (scenario === "Unattended System Decay (70 Days)") {
      setSimMinutes((prevMinutes) => {
        const nextMinutes = prevMinutes + hours * 60;
        const prevAge = prevMinutes / 1440;
        const nextAge = parseFloat((nextMinutes / 1440).toFixed(2));
        const decayState = getUnattendedDecayState(nextAge);

        const milestones = [
          { day: 15, log: "[Day 15.0] Milestone: Rapid Vegetative Growth & Alkaline Drift initialized. Nitrate uptake releasing OH- (pH rising to 7.20)." },
          { day: 23, log: "[Day 23.0] Milestone: Critical Lockout & Salt Spike. Micronutrients precipitated; tipburn marginal leaf necrosis starting." },
          { day: 35, log: "[Day 35.0] Milestone: Anoxia & Pythium Root Rot outbreak. DO dropped to < 4.0 mg/L. Roots brown, slimy, disintegrating." },
          { day: 48, log: "[Day 48.0] Milestone: Submersible pump level breach (Vol <= 14.0 L). Pump flow 0.0 L/min. Channels desiccating." },
          { day: 55, log: "[Day 55.0] Milestone: System Collapse & Liquefaction. Crop biomass decomposed into stagnant organic rot acids." },
        ];

        const newMilestoneLogs: string[] = [];
        milestones.forEach((m) => {
          if (prevAge < m.day && nextAge >= m.day) {
            newMilestoneLogs.push(m.log);
          }
        });

        setMetrics((prev) => ({
          ...prev,
          age: decayState.t,
          stage: decayState.stage,
          health: decayState.health,
          height: decayState.height,
          leafCount: decayState.leafCount,
          rootLength: decayState.rootLength,
          freshBiomass: decayState.freshBiomass,
          dissolvedOxygen: decayState.doVal,
          rootHealthIndex: decayState.rootHealthIndex,
          pythiumRootRot: decayState.pythiumRootRot,
          feAvailability: decayState.feAvailability,
          phaseName: decayState.phaseName,
        }));

        setReservoir((prev) => ({
          ...prev,
          volume: decayState.waterVol,
          maxVolume: 50.0,
          pH: decayState.pH,
          ec: decayState.ec,
          tds: decayState.tds,
          do: decayState.doVal,
        }));

        setEnvironmentalStats((prev) => ({
          ...prev,
          pumpSpeed: decayState.pumpSpeed,
          flowRate: decayState.pumpFlow,
          waterTemp: decayState.waterTemp,
          airTemp: decayState.airTemp,
          humidity: decayState.humidity,
        }));

        setNutrients((prev) => ({
          ...prev,
          nitrogen: decayState.n,
          phosphorus: decayState.p,
          potassium: decayState.k,
          calcium: decayState.ca,
          magnesium: decayState.mg,
          sulfur: decayState.s,
          iron: decayState.feAvailability,
          manganese: decayState.mnAvailability,
        }));

        setTimeline((prevLogs) => [
          ...prevLogs,
          `[${clockLabel}] ⚡ TIME WARP: Advanced simulation by ${hours} Hours (+${hours * 60} mins). Crop age: Day ${decayState.t.toFixed(1)} (${decayState.phaseName}).`,
          ...newMilestoneLogs,
        ]);

        return nextMinutes;
      });
      return;
    }

    if (scenario === "Algae Bloom") {
      setSimMinutes((prevMinutes) => {
        const nextMinutes = prevMinutes + hours * 60;
        const prevAge = prevMinutes / 1440;
        const nextAge = parseFloat((nextMinutes / 1440).toFixed(2));
        const algaeState = getAlgaeBloomState(nextAge);

        const milestones = [
          { day: 8.8, log: "[Day 8.8] WARNING: pH exceeded 7.5. Iron lockout initiated." },
          { day: 9.7, log: "[Day 9.7] CRITICAL: Nighttime DO dropped below 3.0 mg/L. Root respiration halted." },
          { day: 11.0, log: "[Day 11.0] Milestone: Root Choking & Lockout Crisis initialized. Algae density maxed. Growth potential collapsed to 0%." },
          { day: 19.0, log: "[Day 19.0] Milestone: Plant Necrosis & Algae Crash. Roots black and slimy, tissue liquefaction initiated." },
          { day: 36.0, log: "[Day 36.0] Milestone: Deep Microbial Decomposition. Total anoxia reached." },
          { day: 56.0, log: "[Day 56.0] Milestone: System Desiccation & Chemical Stasis. Reservoir mud/sludge stasis reached." },
        ];

        const newMilestoneLogs: string[] = [];
        milestones.forEach((m) => {
          if (prevAge < m.day && nextAge >= m.day) {
            newMilestoneLogs.push(m.log);
          }
        });

        const bio = getBiometricsForAge(algaeState.t);
        setMetrics((prev) => ({
          ...prev,
          age: algaeState.t,
          stage: algaeState.stage,
          health: algaeState.health,
          freshBiomass: algaeState.freshBiomass,
          dissolvedOxygen: algaeState.doVal,
          feAvailability: algaeState.fe,
          growthPotential: algaeState.growthPotential,
          phaseName: algaeState.phaseName,
          leafCount: bio.leafCount,
          rootLength: bio.rootLength,
        }));

        setReservoir((prev) => ({
          ...prev,
          volume: algaeState.waterVol,
          pH: algaeState.pH,
          ec: algaeState.ec,
          tds: algaeState.tds,
          do: algaeState.doVal,
        }));

        setEnvironmentalStats((prev) => ({
          ...prev,
          waterTemp: algaeState.waterTemp,
          airTemp: algaeState.airTemp,
        }));

        setTurbidity(algaeState.turbidity);

        setNutrients((prev) => ({
          ...prev,
          nitrogen: algaeState.n,
          phosphorus: algaeState.p,
          potassium: algaeState.k,
          calcium: algaeState.ca,
          magnesium: algaeState.mg,
          sulfur: algaeState.s,
          iron: algaeState.fe,
        }));

        setTimeline((prevLogs) => [
          ...prevLogs,
          `[${clockLabel}] ⚡ TIME WARP: Advanced Algae Bloom simulation by ${hours} Hours (+${hours * 60} mins). Crop age: Day ${algaeState.t.toFixed(1)} (${algaeState.phaseName}).`,
          ...newMilestoneLogs,
        ]);

        return nextMinutes;
      });
      return;
    }
    
    setSimMinutes((prevMinutes) => {
      let currentMinutes = prevMinutes;
      let tempMetrics = { ...metrics };
      let tempReservoir = { ...reservoir };
      let tempTurbidity = turbidity;
      let tempWaterUptake = waterUptake;
      let tempNutrientsFed = nutrientsFed;
      const newTimelineLogs: string[] = [];

      for (let step = 1; step <= hours; step++) {
        currentMinutes += 60;

        // 1. Hourly Biology Update
        let nextHealth = tempMetrics.health;
        let healthDelta = 0.5;
        const nextAge = tempMetrics.age + 1 / 24;

        if (nextAge > 70) {
          healthDelta -= (nextAge - 70) * 0.15;
        }

        if (scenario === "Pump Failure") {
          healthDelta -= 3.5;
        }

        // Direct Air Temp stress
        if (environmentalStats.airTemp > 30) {
          healthDelta -= (environmentalStats.airTemp - 30) * 0.25;
        } else if (environmentalStats.airTemp < 15) {
          healthDelta -= (15 - environmentalStats.airTemp) * 0.15;
        }

        // Direct Water Temp stress
        if (environmentalStats.waterTemp > 24) {
          healthDelta -= (environmentalStats.waterTemp - 24) * 0.35;
        } else if (environmentalStats.waterTemp < 15) {
          healthDelta -= (15 - environmentalStats.waterTemp) * 0.15;
        }

        // Direct pH stress
        if (tempReservoir.pH < 4.5 || tempReservoir.pH > 8.0) {
          healthDelta -= 2.0;
        } else if (tempReservoir.pH < 5.5 || tempReservoir.pH > 6.5) {
          healthDelta -= 0.3;
        }

        // Direct EC/TDS stress
        if (tempReservoir.ec < 0.6) {
          healthDelta -= (0.6 - tempReservoir.ec) * 1.5;
        } else if (tempReservoir.ec > 2.4) {
          healthDelta -= (tempReservoir.ec - 2.4) * 1.0;
        }

        // Direct Turbidity stress
        if (tempTurbidity > 7.0) {
          healthDelta -= (tempTurbidity - 7.0) * 0.25;
        }

        // Direct Light stress
        if (environmentalStats.ledIntensity > 320) {
          healthDelta -= (environmentalStats.ledIntensity - 320) * 0.01;
        }

        // Unmonitored drift stress penalties when Auto Dosing is OFF
        let unmonitoredStressPenalty = 0;
        if (!autoCorrect) {
          // pH Stress & Alkaline Nutrient Lockout (Iron/Manganese precipitate at pH > 6.5)
          if (tempReservoir.pH > 8.5) {
            unmonitoredStressPenalty += 2.8; // Severe alkaline lockout (e.g. pH 9.50)
          } else if (tempReservoir.pH > 7.2) {
            unmonitoredStressPenalty += 1.5;
          } else if (tempReservoir.pH > 6.5) {
            unmonitoredStressPenalty += 0.6;
          } else if (tempReservoir.pH < 5.0) {
            unmonitoredStressPenalty += 1.5;
          }

          // Water Level & Low Reservoir Stress
          if (tempReservoir.volume <= 12.0) {
            unmonitoredStressPenalty += 2.0; // Severe water depletion
          } else if (tempReservoir.volume <= 20.0) {
            unmonitoredStressPenalty += 1.0;
          }

          // EC / TDS Out of Target Range
          if (tempReservoir.ec < 0.6) {
            unmonitoredStressPenalty += 1.0;
          } else if (tempReservoir.ec > 2.2) {
            unmonitoredStressPenalty += 1.2;
          }

          // Macronutrient Deficiencies
          if (nutrients.nitrogen < 50) unmonitoredStressPenalty += 0.8;
          if (nutrients.calcium < 30) unmonitoredStressPenalty += 1.2;
          if (nutrients.potassium < 50) unmonitoredStressPenalty += 0.6;
          if (nutrients.magnesium < 10) unmonitoredStressPenalty += 0.4;
        }

        const isPumpFailed = environmentalStats.flowRate === 0 || scenario.startsWith("Pump Failure");

        if (isPumpFailed) {
          // Pump failure total flow cutoff: zero nutrient delivery causes rapid desiccation decay
          nextHealth = Math.max(0, nextHealth - 14.2);
        } else if (nextAge > 70) {
          const senescenceDecay = (nextAge - 70) * 3.8;
          nextHealth = Math.max(0, 100.0 - senescenceDecay);
        } else if (autoCorrect) {
          nextHealth = 100.0;
        } else {
          // When Auto-Dosing is OFF, apply unmonitored stress penalty
          nextHealth = Math.max(0, Math.min(100.0, nextHealth - unmonitoredStressPenalty));
        }

        // Milestone log when crossing Day 70 threshold
        if (tempMetrics.age <= 70 && nextAge > 70) {
          newTimelineLogs.push("[Day 70.0] 🥀 Senescence Threshold Reached: Crop surpassed maximum 70-day harvest window in Normal Growth. Natural tissue senescence and over-mature leaf decay initiated.");
        }

        let growthMultiplier = isPumpFailed ? 0 : (nextHealth / 100);
        if (!isPumpFailed) {
          growthMultiplier *= lettuceAssessment.growthFactor * 1.2;

          if (environmentalStats.airTemp > 28) {
            growthMultiplier *= Math.max(0.2, 1 - (environmentalStats.airTemp - 28) * 0.05);
          }
        }

        const sizeInc = 0.05 * growthMultiplier;
        const nextStage = getCropStageForAge(cropType, nextAge);
        const { leafCount, rootLength } = getBiometricsForAge(nextAge);

        tempMetrics = {
          ...tempMetrics,
          health: parseFloat(nextHealth.toFixed(1)),
          height: parseFloat((tempMetrics.height + sizeInc * 1.5).toFixed(1)),
          freshBiomass: parseFloat((tempMetrics.freshBiomass + sizeInc * 8.5).toFixed(1)),
          age: parseFloat(nextAge.toFixed(2)),
          stage: nextStage as any,
          leafCount,
          rootLength: parseFloat(rootLength.toFixed(1)),
        };

        // 2. Hourly Turbidity Update
        if (scenario === "Algae Bloom") {
          tempTurbidity = Math.min(15.0, tempTurbidity + 0.4);
        }

        // 3. Hourly Reservoir Update
        const cropWaterAbsorption = scenario === "Tipburn Risk" ? 0.35 : 0.15;
        let nextVol = Math.max(10.0, tempReservoir.volume - cropWaterAbsorption);
        tempWaterUptake += cropWaterAbsorption;

        let nextPH = tempReservoir.pH + 0.03;
        let nextEC = tempReservoir.ec;

        if (scenario === "Algae Bloom") {
          nextEC = Math.max(0.5, nextEC - 0.02);
        }

        if (autoCorrect) {
          const stageTarget = getStageTargetForDay(nextAge);
          
          // 1. pH Auto-Dose
          if (nextPH > stageTarget.maxPH) {
            newTimelineLogs.push(`[Auto-Dose] pH Exceeded Target (${nextPH.toFixed(2)} > ${stageTarget.maxPH.toFixed(1)}). Injected pH Down (Phosphoric Acid) -> Restored to pH ${stageTarget.targetPH.toFixed(1)}.`);
            nextPH = stageTarget.targetPH;
          } else if (nextPH < stageTarget.minPH) {
            newTimelineLogs.push(`[Auto-Dose] pH Dropped Below Target (${nextPH.toFixed(2)} < ${stageTarget.minPH.toFixed(1)}). Injected pH Up (KOH) -> Restored to pH ${stageTarget.targetPH.toFixed(1)}.`);
            nextPH = stageTarget.targetPH;
          }

          // 2. EC / PPM Auto-Dose & RO Dilution
          if (nextEC > stageTarget.targetEC + 0.1) {
            newTimelineLogs.push(`[Auto-Dose] EC Spike (${nextEC.toFixed(2)} mS/cm > ${stageTarget.targetEC.toFixed(1)} target). Triggered RO Fresh Water Dilution -> Restored to ${stageTarget.totalPPM} PPM (${stageTarget.targetEC} mS/cm).`);
            nextEC = stageTarget.targetEC;
          } else if (nextEC < stageTarget.targetEC - 0.1) {
            tempNutrientsFed += 0.8;
            newTimelineLogs.push(`[Auto-Dose] EC Deficit (${nextEC.toFixed(2)} mS/cm < ${stageTarget.targetEC.toFixed(1)} target). Dosed Stock Part A & Part B -> Restored to ${stageTarget.totalPPM} PPM (${stageTarget.targetEC} mS/cm).`);
            nextEC = stageTarget.targetEC;
          }

          // 3. Water Refill
          if (nextVol < 40.0) {
            nextVol = 50.0;
            newTimelineLogs.push(`[Auto-Refill] Reservoir level low (${nextVol.toFixed(1)} L). Automatically topped off RO water to 50.0 L.`);
          }

          // 4. Dissolved Oxygen & Nutrient Concentration Auto-Correction
          setReservoir((prev) => ({ ...prev, do: stageTarget.do }));
          setNutrients({
            nitrogen: stageTarget.n,
            phosphorus: stageTarget.p,
            potassium: stageTarget.k,
            calcium: stageTarget.ca,
            magnesium: stageTarget.mg,
            sulfur: 32,
            iron: stageTarget.micros * 0.5,
            manganese: stageTarget.micros * 0.2,
            zinc: stageTarget.micros * 0.1,
            boron: stageTarget.micros * 0.1,
            copper: 0.023,
            molybdenum: 0.024,
            chlorine: 4.9,
            calciumNitrate: 22.7,
            potassiumNitrate: 11.9,
            monoammoniumPhosphate: 3.0,
            epsomSalts: 6.5,
            ironChelate: 1.0,
            traceMicronutrientBlend: 0.5,
            phosphoricAcid: 5.3,
            nitricAcid: 4.0,
            potassiumHydroxide: 4.0,
            bacillusAmyloliquefaciens: 19.8,
            hypochlorousAcid: 39.6,
          });

          // Check milestone logging for key days (Day 0, Day 3, Day 7, Day 14, Day 21, Day 30)
          const autoMilestoneDays = [0, 3, 7, 14, 21, 30];
          autoMilestoneDays.forEach((mDay) => {
            if (Math.floor(tempMetrics.age) < mDay && Math.floor(nextAge) >= mDay) {
              const report = executeAutoDoseTelemetry(mDay);
              newTimelineLogs.push(`━━━ [AUTO-DOSE TELEMETRY REPORT: DAY ${mDay}] ━━━`);
              newTimelineLogs.push(`1. Pre-Correction Raw Drift: pH ${report.preCorrectionDrift.ph}, EC ${report.preCorrectionDrift.ec} mS/cm (${report.preCorrectionDrift.totalPPM} PPM), DO ${report.preCorrectionDrift.do} mg/L (${report.preCorrectionDrift.driftReason})`);
              newTimelineLogs.push(`2. Interventions Triggered: ${report.interventions.join(", ")}`);
              newTimelineLogs.push(`3. Post-Correction Final: pH ${report.postCorrectionFinal.ph}, EC ${report.postCorrectionFinal.ec} mS/cm (${report.postCorrectionFinal.totalPPM} PPM | N:${report.postCorrectionFinal.n} P:${report.postCorrectionFinal.p} K:${report.postCorrectionFinal.k} Ca:${report.postCorrectionFinal.ca} Mg:${report.postCorrectionFinal.mg} Micros:${report.postCorrectionFinal.micros}), DO ${report.postCorrectionFinal.do} mg/L`);
              newTimelineLogs.push(`4. Anti-Gravity Impact: ${report.antiGravityImpact}`);
            }
          });
        } else {
          nextPH = Math.max(3.8, Math.min(9.5, nextPH));
        }

        tempReservoir = {
          ...tempReservoir,
          volume: parseFloat(nextVol.toFixed(1)),
          pH: parseFloat(nextPH.toFixed(2)),
          ec: parseFloat(nextEC.toFixed(2)),
          tds: Math.round(nextEC * 640),
          nutrientPercentage: tempReservoir.nutrientPercentage,
          waterConsumptionToday: tempReservoir.waterConsumptionToday,
          predictedRefillDays: tempReservoir.predictedRefillDays,
          predictedNutrientRefillDays: tempReservoir.predictedNutrientRefillDays,
        };
      }

      // Commit local accumulated state to react state
      setMetrics(tempMetrics);
      setReservoir(tempReservoir);
      setTurbidity(tempTurbidity);
      setWaterUptake(tempWaterUptake);
      setNutrientsFed(tempNutrientsFed);
      prevHourRef.current = Math.floor(currentMinutes / 60);

      // Append Timelines
      setTimeline((prevLogs) => {
        const uniqueDosingLogs = Array.from(new Set(newTimelineLogs));
        const formattedDosingLogs = uniqueDosingLogs.map(log => `  ↳ ${log}`);
        return [
          ...prevLogs,
          `[${clockLabel}] ⚡ TIME WARP: Advanced simulation by exactly ${hours} Hours (+${hours * 60} mins). Crop age is now ${tempMetrics.age.toFixed(2)} days.`,
          ...formattedDosingLogs
        ];
      });
      return currentMinutes;
    });
  }, [metrics, reservoir, turbidity, waterUptake, nutrientsFed, environmentalStats, scenario, autoCorrect, nutrients, lettuceAssessment]);

  // Simulation Clock Ticking interval loop
  useEffect(() => {
    if (!isRunning) return;

    const interval = setInterval(() => {
      handleTimeJump(warpFactor * 2);
    }, 1000);

    return () => clearInterval(interval);
  }, [isRunning, warpFactor, handleTimeJump]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', overflow: 'hidden' }} className={`font-mono text-sm antialiased selection:bg-[#a3e635] selection:text-slate-950 ${isDark ? "text-slate-100 bg-[#090a0f]" : "text-slate-800 bg-slate-100"}`}>
      
      {/* Dynamic Header */}
      <header className={`border-b px-6 py-4 flex items-center justify-between shrink-0 ${isDark ? "border-slate-900 bg-[#090a0f]" : "border-slate-200 bg-white shadow-sm"}`}>
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded bg-gradient-to-tr from-emerald-600 to-yellow-400 flex items-center justify-center shadow-md">
            <Leaf className="w-4.5 h-4.5 text-slate-950 stroke-[2.5]" />
          </div>
          <div className="flex flex-col justify-center">
            <h1 className={`text-sm font-black tracking-wider uppercase ${isDark ? "text-white" : "text-slate-900"}`}>
              GreenTwin: Lettuce Twin
            </h1>
          </div>
        </div>

        {/* Live Simulation Clock */}
        <div className={`flex items-center space-x-3 px-3 py-1.5 rounded shadow ${isDark ? "bg-[#12141c] border border-slate-900" : "bg-slate-50 border border-slate-200"}`}>
          <div className="flex items-center space-x-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#a3e635] animate-ping" />
            <span className={`text-[10.5px] font-bold ${isDark ? "text-slate-400" : "text-slate-600"}`}>
              Sim Day: <span className={`font-black ${isDark ? "text-white" : "text-slate-900"}`}>Day {metrics.age.toFixed(1)}</span>
            </span>
          </div>
          <div className={`w-px h-3.5 ${isDark ? "bg-slate-800" : "bg-slate-300"}`} />
          <span className={`text-[10.5px] font-bold ${isDark ? "text-slate-400" : "text-slate-600"}`}>
            Clock: <span className={`font-black ${isDark ? "text-white" : "text-slate-900"}`}>{formattedClock}</span>
          </span>
        </div>
      </header>

      {/* Main Grid: Fully Integrated Layout with Workspace Tabs */}
      <main style={{ flex: 1, minHeight: 0 }} className="w-full mx-auto p-2.5 lg:p-3.5 grid grid-cols-1 xl:grid-cols-12 gap-3 min-h-0 overflow-hidden">
        
        {/* COLUMN 1: INTERACTIVE SIMULATOR SIDEBAR */}
        <section className="xl:col-span-3 flex flex-col space-y-2.5 min-h-0 h-full overflow-y-auto pr-1 animate-fade-in" id="controls-panel-container">
          {/* Simulation Control Card */}
          <div className={`border rounded-lg p-2.5 flex flex-col flex-grow flex-1 ${isDark ? "bg-[#111217]/50 border-slate-900" : "bg-white border-slate-200 shadow-sm"}`}>
            <ControlsPanel
              scenario={scenario}
              onScenarioChange={handleScenarioChange}
              growthStage={growthStage}
              onStageChange={handleStageChange}
              isRunning={isRunning}
              onToggleRunning={() => setIsRunning(!isRunning)}
              onReset={handleReset}
              realTime={realTime}
              onRealTimeToggle={() => setRealTime(!realTime)}
              autoCorrect={autoCorrect}
              onAutoCorrectToggle={() => setAutoCorrect(!autoCorrect)}
              metrics={metrics}
              harvestDays={Math.max(1.0, (cropType === "Tomato" ? 90 : cropType === "Coriander" ? 35 : cropType === "Basil" ? 28 : cropType === "Spinach" ? 35 : 28) - metrics.age)}
              cropType={cropType}
              waterUptake={waterUptake}
              nutrientsFed={nutrientsFed}
              environmentalStats={environmentalStats}
              onStatsChange={setEnvironmentalStats}
              onManualDose={handleManualDose}
              onManualRefill={handleManualRefill}
              nutrients={nutrients}
              onNutrientChange={handleNutrientChange}
              onResetNutrients={handleResetNutrients}
              onResetNormalInputs={handleResetNormalInputs}
              activeAlerts={activeAlerts}
              onAgeChange={handleAgeChange}
              simMinutes={simMinutes}
              reservoir={reservoir}
              onReservoirChange={setReservoir}
              turbidity={turbidity}
              onTurbidityChange={setTurbidity}
              onTimeJump={handleTimeJump}
              warpFactor={warpFactor}
              onWarpFactorChange={setWarpFactor}
              tankVolume={tankVolume}
              onTankVolumeChange={(vol: number) => {
                setTankVolume(vol);
                // Update reservoir to match new tank physical capacity
                setReservoir((prev) => ({
                  ...prev,
                  maxVolume: vol,
                  volume: Math.min(prev.volume, vol * 0.95),
                }));
              }}
            />
          </div>
        </section>

        {/* COLUMN 2 & 3 Combined: HIGH-DENSITY WORKSPACE WITH TAB TOGGLES */}
        <section className="xl:col-span-9 flex flex-col space-y-3 min-h-0 h-full" id="workspace-container">
           <div className={`flex flex-wrap items-center justify-between gap-3 pb-3 shrink-0 border-b ${isDark ? "border-slate-900" : "border-slate-200"}`} id="workspace-tabs-bar">
            <div className="flex items-center gap-2 px-1">
              <Leaf className="w-5 h-5 text-[#a3e635] animate-pulse" />
              <span className={`text-xs font-black uppercase tracking-wider ${isDark ? "text-slate-100" : "text-slate-900"}`}>Digital Twin Engine</span>
            </div>

            {/* High density specs readout right aligned */}
            <div className={`flex items-center space-x-3.5 text-[9px] font-bold uppercase ${isDark ? "text-slate-400" : "text-slate-900 font-black"}`}>
              <div className="flex items-center gap-1">
                <span className={isDark ? "text-slate-500" : "text-slate-900 font-extrabold"}>HEALTH:</span>
                <span className={metrics.health > 85 ? (isDark ? "text-emerald-400 font-extrabold" : "text-emerald-700 font-black") : (isDark ? "text-amber-400 font-extrabold" : "text-amber-700 font-black")}>
                  {metrics.health}%
                </span>
              </div>
              <div className={`w-px h-3 ${isDark ? "bg-slate-900" : "bg-slate-300"}`} />
              <div className="flex items-center gap-1">
                <span className={isDark ? "text-slate-500" : "text-slate-900 font-extrabold"}>GROWTH:</span>
                <span className={isDark ? "text-yellow-500" : "text-amber-800 font-black"}>
                  {Math.min(100, Math.round((metrics.age / (cropType === "Tomato" ? 90 : cropType === "Spinach" ? 35 : cropType === "Coriander" ? 29 : cropType === "Basil" ? 25 : 28)) * 100))}%
                </span>
              </div>
              <div className={`w-px h-3 ${isDark ? "bg-slate-900" : "bg-slate-300"}`} />
              <div className="flex items-center gap-1">
                <span className={isDark ? "text-slate-500" : "text-slate-900 font-extrabold"}>RESERVOIR:</span>
                <span className={isDark ? "text-cyan-400" : "text-cyan-800 font-black"}>{reservoir.volume.toFixed(1)}L</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0 flex-1 overflow-hidden animate-fade-in" id="tab-twin-content">
              
              {/* Center Column: Crop Species, Visualizer & Charts */}
              <div className="lg:col-span-8 flex flex-col space-y-3 min-h-0 h-full overflow-y-auto pr-1">
                
                {/* Plant Species Switcher */}
                <div className={`border-2 rounded-lg p-2.5 flex flex-col space-y-2 shrink-0 ${isDark ? "bg-[#12141c]/60 border-slate-700" : "bg-white border-slate-300 shadow-md"}`}>
                  <span className={`text-[10px] font-black uppercase tracking-wider ${isDark ? "text-slate-500" : "text-slate-500"}`}>
                    🌿 Plant Species — Switch to change simulation model &amp; 3D visualizer
                  </span>
                  <div className="flex gap-2 flex-wrap">
                    {([
                      { id: "Lettuce" as PlantType, emoji: "🥬", label: "Lettuce", sci: "L. sativa", color: "emerald", days: "28–35d" },
                      { id: "Spinach" as PlantType, emoji: "🍃", label: "Spinach", sci: "S. oleracea", color: "green", days: "35–45d" },
                      { id: "Tomato" as PlantType, emoji: "🍅", label: "Tomato", sci: "S. lycopersicum", color: "red", days: "90–120d" },
                      { id: "Coriander" as PlantType, emoji: "🌿", label: "Coriander", sci: "C. sativum", color: "teal", days: "35–45d" },
                      { id: "Basil" as PlantType, emoji: "🌱", label: "Sweet Basil", sci: "O. basilicum", color: "lime", days: "28–38d" },
                    ] as const).map((plant) => {
                      const isActive = cropType === plant.id;
                      const colorMap: Record<string, string> = {
                        emerald: isActive
                          ? (isDark ? "bg-emerald-600 border-emerald-500 text-white shadow-emerald-900/40 shadow-md" : "bg-emerald-600 border-emerald-700 text-white shadow-md")
                          : (isDark ? "bg-slate-900 border-slate-700 text-slate-400 hover:border-emerald-700 hover:text-emerald-400" : "bg-slate-50 border-slate-300 text-slate-600 hover:border-emerald-500 hover:text-emerald-700"),
                        green: isActive
                          ? (isDark ? "bg-green-700 border-green-600 text-white shadow-green-900/40 shadow-md" : "bg-green-600 border-green-700 text-white shadow-md")
                          : (isDark ? "bg-slate-900 border-slate-700 text-slate-400 hover:border-green-700 hover:text-green-400" : "bg-slate-50 border-slate-300 text-slate-600 hover:border-green-500 hover:text-green-700"),
                        red: isActive
                          ? (isDark ? "bg-red-700 border-red-600 text-white shadow-red-900/40 shadow-md" : "bg-red-600 border-red-700 text-white shadow-md")
                          : (isDark ? "bg-slate-900 border-slate-700 text-slate-400 hover:border-red-700 hover:text-red-400" : "bg-slate-50 border-slate-300 text-slate-600 hover:border-red-500 hover:text-red-700"),
                        teal: isActive
                          ? (isDark ? "bg-teal-700 border-teal-500 text-white shadow-teal-900/40 shadow-md" : "bg-teal-600 border-teal-700 text-white shadow-md")
                          : (isDark ? "bg-slate-900 border-slate-700 text-slate-400 hover:border-teal-700 hover:text-teal-400" : "bg-slate-50 border-slate-300 text-slate-600 hover:border-teal-500 hover:text-teal-700"),
                        lime: isActive
                          ? (isDark ? "bg-lime-700 border-lime-500 text-white shadow-lime-900/40 shadow-md" : "bg-lime-600 border-lime-700 text-white shadow-md")
                          : (isDark ? "bg-slate-900 border-slate-700 text-slate-400 hover:border-lime-700 hover:text-lime-400" : "bg-slate-50 border-slate-300 text-slate-600 hover:border-lime-500 hover:text-lime-700"),
                      };
                      return (
                        <button
                          key={plant.id}
                          type="button"
                          onClick={() => handleCropChange(plant.id)}
                          className={`flex-1 min-w-[80px] flex flex-col items-center gap-0.5 px-2.5 py-2 rounded-lg border-2 transition-all duration-200 cursor-pointer select-none active:scale-95 ${colorMap[plant.color]}`}
                        >
                          <span className="text-lg leading-none">{plant.emoji}</span>
                          <span className="text-[10px] font-black uppercase tracking-wider mt-0.5 text-center leading-tight">{plant.label}</span>
                          <span className="text-[8px] font-mono opacity-70 italic">{plant.sci}</span>
                          <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded mt-0.5 ${isActive ? "bg-white/20" : (isDark ? "bg-slate-800 text-slate-500" : "bg-slate-200 text-slate-500")}`}>
                            {plant.days}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {/* Current plant quick-info bar */}
                  <div className={`flex items-center justify-between text-[9px] font-bold pt-1.5 border-t ${isDark ? "border-slate-800 text-slate-500" : "border-slate-200 text-slate-400"}`}>
                    <span>
                      pH target: <span className={isDark ? "text-cyan-400" : "text-cyan-700"}>
                        {cropType === "Spinach" ? "6.0–6.5" : cropType === "Tomato" ? "5.8–6.3" : cropType === "Coriander" ? "6.2–6.8" : cropType === "Basil" ? "5.8–6.4" : "5.8–6.2"}
                      </span>
                    </span>
                    <span>
                      EC target: <span className={isDark ? "text-yellow-400" : "text-amber-700"}>
                        {cropType === "Spinach" ? "1.4–2.3 mS/cm" : cropType === "Tomato" ? "1.5–3.0 mS/cm" : cropType === "Coriander" ? "1.2–1.8 mS/cm" : cropType === "Basil" ? "1.0–1.6 mS/cm" : "1.0–1.6 mS/cm"}
                      </span>
                    </span>
                    <span>
                      Temp: <span className={isDark ? "text-blue-400" : "text-blue-700"}>
                        {cropType === "Spinach" ? "18–21°C" : cropType === "Tomato" ? "20–26°C" : cropType === "Coriander" ? "17–21°C" : cropType === "Basil" ? "22–26°C" : "20–24°C"}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Twin Biological Specs Card */}
                <div className={`flex flex-col border-2 rounded-lg overflow-hidden shrink-0 ${isDark ? "border-slate-700 bg-[#12141c]/40 shadow-md" : "border-slate-300 bg-white shadow-md"}`} id="twin-biological-specs">
                  {/* Visualizer Frame */}
                  <div className={`w-full h-[240px] p-3 flex flex-col justify-between relative ${isDark ? "bg-slate-950/40" : "bg-slate-50/80"}`}>
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-extrabold uppercase tracking-wide ${isDark ? "text-yellow-500" : "text-amber-700"}`}>
                        Digital Twin Model — {cropType}
                      </span>
                      <div className="flex items-center gap-2">
                        {metrics.age >= (cropType === "Tomato" ? 75 : cropType === "Spinach" ? 35 : cropType === "Coriander" ? 29 : cropType === "Basil" ? 25 : 28) && (
                          <button
                            type="button"
                            onClick={handleHarvest}
                            className="flex items-center gap-1 text-[10.5px] font-black px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md cursor-pointer transition-all active:scale-95 animate-pulse"
                            id="btn-harvest-model"
                            title={`Harvest mature ${cropType} and re-seed NFT channel`}
                          >
                            <span>✂</span>
                            <span>Harvest {cropType}</span>
                          </button>
                        )}
                        <span className={`flex items-center gap-1.5 text-xs font-bold px-2 py-0.5 rounded ${isDark ? "text-emerald-400 bg-emerald-950/30 border border-emerald-900/30" : "text-emerald-700 bg-emerald-50 border border-emerald-300 shadow-sm"}`}>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse" />
                          Live
                        </span>
                      </div>
                    </div>
                    <div className="flex-1 w-full flex items-center justify-center">
                      <PlantVisualizer
                        scenario={scenario}
                        plantType={cropType}
                        stats={environmentalStats}
                        metrics={metrics}
                        reservoirLevel={(reservoir.volume / reservoir.maxVolume) * 100}
                        pumpRunning={environmentalStats.flowRate > 0}
                        onHarvest={handleHarvest}
                        animationSpeed={warpFactor}
                      />
                    </div>
                  </div>
                </div>

                {/* Crop Growth Days & Lifecycle Timeline Card */}
                <div className={`border-2 rounded-lg p-3.5 flex flex-col space-y-3.5 shrink-0 ${isDark ? "bg-[#12141c]/40 border-slate-700 shadow-md" : "bg-white border-slate-300 shadow-md"}`} id="twin-days-timeline-card">
                  <div className={`flex items-center justify-between border-b pb-2 ${isDark ? "border-slate-900" : "border-slate-200"}`}>
                    <div className="flex items-center space-x-2">
                      <span className="text-[12px]">📅</span>
                      <span className={`text-xs font-extrabold uppercase tracking-wider ${isDark ? "text-yellow-500" : "text-amber-700"}`}>
                        Crop Growth Days & Lifecycle Timeline
                      </span>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded font-bold font-mono ${isDark ? "text-[#a3e635] bg-[#a3e635]/10 border border-[#a3e635]/20" : "text-emerald-900 bg-emerald-100 border border-emerald-300 font-black"}`}>
                      Current: Day {metrics.age.toFixed(1)}
                    </span>
                  </div>

                  {/* Horizontal Timeline */}
                  <div className="relative py-2.5">
                    {/* Background Progress Bar Track */}
                    <div className={`absolute top-[12px] left-6 right-6 h-1 rounded-full overflow-hidden ${isDark ? "bg-slate-950" : "bg-slate-200"}`}>
                      {/* Active Progress Fill */}
                      <div 
                        className="h-full bg-[#a3e635] rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, getTimelineProgressPercent(metrics.age, cropType))}%` }}
                      />
                    </div>

                    {/* Timeline Nodes */}
                    <div className="relative flex justify-between px-6 z-10">
                      {(cropType === "Coriander" ? [
                        { day: 0, label: "Germination", min: 0, max: 7 },
                        { day: 7, label: "Seedling", min: 7, max: 16 },
                        { day: 16, label: "Vegetative", min: 16, max: 29 },
                        { day: 29, label: "Harvest", min: 29, max: 45 },
                        { day: 45, label: "Bolting", min: 45, max: 999 },
                      ] : cropType === "Basil" ? [
                        { day: 0, label: "Germination", min: 0, max: 6 },
                        { day: 6, label: "Seedling", min: 6, max: 13 },
                        { day: 13, label: "Vegetative", min: 13, max: 25 },
                        { day: 25, label: "Harvest", min: 25, max: 40 },
                        { day: 40, label: "Inflorescence", min: 40, max: 999 },
                      ] : cropType === "Spinach" ? [
                        { day: 0, label: "Germination", min: 0, max: 7 },
                        { day: 7, label: "Seedling", min: 7, max: 15 },
                        { day: 15, label: "Vegetative", min: 15, max: 35 },
                        { day: 35, label: "Harvest", min: 35, max: 70 },
                        { day: 70, label: "Bolting", min: 70, max: 999 },
                      ] : cropType === "Tomato" ? [
                        { day: 0, label: "Seedling", min: 0, max: 20 },
                        { day: 20, label: "Vegetative", min: 20, max: 45 },
                        { day: 45, label: "Flowering", min: 45, max: 75 },
                        { day: 75, label: "Fruiting", min: 75, max: 120 },
                        { day: 120, label: "Senescent", min: 120, max: 999 },
                      ] : [
                        { day: 0, label: "Germination", min: 0, max: 5 },
                        { day: 5, label: "Seedling", min: 5, max: 14 },
                        { day: 14, label: "Vegetative", min: 14, max: 28 },
                        { day: 28, label: "Mature", min: 28, max: 70 },
                        { day: 70, label: "Decay", min: 70, max: 999 },
                      ]).map((ms, idx, arr) => {
                        const isCurrent = metrics.age >= ms.min && (idx === arr.length - 1 ? true : metrics.age < ms.max);
                        const isPast = metrics.age >= ms.max;
                        const isLast = idx === arr.length - 1;
                        return (
                          <button 
                            key={ms.day}
                            onClick={() => handleAgeChange(ms.day)}
                            className="flex flex-col items-center group focus:outline-none cursor-pointer"
                          >
                            <div className={`w-5.5 h-5.5 rounded-full border-2 flex items-center justify-center text-[10px] font-bold z-10 transition-all ${
                              isCurrent 
                                ? isLast
                                  ? "bg-red-500 text-white border-red-500 scale-110 shadow-[0_0_8px_rgba(239,68,68,0.4)]"
                                  : "bg-[#a3e635] text-slate-950 border-[#a3e635] scale-110 shadow-[0_0_8px_rgba(163,230,53,0.4)]"
                                : isPast
                                ? isDark ? "bg-slate-900 text-emerald-400 border-emerald-500" : "bg-emerald-100 text-emerald-700 border-emerald-500"
                                : isDark ? "bg-slate-900 text-slate-500 border-slate-800" : "bg-slate-100 text-slate-400 border-slate-300"
                            }`}>
                              {ms.day}
                            </div>
                            <span className={`text-[9.5px] font-black mt-1.5 transition-colors ${
                              isCurrent 
                                ? isLast ? "text-red-400 font-black" : (isDark ? "text-[#a3e635]" : "text-emerald-700 font-black") 
                                : isDark ? "text-slate-500" : "text-slate-900"
                            }`}>
                              {ms.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active stage target tips */}
                  <div className={`border p-3 rounded-lg text-[10.5px] font-mono mt-1.5 leading-relaxed ${isDark ? "bg-slate-950/40 border-slate-900 text-slate-400" : "bg-slate-50 border-slate-200 text-slate-900 font-bold"}`}>
                    <span className={`font-bold uppercase tracking-wider ${isDark ? "text-[#a3e635]" : "text-emerald-800 font-black"}`}>
                      {cropType === "Coriander"
                        ? (metrics.age < 7 ? "Germination Guidance" : metrics.age < 16 ? "Seedling Guidance" : metrics.age < 29 ? "Vegetative Guidance" : "Harvest Guidance")
                        : cropType === "Basil"
                        ? (metrics.age < 6 ? "Germination Guidance" : metrics.age < 13 ? "Seedling Guidance" : metrics.age < 25 ? "Vegetative Guidance" : "Harvest Guidance")
                        : cropType === "Tomato" 
                        ? (metrics.age < 20 ? "Seedling Guidance" : metrics.age < 45 ? "Vegetative Guidance" : metrics.age < 75 ? "Flowering Guidance" : "Fruiting Guidance")
                        : cropType === "Spinach"
                        ? (metrics.age < 7 ? "Germination Guidance" : metrics.age < 15 ? "Seedling Guidance" : metrics.age < 35 ? "Vegetative Guidance" : "Harvest Guidance")
                        : (metrics.age < 5 ? "Germination Guidance" : metrics.age < 14 ? "Seedling Guidance" : metrics.age < 28 ? "Vegetative Guidance" : "Mature Guidance")
                      }:
                    </span>{" "}
                    {cropType === "Coriander"
                      ? (metrics.age < 7
                        ? "Moist cool rockwool (18°C). Keep EC minimal (0.2-0.4 mS/cm) until hypocotyl stands upright."
                        : metrics.age < 16
                        ? "Serrated fan leaflets forming. Target EC 1.0-1.2 mS/cm, pH 6.4-6.6. Keep water temp strictly <21°C."
                        : metrics.age < 29
                        ? "Rapid aromatic basal rosette foliage. Maintain EC 1.4-1.6 mS/cm and photoperiod ≤13h to suppress bolting."
                        : "Prime harvest maturity reached! Cut broad basal fan leaves before central bolting stem elongates.")
                      : cropType === "Basil"
                      ? (metrics.age < 6
                        ? "Warmth is vital (23-25°C). Keep rockwool humid. Basil seeds develop clear mucilage coating as radicles emerge."
                        : metrics.age < 13
                        ? "First opposite decussate leaf pair. Maintain warm root zone (>22°C) to prevent black chilling injury. Target EC 1.0-1.2 mS/cm."
                        : metrics.age < 25
                        ? "Vigorous axillary branching. Provide high light (300-350 PPFD) and adequate Mg (>45 ppm) for glossy, cupped aromatic foliage."
                        : "Peak linalool & eugenol essential oil concentration. Harvest top leaf tiers before terminal flower spires emerge.")
                      : cropType === "Tomato"
                      ? (metrics.age < 20
                        ? "Ensure gentle warm water (20-22°C) and moderate EC (1.4-1.8 mS/cm). Root anchoring in rockwool."
                        : metrics.age < 45
                        ? "Rapid vegetative shoot and vine expansion. Ramp EC to 2.0-2.4 mS/cm. Provide trellis support and 350+ PPFD."
                        : metrics.age < 75
                        ? "Flower truss blooming! Keep Ca:K balanced (maintain Ca > 180 ppm) to prevent flower abortion and blossom-end rot."
                        : "Fruit ripening phase! High potassium demand (K: 350+ ppm) and EC 2.6-3.2 mS/cm. Maintain steady transpiration.")
                      : cropType === "Spinach"
                      ? (metrics.age < 7
                        ? "Cool root zone (18-20°C) is critical. Keep EC low (1.0-1.2 mS/cm) and light moderate to prevent thermal dormancy."
                        : metrics.age < 15
                        ? "True leaves emerging. Maintain water temp strictly below 22°C to prevent bolting. Target EC 1.4-1.6 mS/cm."
                        : metrics.age < 35
                        ? "Vigorous savoyed foliage growth. Spinach is a heavy Fe (iron) and N consumer. Keep photoperiod ≤12h."
                        : "Prime harvest maturity reached. Harvest early morning or keep temp cool to prevent flower spike emergence.")
                      : (metrics.age < 5 
                        ? "Keep LED intensity low (~120-150 PPFD) and EC moderate (~1.0-1.2 mS/cm) to support fragile cotyledons and root establishment." 
                        : metrics.age < 14 
                        ? "Gradually increase LED output to ~180-220 PPFD. Target EC at 1.2-1.4 mS/cm. Keep circulation flow continuous." 
                        : metrics.age < 28 
                        ? "Maximum photosynthesis! Elevate LED intensity to ~220-280 PPFD. Feed full-strength nutrient recipe at 1.4-1.6 mS/cm." 
                        : "Canopy fully packed. Monitor for tipburn risk by securing humidity above 50% and ensuring constant fan/exhaust ventilation.")}
                  </div>
                </div>

                {/* Real-time Solutes Dashboard */}
                <div className={`relative border-2 rounded-lg p-3.5 flex flex-col space-y-3 flex-1 ${isDark ? "bg-[#12141c]/70 border-slate-800 shadow-lg" : "bg-white border-slate-300 shadow-md"}`}>
                  <div className="flex flex-col space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-extrabold uppercase tracking-widest ${isDark ? "text-slate-100" : "text-slate-900"}`}>
                        Solutes Recipe Status
                      </span>
                      <span className={`text-xs font-mono font-bold tracking-wider ${isDark ? "text-slate-400" : "text-slate-700"}`}>
                        TDS: <span className={isDark ? "text-slate-200 font-extrabold" : "text-slate-900 font-black"}>{Math.round(reservoir.tds)} PPM</span>
                      </span>
                    </div>

                    {/* Category tabs: Glossy Frosted Glass Liquid Lava-Lamp Capsules */}
                    <div className={`flex items-center gap-2.5 text-xs font-mono tracking-wider border-b pb-2.5 ${isDark ? "border-slate-800/80" : "border-slate-200"}`}>
                      {([
                        {
                          id: "macro",
                          label: "Macro",
                          borderColor: "#f43f5e",
                          liquidGradient: "linear-gradient(135deg, #be123c 0%, #fb7185 50%, #e11d48 100%)",
                          glowColor: "#f43f5e",
                          dotColor: null,
                        },
                        {
                          id: "micro",
                          label: "Micro",
                          borderColor: "#eab308",
                          liquidGradient: "linear-gradient(135deg, #b45309 0%, #fde047 50%, #d97706 100%)",
                          glowColor: "#eab308",
                          dotColor: null,
                        },
                        {
                          id: "fertilizers",
                          label: "Fertilizers",
                          borderColor: "#06b6d4",
                          liquidGradient: "linear-gradient(135deg, #0369a1 0%, #67e8f9 50%, #0284c7 100%)",
                          glowColor: "#06b6d4",
                          dotColor: "#06b6d4",
                        },
                        {
                          id: "additives",
                          label: "Additives",
                          borderColor: "#22c55e",
                          liquidGradient: "linear-gradient(135deg, #15803d 0%, #86efac 50%, #16a34a 100%)",
                          glowColor: "#22c55e",
                          dotColor: "#22c55e",
                        },
                      ] as const).map((tab) => {
                        const isSelected = activeStatusTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveStatusTab(tab.id as any)}
                            style={{
                              borderColor: isSelected ? tab.borderColor : hexToRgba(tab.borderColor, isDark ? 0.65 : 0.85),
                              boxShadow: isSelected
                                ? `0 0 16px ${hexToRgba(tab.glowColor, 0.55)}, 0 0 6px ${hexToRgba(tab.glowColor, 0.35)}, inset 0 1px 2px rgba(255,255,255,0.4)`
                                : `0 0 8px ${hexToRgba(tab.glowColor, 0.15)}`,
                            }}
                            className={`relative group px-4 py-1 rounded-full border-2 transition-all duration-300 cursor-pointer flex items-center gap-1.5 select-none font-extrabold text-xs overflow-hidden ${
                              isSelected
                                ? "scale-105 shadow-lg"
                                : "hover:scale-102 opacity-85 hover:opacity-100"
                            }`}
                          >
                            {/* Swirling Lava-Lamp Animated Liquid Background Layer */}
                            <div
                              className={`absolute inset-0 opacity-85 transition-opacity duration-300 ${isSelected ? "opacity-100 animate-pulse" : "group-hover:opacity-95"}`}
                              style={{
                                background: tab.liquidGradient,
                              }}
                            />

                            {/* Glossy Frosted Glass Capsule Overlay & Specular Highlight */}
                            <div className="absolute inset-0 bg-gradient-to-b from-white/30 via-transparent to-black/40 pointer-events-none" />
                            <div className="absolute inset-x-0 top-0 h-[40%] bg-gradient-to-b from-white/45 to-transparent pointer-events-none" />

                            {/* Centered Monospace White Text */}
                            <span className="relative z-10 text-white font-mono drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] tracking-wider">
                              {tab.label}
                            </span>

                            {/* Right Dot Indicator */}
                            {tab.dotColor && (
                              <span
                                className="relative z-10 w-2 h-2 rounded-full inline-block shrink-0 shadow-[0_0_6px_rgba(255,255,255,0.9)]"
                                style={{ backgroundColor: "#ffffff" }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active deficiencies warning banner */}
                  {activeDeficiencies.length > 0 && (
                    <div className={`border px-3 py-2 rounded-lg text-[10px] font-bold flex items-center gap-1.5 animate-pulse shrink-0 ${isDark ? "bg-amber-950/40 border-amber-900/30 text-amber-400" : "bg-amber-50 border-amber-300 text-amber-900 font-black"}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 block shrink-0" />
                      <span>Deficiency alert: {activeDeficiencies.join(", ")}</span>
                    </div>
                  )}

                  {/* Progress bars */}
                  <div className="grid grid-cols-2 gap-y-5 gap-x-6 text-xs overflow-y-auto flex-grow pr-1 py-1" style={{ overflow: "visible auto" }}>
                    {activeStatusTab === "macro" && (
                      <>
                        {renderStatusProgressBar(nutrients.nitrogen,  300, "Nitrogen (N)",   "ppm",  100,  150,  200, "#3b82f6")}
                        {renderStatusProgressBar(nutrients.phosphorus, 100, "Phosphorus (P)", "ppm",   20,   31,   50, "#a855f7")}
                        {renderStatusProgressBar(nutrients.potassium,  350, "Potassium (K)",  "ppm",  150,  210,  280, "#f97316")}
                        {renderStatusProgressBar(nutrients.calcium,    200, "Calcium (Ca)",   "ppm",   60,   90,  140, "#ef4444")}
                        {renderStatusProgressBar(nutrients.magnesium,   80, "Magnesium (Mg)", "ppm",   15,   24,   40, "#818cf8")}
                        {renderStatusProgressBar(nutrients.sulfur,      80, "Sulfur (S)",     "ppm",   20,   32,   55, "#06b6d4")}
                      </>
                    )}
                    {activeStatusTab === "micro" && (
                      <>
                        {renderStatusProgressBar(nutrients.iron,       3,     "Iron (Fe)",        "ppm", 0.50,  1.00,  2.00,  "#f97316")}
                        {renderStatusProgressBar(nutrients.manganese,  1,     "Manganese (Mn)",   "ppm", 0.10,  0.25,  0.60,  "#84cc16")}
                        {renderStatusProgressBar(nutrients.zinc,       0.5,   "Zinc (Zn)",        "ppm", 0.05,  0.13,  0.30,  "#06b6d4")}
                        {renderStatusProgressBar(nutrients.boron,      0.5,   "Boron (B)",        "ppm", 0.08,  0.16,  0.30,  "#0284c7")}
                        {renderStatusProgressBar(nutrients.copper,     0.1,   "Copper (Cu)",      "ppm", 0.010, 0.023, 0.050, "#a855f7")}
                        {renderStatusProgressBar(nutrients.molybdenum, 0.1,   "Molybdenum (Mo)",  "ppm", 0.010, 0.024, 0.050, "#eab308")}
                        {renderStatusProgressBar(nutrients.chlorine,   5,     "Chlorine (Cl)",    "ppm", 0.00,  4.90,  5.00,  "#10b981")}
                      </>
                    )}
                    {activeStatusTab === "fertilizers" && (
                      <>
                        {renderStatusProgressBar(nutrients.calciumNitrate,          60,  "Calcium Nitrate",   "g/100L",  15,   22.7,  40,  "#3b82f6")}
                        {renderStatusProgressBar(nutrients.potassiumNitrate,         30, "Potassium Nitrate", "g/100L",   8,   11.9,  20,  "#f97316")}
                        {renderStatusProgressBar(nutrients.monoammoniumPhosphate,    10, "MAP (Phos)",        "g/100L",   1,    3.0,   6,  "#a855f7")}
                        {renderStatusProgressBar(nutrients.epsomSalts,               20, "Epsom Salts",       "g/100L",   3,    6.5,  12,  "#818cf8")}
                        {renderStatusProgressBar(nutrients.ironChelate,               5, "Iron Chelate",      "g/100L",   0.5,  1.0,   3,  "#f97316")}
                        {renderStatusProgressBar(nutrients.traceMicronutrientBlend,   3, "Trace Blend",       "g/100L",   0.2,  0.5,   1,  "#06b6d4")}
                      </>
                    )}
                    {activeStatusTab === "additives" && (
                      <>
                        {renderStatusProgressBar(nutrients.phosphoricAcid,           20, "Phosphoric Acid",  "mL/100L",  2.6,  5.3,  7.9,  "#ef4444")}
                        {renderStatusProgressBar(nutrients.nitricAcid,               15, "Nitric Acid",      "mL/100L",  2.6,  4.0,  5.3,  "#0284c7")}
                        {renderStatusProgressBar(nutrients.potassiumHydroxide,       15, "KOH (pH Up)",      "mL/100L",  2.6,  4.0,  5.3,  "#f97316")}
                        {renderStatusProgressBar(nutrients.bacillusAmyloliquefaciens, 50, "Bacillus amyloliq.","mL/100L", 13.2, 19.8, 26.4, "#10b981")}
                        {renderStatusProgressBar(nutrients.hypochlorousAcid,          80, "Hypochlorous Acid","mL/100L", 26.4, 39.6, 52.8, "#6366f1")}
                      </>
                    )}
                  </div>
                </div>

              </div>

              {/* Twin Right column: Live Probes & Simulation Timeline */}
              <div className="lg:col-span-4 flex flex-col space-y-3 min-h-0 h-full overflow-y-auto pr-1">
                
                {/* Probes Display */}
                <div className={`border-2 rounded-lg p-3.5 flex flex-col space-y-3.5 shrink-0 ${isDark ? "bg-[#12141c]/60 border-slate-700 shadow-md" : "bg-white border-slate-300 shadow-md"}`} id="live-sensors-card">
                  <div className={`flex items-center justify-between border-b pb-2.5 ${isDark ? "border-slate-900" : "border-slate-200"}`}>
                    <span className={`text-xs font-extrabold uppercase tracking-wider ${isDark ? "text-yellow-500" : "text-amber-700"}`}>
                      Live Probes
                    </span>
                    <span className={`flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded shadow-sm ${isDark ? "text-emerald-400 bg-emerald-950/20 border border-emerald-900/30" : "text-emerald-800 bg-emerald-100 border border-emerald-300 font-black"}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse" />
                      PUMP: {environmentalStats.pumpSpeed}%
                    </span>
                  </div>
 
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">

                    {/* Dissolved Oxygen (DO) Probe */}
                    <div className={`p-2.5 rounded-lg border flex flex-col justify-between min-h-[60px] ${isDark ? "bg-[#14151b] border-slate-900 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-900"}`}>
                      <div className="flex justify-between items-start">
                        <span className={`text-[10px] uppercase font-black ${isDark ? "text-slate-400" : "text-slate-900"}`}>DO Sensor</span>
                        <span className={`text-[9px] font-bold ${isDark ? "text-slate-400" : "text-slate-700"}`}>mg/L</span>
                      </div>
                      <span className={`text-lg font-black mt-1 ${isDark ? "text-white" : "text-slate-900"}`}>
                        {(environmentalStats.flowRate === 0 || scenario.startsWith("Pump Failure")) ? "0.0" : (reservoir.do ?? metrics.dissolvedOxygen ?? 8.0).toFixed(1)}
                      </span>
                      {(() => {
                        const isPumpFailed = environmentalStats.flowRate === 0 || scenario.startsWith("Pump Failure");
                        const val = isPumpFailed ? 0.0 : (reservoir.do ?? metrics.dissolvedOxygen ?? 8.0);
                        const pct = isPumpFailed ? 0 : Math.min(100, (val / 10.0) * 100);
                        const col = isPumpFailed ? "#ef4444" : val < 4.0 ? "#ef4444" : val < 6.0 ? "#f59e0b" : "#3b82f6";
                        const glow = hexToRgba(col, 0.85);
                        const glowSoft = hexToRgba(col, 0.45);
                        return (
                          <div className="relative h-2.5 rounded-full mt-1.5 border" style={{ backgroundColor: isDark ? "#07080f" : "#e2e8f0", borderColor: hexToRgba(col, isDark ? 0.3 : 0.5), boxShadow: isDark ? "inset 0 1px 4px rgba(0,0,0,0.9)" : "inset 0 1px 3px rgba(0,0,0,0.15)", overflow: "visible" }}>
                            <div className="absolute inset-0 rounded-full overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] ease-out" style={{ width: `${pct}%`, transitionDuration: "400ms", background: `linear-gradient(90deg, ${hexToRgba(col, isDark ? 0.1 : 0.2)} 0%, ${hexToRgba(col, isDark ? 0.4 : 0.6)} 20%, ${hexToRgba(col, isDark ? 0.75 : 0.9)} 55%, ${col} 100%)`, boxShadow: `0 0 12px ${glow}, 0 0 24px ${glowSoft}` }}>
                                <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none"><svg className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave" viewBox="0 0 1200 20" preserveAspectRatio="none"><path d="M 0 10 Q 100 3, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10 L 1200 20 L 0 20 Z" fill={isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)"} /><path d="M 0 10 Q 100 5, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10" fill="none" stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)"} strokeWidth="1.2" /></svg></div>
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 mix-blend-overlay pointer-events-none" style={{ height: "30%" }}><div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" /></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* pH Probe */}
                    <div className={`p-2.5 rounded-lg border flex flex-col justify-between min-h-[60px] ${isDark ? "bg-[#14151b] border-slate-900 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-900"}`}>
                      <div className="flex justify-between items-start">
                        <span className={`text-[10px] uppercase font-black ${isDark ? "text-slate-550" : "text-slate-900"}`}>pH Sensor</span>
                        <span className={`text-[9px] font-bold ${isDark ? "text-slate-650" : "text-slate-700"}`}>pH</span>
                      </div>
                      <span className={`text-lg font-black mt-1 ${isDark ? "text-white" : "text-slate-900"}`}>
                        {(environmentalStats.flowRate === 0 || scenario.startsWith("Pump Failure")) ? "0.00" : reservoir.pH.toFixed(2)}
                      </span>
                      {(() => {
                        const isPumpFailed = environmentalStats.flowRate === 0 || scenario.startsWith("Pump Failure");
                        const val = isPumpFailed ? 0 : reservoir.pH;
                        const pct = isPumpFailed ? 0 : Math.min(100, (val / 14) * 100);
                        const col = isPumpFailed ? "#ef4444" : "#84cc16";
                        const glow = hexToRgba(col, 0.85);
                        const glowSoft = hexToRgba(col, 0.45);
                        return (
                          <div className="relative h-2.5 rounded-full mt-1.5 border" style={{ backgroundColor: isDark ? "#07080f" : "#e2e8f0", borderColor: hexToRgba(col, isDark ? 0.3 : 0.5), boxShadow: isDark ? "inset 0 1px 4px rgba(0,0,0,0.9)" : "inset 0 1px 3px rgba(0,0,0,0.15)", overflow: "visible" }}>
                            <div className="absolute inset-0 rounded-full overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] ease-out" style={{ width: `${pct}%`, transitionDuration: "400ms", background: `linear-gradient(90deg, ${hexToRgba(col, isDark ? 0.1 : 0.2)} 0%, ${hexToRgba(col, isDark ? 0.4 : 0.6)} 20%, ${hexToRgba(col, isDark ? 0.75 : 0.9)} 55%, ${col} 100%)`, boxShadow: `0 0 12px ${glow}, 0 0 24px ${glowSoft}` }}>
                                <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none"><svg className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave" viewBox="0 0 1200 20" preserveAspectRatio="none"><path d="M 0 10 Q 100 3, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10 L 1200 20 L 0 20 Z" fill={isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)"} /><path d="M 0 10 Q 100 5, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10" fill="none" stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)"} strokeWidth="1.2" /></svg></div>
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 mix-blend-overlay pointer-events-none" style={{ height: "30%" }}><div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" /></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* TDS Probe */}
                    <div className={`p-2.5 rounded-lg border flex flex-col justify-between min-h-[60px] ${isDark ? "bg-[#14151b] border-slate-900 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-900"}`}>
                      <div className="flex justify-between items-start">
                        <span className={`text-[10px] uppercase font-black ${isDark ? "text-slate-550" : "text-slate-900"}`}>TDS Sensor</span>
                        <span className={`text-[9px] font-bold ${isDark ? "text-slate-655" : "text-slate-700"}`}>ppm</span>
                      </div>
                      <span className={`text-lg font-black mt-1 ${isDark ? "text-white" : "text-slate-900"}`}>
                        {(environmentalStats.flowRate === 0 || scenario.startsWith("Pump Failure")) ? 0 : Math.round(reservoir.tds)}
                      </span>
                      {(() => {
                        const isPumpFailed = environmentalStats.flowRate === 0 || scenario.startsWith("Pump Failure");
                        const val = isPumpFailed ? 0 : Math.round(reservoir.tds);
                        const pct = isPumpFailed ? 0 : Math.min(100, (val / 2000) * 100);
                        const col = isPumpFailed ? "#ef4444" : "#06b6d4";
                        const glow = hexToRgba(col, 0.85);
                        const glowSoft = hexToRgba(col, 0.45);
                        return (
                          <div className="relative h-2.5 rounded-full mt-1.5 border" style={{ backgroundColor: isDark ? "#07080f" : "#e2e8f0", borderColor: hexToRgba(col, isDark ? 0.3 : 0.5), boxShadow: isDark ? "inset 0 1px 4px rgba(0,0,0,0.9)" : "inset 0 1px 3px rgba(0,0,0,0.15)", overflow: "visible" }}>
                            <div className="absolute inset-0 rounded-full overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] ease-out" style={{ width: `${pct}%`, transitionDuration: "400ms", background: `linear-gradient(90deg, ${hexToRgba(col, isDark ? 0.1 : 0.2)} 0%, ${hexToRgba(col, isDark ? 0.4 : 0.6)} 20%, ${hexToRgba(col, isDark ? 0.75 : 0.9)} 55%, ${col} 100%)`, boxShadow: `0 0 12px ${glow}, 0 0 24px ${glowSoft}` }}>
                                <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none"><svg className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave" viewBox="0 0 1200 20" preserveAspectRatio="none"><path d="M 0 10 Q 100 3, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10 L 1200 20 L 0 20 Z" fill={isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)"} /><path d="M 0 10 Q 100 5, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10" fill="none" stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)"} strokeWidth="1.2" /></svg></div>
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 mix-blend-overlay pointer-events-none" style={{ height: "30%" }}><div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" /></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Solute EC Probe */}
                    <div className={`p-2.5 rounded-lg border flex flex-col justify-between min-h-[60px] ${isDark ? "bg-[#14151b] border-slate-900 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-900"}`}>
                      <div className="flex justify-between items-start">
                        <span className={`text-[10px] uppercase font-black ${isDark ? "text-slate-550" : "text-slate-900"}`}>Solute EC</span>
                        <span className={`text-[9px] font-bold ${isDark ? "text-slate-655" : "text-slate-700"}`}>mS/cm</span>
                      </div>
                      <span className={`text-lg font-black mt-1 ${isDark ? "text-white" : "text-slate-900"}`}>
                        {(environmentalStats.flowRate === 0 || scenario.startsWith("Pump Failure")) ? "0.00" : reservoir.ec.toFixed(2)}
                      </span>
                      {(() => {
                        const isPumpFailed = environmentalStats.flowRate === 0 || scenario.startsWith("Pump Failure");
                        const val = isPumpFailed ? 0 : reservoir.ec;
                        const pct = isPumpFailed ? 0 : Math.min(100, (val / 3.0) * 100);
                        const col = isPumpFailed ? "#ef4444" : "#06b6d4";
                        const glow = hexToRgba(col, 0.85);
                        const glowSoft = hexToRgba(col, 0.45);
                        return (
                          <div className="relative h-2.5 rounded-full mt-1.5 border" style={{ backgroundColor: isDark ? "#07080f" : "#e2e8f0", borderColor: hexToRgba(col, isDark ? 0.3 : 0.5), boxShadow: isDark ? "inset 0 1px 4px rgba(0,0,0,0.9)" : "inset 0 1px 3px rgba(0,0,0,0.15)", overflow: "visible" }}>
                            <div className="absolute inset-0 rounded-full overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] ease-out" style={{ width: `${pct}%`, transitionDuration: "400ms", background: `linear-gradient(90deg, ${hexToRgba(col, isDark ? 0.1 : 0.2)} 0%, ${hexToRgba(col, isDark ? 0.4 : 0.6)} 20%, ${hexToRgba(col, isDark ? 0.75 : 0.9)} 55%, ${col} 100%)`, boxShadow: `0 0 12px ${glow}, 0 0 24px ${glowSoft}` }}>
                                <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none"><svg className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave" viewBox="0 0 1200 20" preserveAspectRatio="none"><path d="M 0 10 Q 100 3, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10 L 1200 20 L 0 20 Z" fill={isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)"} /><path d="M 0 10 Q 100 5, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10" fill="none" stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)"} strokeWidth="1.2" /></svg></div>
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 mix-blend-overlay pointer-events-none" style={{ height: "30%" }}><div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" /></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Water Temp */}
                    <div className={`p-2.5 rounded-lg border flex flex-col justify-between min-h-[60px] ${isDark ? "bg-[#14151b] border-slate-900 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-900"}`}>
                      <div className="flex justify-between items-start">
                        <span className={`text-[10px] uppercase font-black ${isDark ? "text-slate-550" : "text-slate-900"}`}>Tank Water Temp</span>
                        <span className={`text-[9px] font-bold ${isDark ? "text-slate-655" : "text-slate-700"}`}>°C</span>
                      </div>
                      <span className={`text-lg font-black mt-1 ${isDark ? "text-white" : "text-slate-900"}`}>{environmentalStats.waterTemp.toFixed(1)}</span>
                      {(() => {
                        const pct = Math.min(100, (environmentalStats.waterTemp / 40) * 100);
                        const col = "#14b8a6";
                        const glow = hexToRgba(col, 0.85);
                        const glowSoft = hexToRgba(col, 0.45);
                        return (
                          <div className="relative h-2.5 rounded-full mt-1.5 border" style={{ backgroundColor: isDark ? "#07080f" : "#e2e8f0", borderColor: hexToRgba(col, isDark ? 0.3 : 0.5), boxShadow: isDark ? "inset 0 1px 4px rgba(0,0,0,0.9)" : "inset 0 1px 3px rgba(0,0,0,0.15)", overflow: "visible" }}>
                            <div className="absolute inset-0 rounded-full overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] ease-out" style={{ width: `${pct}%`, transitionDuration: "400ms", background: `linear-gradient(90deg, ${hexToRgba(col, isDark ? 0.1 : 0.2)} 0%, ${hexToRgba(col, isDark ? 0.4 : 0.6)} 20%, ${hexToRgba(col, isDark ? 0.75 : 0.9)} 55%, ${col} 100%)`, boxShadow: `0 0 12px ${glow}, 0 0 24px ${glowSoft}` }}>
                                <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none"><svg className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave" viewBox="0 0 1200 20" preserveAspectRatio="none"><path d="M 0 10 Q 100 3, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10 L 1200 20 L 0 20 Z" fill={isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)"} /><path d="M 0 10 Q 100 5, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10" fill="none" stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)"} strokeWidth="1.2" /></svg></div>
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 mix-blend-overlay pointer-events-none" style={{ height: "30%" }}><div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" /></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Air Temp */}
                    <div className={`p-2.5 rounded-lg border flex flex-col justify-between min-h-[60px] ${isDark ? "bg-[#14151b] border-slate-900 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-900"}`}>
                      <div className="flex justify-between items-start">
                        <span className={`text-[10px] uppercase font-black ${isDark ? "text-slate-555" : "text-slate-900"}`}>Air Temp</span>
                        <span className={`text-[9px] font-bold ${isDark ? "text-slate-655" : "text-slate-700"}`}>°C</span>
                      </div>
                      <span className={`text-lg font-black mt-1 ${isDark ? "text-white" : "text-slate-900"}`}>{environmentalStats.airTemp.toFixed(1)}</span>
                      {(() => {
                        const pct = Math.min(100, (environmentalStats.airTemp / 45) * 100);
                        const col = "#f97316";
                        const glow = hexToRgba(col, 0.85);
                        const glowSoft = hexToRgba(col, 0.45);
                        return (
                          <div className="relative h-2.5 rounded-full mt-1.5 border" style={{ backgroundColor: isDark ? "#07080f" : "#e2e8f0", borderColor: hexToRgba(col, isDark ? 0.3 : 0.5), boxShadow: isDark ? "inset 0 1px 4px rgba(0,0,0,0.9)" : "inset 0 1px 3px rgba(0,0,0,0.15)", overflow: "visible" }}>
                            <div className="absolute inset-0 rounded-full overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] ease-out" style={{ width: `${pct}%`, transitionDuration: "400ms", background: `linear-gradient(90deg, ${hexToRgba(col, isDark ? 0.1 : 0.2)} 0%, ${hexToRgba(col, isDark ? 0.4 : 0.6)} 20%, ${hexToRgba(col, isDark ? 0.75 : 0.9)} 55%, ${col} 100%)`, boxShadow: `0 0 12px ${glow}, 0 0 24px ${glowSoft}` }}>
                                <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none"><svg className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave" viewBox="0 0 1200 20" preserveAspectRatio="none"><path d="M 0 10 Q 100 3, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10 L 1200 20 L 0 20 Z" fill={isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)"} /><path d="M 0 10 Q 100 5, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10" fill="none" stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)"} strokeWidth="1.2" /></svg></div>
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 mix-blend-overlay pointer-events-none" style={{ height: "30%" }}><div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" /></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Light Lux */}
                    <div className={`p-2.5 rounded-lg border flex flex-col justify-between min-h-[60px] ${isDark ? "bg-[#14151b] border-slate-900 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-900"}`}>
                      <div className="flex justify-between items-start">
                        <span className={`text-[10px] uppercase font-black ${isDark ? "text-slate-555" : "text-slate-900"}`}>Light Lux</span>
                        <span className={`text-[9px] font-bold ${isDark ? "text-slate-655" : "text-slate-700"}`}>Lux</span>
                      </div>
                      <span className={`text-lg font-black mt-1 ${isDark ? "text-white" : "text-slate-900"}`}>{Math.round(environmentalStats.ledIntensity * 54).toLocaleString()}</span>
                      {(() => {
                        const pct = Math.min(100, ((environmentalStats.ledIntensity * 54) / 21600) * 100);
                        const col = "#eab308";
                        const glow = hexToRgba(col, 0.85);
                        const glowSoft = hexToRgba(col, 0.45);
                        return (
                          <div className="relative h-2.5 rounded-full mt-1.5 border" style={{ backgroundColor: isDark ? "#07080f" : "#e2e8f0", borderColor: hexToRgba(col, isDark ? 0.3 : 0.5), boxShadow: isDark ? "inset 0 1px 4px rgba(0,0,0,0.9)" : "inset 0 1px 3px rgba(0,0,0,0.15)", overflow: "visible" }}>
                            <div className="absolute inset-0 rounded-full overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] ease-out" style={{ width: `${pct}%`, transitionDuration: "400ms", background: `linear-gradient(90deg, ${hexToRgba(col, isDark ? 0.1 : 0.2)} 0%, ${hexToRgba(col, isDark ? 0.4 : 0.6)} 20%, ${hexToRgba(col, isDark ? 0.75 : 0.9)} 55%, ${col} 100%)`, boxShadow: `0 0 12px ${glow}, 0 0 24px ${glowSoft}` }}>
                                <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none"><svg className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave" viewBox="0 0 1200 20" preserveAspectRatio="none"><path d="M 0 10 Q 100 3, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10 L 1200 20 L 0 20 Z" fill={isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)"} /><path d="M 0 10 Q 100 5, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10" fill="none" stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)"} strokeWidth="1.2" /></svg></div>
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 mix-blend-overlay pointer-events-none" style={{ height: "30%" }}><div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" /></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Turbidity */}
                    <div className={`p-2.5 rounded-lg border flex flex-col justify-between min-h-[60px] ${isDark ? "bg-[#14151b] border-slate-900 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-900"}`}>
                      <div className="flex justify-between items-start">
                        <span className={`text-[10px] uppercase font-black ${isDark ? "text-slate-555" : "text-slate-900"}`}>Turbidity</span>
                        <span className={`text-[9px] font-bold ${isDark ? "text-slate-655" : "text-slate-700"}`}>NTU</span>
                      </div>
                      <span className={`text-lg font-black mt-1 ${isDark ? "text-white" : "text-slate-900"}`}>{currentTurbidity.toFixed(1)}</span>
                      {(() => {
                        const pct = Math.min(100, (currentTurbidity / 12) * 100);
                        const col = "#ec4899";
                        const glow = hexToRgba(col, 0.85);
                        const glowSoft = hexToRgba(col, 0.45);
                        return (
                          <div className="relative h-2.5 rounded-full mt-1.5 border" style={{ backgroundColor: isDark ? "#07080f" : "#e2e8f0", borderColor: hexToRgba(col, isDark ? 0.3 : 0.5), boxShadow: isDark ? "inset 0 1px 4px rgba(0,0,0,0.9)" : "inset 0 1px 3px rgba(0,0,0,0.15)", overflow: "visible" }}>
                            <div className="absolute inset-0 rounded-full overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] ease-out" style={{ width: `${pct}%`, transitionDuration: "400ms", background: `linear-gradient(90deg, ${hexToRgba(col, isDark ? 0.1 : 0.2)} 0%, ${hexToRgba(col, isDark ? 0.4 : 0.6)} 20%, ${hexToRgba(col, isDark ? 0.75 : 0.9)} 55%, ${col} 100%)`, boxShadow: `0 0 12px ${glow}, 0 0 24px ${glowSoft}` }}>
                                <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none"><svg className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave" viewBox="0 0 1200 20" preserveAspectRatio="none"><path d="M 0 10 Q 100 3, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10 L 1200 20 L 0 20 Z" fill={isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)"} /><path d="M 0 10 Q 100 5, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10" fill="none" stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)"} strokeWidth="1.2" /></svg></div>
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 mix-blend-overlay pointer-events-none" style={{ height: "30%" }}><div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" /></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Light PPFD */}
                    <div className={`p-2.5 rounded-lg border flex flex-col justify-between min-h-[60px] ${isDark ? "bg-[#14151b] border-slate-900 text-slate-300" : "bg-slate-50 border-slate-200 text-slate-900"}`}>
                      <div className="flex justify-between items-start">
                        <span className={`text-[10px] uppercase font-black ${isDark ? "text-slate-555" : "text-slate-900"}`}>Light PPFD</span>
                        <span className={`text-[9px] font-bold ${isDark ? "text-slate-655" : "text-slate-700"}`}>µmol</span>
                      </div>
                      <span className={`text-lg font-black mt-1 ${isDark ? "text-white" : "text-slate-900"}`}>{environmentalStats.ledIntensity}</span>
                      {(() => {
                        const pct = Math.min(100, (environmentalStats.ledIntensity / 400) * 100);
                        const col = "#a3e635";
                        const glow = hexToRgba(col, 0.85);
                        const glowSoft = hexToRgba(col, 0.45);
                        return (
                          <div className="relative h-2.5 rounded-full mt-1.5 border" style={{ backgroundColor: isDark ? "#07080f" : "#e2e8f0", borderColor: hexToRgba(col, isDark ? 0.3 : 0.5), boxShadow: isDark ? "inset 0 1px 4px rgba(0,0,0,0.9)" : "inset 0 1px 3px rgba(0,0,0,0.15)", overflow: "visible" }}>
                            <div className="absolute inset-0 rounded-full overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] ease-out" style={{ width: `${pct}%`, transitionDuration: "400ms", background: `linear-gradient(90deg, ${hexToRgba(col, isDark ? 0.1 : 0.2)} 0%, ${hexToRgba(col, isDark ? 0.4 : 0.6)} 20%, ${hexToRgba(col, isDark ? 0.75 : 0.9)} 55%, ${col} 100%)`, boxShadow: `0 0 12px ${glow}, 0 0 24px ${glowSoft}` }}>
                                <div className="absolute inset-0 overflow-hidden rounded-full pointer-events-none"><svg className="absolute top-0 left-0 h-full w-[200%] animate-plasma-wave" viewBox="0 0 1200 20" preserveAspectRatio="none"><path d="M 0 10 Q 100 3, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10 L 1200 20 L 0 20 Z" fill={isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)"} /><path d="M 0 10 Q 100 5, 200 10 T 400 10 T 600 10 T 800 10 T 1000 10 T 1200 10" fill="none" stroke={isDark ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)"} strokeWidth="1.2" /></svg></div>
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 mix-blend-overlay pointer-events-none" style={{ height: "30%" }}><div className="w-full h-full bg-gradient-to-b from-transparent via-white/90 to-transparent" /></div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                  </div>
                </div>

                {/* Growth Potential Card */}
                <div className={`border-2 rounded-lg p-4 flex flex-col justify-between shrink-0 ${isDark ? "bg-[#12141c]/60 border-slate-700 shadow-md" : "bg-white border-slate-300 shadow-md"}`} id="growth-potential-card">
                  <span className={`text-[11px] font-black uppercase tracking-wider ${isDark ? "text-slate-500" : "text-slate-900"}`}>Growth Potential</span>
                  <strong className={`mt-1 block text-3xl font-black ${isDark ? "text-white" : "text-slate-900"}`}>
                    {scenario === "Algae Bloom" && metrics.growthPotential !== undefined
                      ? Math.round(metrics.growthPotential)
                      : Math.round(lettuceAssessment.growthFactor * 100)}<span className={`text-xs font-bold ${isDark ? "text-slate-500" : "text-slate-700"}`}>%</span>
                  </strong>
                </div>

                {/* Solution Strength Card */}
                <div className={`border-2 rounded-lg p-4 flex flex-col justify-between shrink-0 ${isDark ? "bg-[#12141c]/60 border-slate-700 shadow-md" : "bg-white border-slate-300 shadow-md"}`} id="solution-strength-card">
                  <span className={`text-[11px] font-black uppercase tracking-wider ${isDark ? "text-slate-500" : "text-slate-900"}`}>Solution Strength</span>
                  <strong className={`mt-1 block text-3xl font-black ${isDark ? "text-white" : "text-slate-900"}`}>
                    {Math.round(lettuceAssessment.solutionStrength * 100)}<span className={`text-xs font-bold ${isDark ? "text-slate-500" : "text-slate-700"}`}>% full</span>
                  </strong>
                </div>

                {/* Antioxidant Focus Card */}
                <div className={`border-2 rounded-lg p-4 flex flex-col justify-between shrink-0 ${isDark ? "bg-[#12141c]/60 border-slate-700 shadow-md" : "bg-white border-slate-300 shadow-md"}`} id="antioxidant-focus-card">
                  <span className={`text-[11px] font-black uppercase tracking-wider ${isDark ? "text-slate-500" : "text-slate-900"}`}>Antioxidant Focus</span>
                  <strong className={`mt-1 block text-3xl font-black ${isDark ? "text-white" : "text-slate-900"}`}>
                    {Math.round(lettuceAssessment.antioxidantFactor * 100)}<span className={`text-xs font-bold ${isDark ? "text-slate-500" : "text-slate-700"}`}>%</span>
                  </strong>
                </div>
 
                {/* Timeline Console */}
                <div className={`flex-1 border-2 rounded-lg p-3.5 flex flex-col space-y-2 min-h-[140px] overflow-hidden ${isDark ? "bg-[#12141c]/60 border-slate-700 shadow-md" : "bg-white border-slate-300 shadow-md"}`} id="simulation-timeline-card">
                  <span className={`text-xs font-extrabold uppercase tracking-wider ${isDark ? "text-yellow-500" : "text-amber-700"}`}>
                    Simulation Timeline Log
                  </span>
                  <div className={`flex-1 p-3 rounded overflow-y-auto text-xs font-mono space-y-2.5 animate-fade-in border ${isDark ? "bg-slate-900 border-slate-800" : "bg-slate-50 border-slate-300 shadow-inner"}`} id="timeline-logs-viewport">
                    {timeline.map((log, idx) => {
                      const timestamp = log.slice(0, 7);
                      const message = log.slice(7).trim();

                      let badgeText = "";
                      let badgeClass = "";

                      if (message.toLowerCase().includes("algae")) {
                        badgeText = "ALGAE";
                        badgeClass = isDark ? "bg-emerald-950 text-emerald-400 border-emerald-800" : "bg-emerald-100 text-emerald-800 border-emerald-300";
                      } else if (message.toLowerCase().includes("pump") || message.toLowerCase().includes("cutoff")) {
                        badgeText = "PUMP FAIL";
                        badgeClass = isDark ? "bg-red-950 text-red-400 border-red-800" : "bg-red-100 text-red-800 border-red-300";
                      } else if (message.toLowerCase().includes("tipburn")) {
                        badgeText = "TIPBURN";
                        badgeClass = isDark ? "bg-amber-950 text-amber-400 border-amber-800" : "bg-amber-100 text-amber-800 border-amber-300";
                      } else if (message.toLowerCase().includes("decay")) {
                        badgeText = "DECAY";
                        badgeClass = isDark ? "bg-purple-950 text-purple-400 border-purple-800" : "bg-purple-100 text-purple-800 border-purple-300";
                      } else if (message.toLowerCase().includes("dosing") || message.toLowerCase().includes("auto-correct")) {
                        badgeText = "DOSER";
                        badgeClass = isDark ? "bg-blue-950 text-blue-400 border-blue-800" : "bg-blue-100 text-blue-800 border-blue-300";
                      }

                      return (
                        <div key={`log-row-${idx}`} className={`leading-relaxed border-l-2 pl-2.5 flex items-center gap-1.5 transition-all duration-300 ${isDark ? "border-slate-700 hover:border-lime-400" : "border-slate-300 hover:border-emerald-600"}`}>
                          <span className={`font-mono font-black shrink-0 ${isDark ? "text-lime-400" : "text-emerald-800"}`}>{timestamp}</span>
                          {badgeText && (
                            <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded border shrink-0 tracking-wider ${badgeClass}`}>
                              {badgeText}
                            </span>
                          )}
                          <span className={`font-bold ${isDark ? "text-sky-300" : "text-slate-900"}`}>{message}</span>
                        </div>
                      );
                    })}
                    <div ref={timelineEndRef} />
                  </div>
                </div>

              </div>

            </div>

        </section>
      </main>

    </div>
  );
}

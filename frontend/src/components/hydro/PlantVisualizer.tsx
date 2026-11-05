import {
  NormalGrowthVisualizer,
  TipburnRiskVisualizer,
  AlgaeBloomVisualizer,
  PumpFailureVisualizer,
  UnattendedDecayVisualizer,
  SpinachNormalGrowthVisualizer,
  TomatoNormalGrowthVisualizer,
  CorianderNormalGrowthVisualizer,
  BasilNormalGrowthVisualizer,
} from "./animations";
import type { LettuceEnvironmentalStats, LettuceMetrics } from "../../types";

export type PlantType = "Lettuce" | "Spinach" | "Tomato" | "Coriander" | "Basil";

interface PlantVisualizerProps {
  scenario?: string;
  plantType?: PlantType;
  stats: LettuceEnvironmentalStats;
  metrics: LettuceMetrics;
  reservoirLevel?: number;
  pumpRunning: boolean;
  onHarvest?: () => void;
  animationSpeed?: number;
}

export default function PlantVisualizer({
  scenario = "Normal Growth (Baseline)",
  plantType = "Lettuce",
  stats,
  metrics,
  reservoirLevel,
  pumpRunning,
  onHarvest,
  animationSpeed = 1,
}: PlantVisualizerProps) {
  const normalizedScenario = scenario.toLowerCase();

  // ── Spinach plant routing ─────────────────────────────────────────────
  if (plantType === "Spinach") {
    return (
      <SpinachNormalGrowthVisualizer
        stats={stats}
        metrics={metrics}
        reservoirLevel={reservoirLevel}
        pumpRunning={pumpRunning}
        onHarvest={onHarvest}
        animationSpeed={animationSpeed}
      />
    );
  }

  // ── Tomato plant routing ──────────────────────────────────────────────
  if (plantType === "Tomato") {
    return (
      <TomatoNormalGrowthVisualizer
        stats={stats}
        metrics={metrics}
        reservoirLevel={reservoirLevel}
        pumpRunning={pumpRunning}
        onHarvest={onHarvest}
        animationSpeed={animationSpeed}
      />
    );
  }

  // ── Coriander plant routing ───────────────────────────────────────────
  if (plantType === "Coriander") {
    return (
      <CorianderNormalGrowthVisualizer
        stats={stats}
        metrics={metrics}
        reservoirLevel={reservoirLevel}
        pumpRunning={pumpRunning}
        onHarvest={onHarvest}
        animationSpeed={animationSpeed}
      />
    );
  }

  // ── Basil plant routing ───────────────────────────────────────────────
  if (plantType === "Basil") {
    return (
      <BasilNormalGrowthVisualizer
        stats={stats}
        metrics={metrics}
        reservoirLevel={reservoirLevel}
        pumpRunning={pumpRunning}
        onHarvest={onHarvest}
        animationSpeed={animationSpeed}
      />
    );
  }

  // ── Lettuce routing (default) ─────────────────────────────────────────
  if (normalizedScenario.includes("unattended")) {
    return (
      <UnattendedDecayVisualizer
        stats={stats}
        metrics={metrics}
        reservoirLevel={reservoirLevel}
        pumpRunning={pumpRunning}
        animationSpeed={animationSpeed}
      />
    );
  }

  if (normalizedScenario.includes("tipburn")) {
    return (
      <TipburnRiskVisualizer
        stats={stats}
        metrics={metrics}
        reservoirLevel={reservoirLevel}
        pumpRunning={pumpRunning}
        onHarvest={onHarvest}
        animationSpeed={animationSpeed}
      />
    );
  }

  if (normalizedScenario.includes("algae")) {
    return (
      <AlgaeBloomVisualizer
        stats={stats}
        metrics={metrics}
        reservoirLevel={reservoirLevel}
        pumpRunning={pumpRunning}
        onHarvest={onHarvest}
        animationSpeed={animationSpeed}
      />
    );
  }

  if (normalizedScenario.includes("pump failure") || normalizedScenario.includes("cutoff")) {
    return (
      <PumpFailureVisualizer
        stats={stats}
        metrics={metrics}
        reservoirLevel={reservoirLevel}
        pumpRunning={pumpRunning}
        onHarvest={onHarvest}
        animationSpeed={animationSpeed}
      />
    );
  }

  // Default Baseline: Lettuce Normal Growth
  return (
    <NormalGrowthVisualizer
      stats={stats}
      metrics={metrics}
      reservoirLevel={reservoirLevel}
      pumpRunning={pumpRunning}
      onHarvest={onHarvest}
      animationSpeed={animationSpeed}
    />
  );
}


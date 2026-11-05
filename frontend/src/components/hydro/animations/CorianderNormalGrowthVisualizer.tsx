import { useMemo, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import type { LettuceEnvironmentalStats, LettuceMetrics } from "../../../types";
import { useTheme } from "../../ThemeProvider";

export interface ScenarioVisualizerProps {
  stats: LettuceEnvironmentalStats;
  metrics: LettuceMetrics & { leafType?: string; umbelFlowerCount?: number };
  reservoirLevel?: number;
  pumpRunning: boolean;
  onHarvest?: () => void;
  animationSpeed?: number;
}

/**
 * Coriander (Cilantro) SVG Visualizer
 *
 * Distinct botanical characteristics rendered:
 *  - Delicate, slender branching habit with basal rosette.
 *  - Basal leaves: Distinct 3-lobed fan-shaped leaflets with serrated margins.
 *  - Upper leaves (bolting): Finely divided, thread-like feathery dissected leaves.
 *  - Bolting inflorescence: Elongated central flower stalks terminating in compound
 *    white-to-pale-pink floral umbels with radiating rays.
 *  - Roots: Slender central taproot with fine fibrous lateral rootlets.
 */
export default function CorianderNormalGrowthVisualizer({
  stats,
  metrics,
  reservoirLevel: _reservoirLevel,
  pumpRunning,
  onHarvest,
  animationSpeed = 1,
}: ScenarioVisualizerProps) {
  const { theme: _theme } = useTheme();
  const [zoom, setZoom] = useState(1.0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const scaledSpeed = Math.sqrt(animationSpeed);
  const { ledIntensity, airTemp, targetPH } = stats;
  const { stage, leafCount, rootLength, age, health } = metrics;

  // Bolting evaluation: Coriander bolts quickly if airTemp > 22°C, waterTemp > 21°C, or age > 38
  const isBolting = airTemp > 22 || age > 38 || (metrics as any).boltingRisk > 0.45;
  const boltingProgress = isBolting
    ? Math.min(1.0, Math.max(0, (age - 25) / 18) + Math.max(0, (airTemp - 22) / 6))
    : 0;

  // Coriander leaf color
  const leafColor = useMemo(() => {
    if (health <= 5) return "#1c1917";
    if (health <= 25) return "#451a03";
    if (health <= 50) return "#713f12";
    if (targetPH > 7.4 || health <= 70) return "#84cc16"; // chlorotic
    if (targetPH > 7.0 || health <= 85) return "#22c55e";
    return "#15803d"; // Healthy vibrant cilantro green
  }, [health, targetPH]);

  const petioleColor = useMemo(() => {
    if (health <= 30) return "#57534e";
    return "#4ade80"; // Bright light green slender petioles
  }, [health]);

  // Petiole and leaf layout
  const stalks = useMemo(() => {
    const list: Array<{
      id: number;
      angle: number;
      length: number;
      curve: number;
      isUpperFeathery: boolean;
    }> = [];
    const maxStalks = Math.min(leafCount || 4, 18);
    let decayFactor = 1.0;
    if (health <= 20) decayFactor = 0.55;
    else if (health <= 50) decayFactor = 0.75;
    else if (health <= 80) decayFactor = 0.90;

    for (let i = 0; i < maxStalks; i++) {
      // Fan out radially around base
      const angle = -75 + (i / Math.max(1, maxStalks - 1)) * 150 + ((i % 3) - 1) * 8;
      const progress = i / Math.max(1, maxStalks);
      const isUpper = isBolting && boltingProgress > 0.3 && i >= maxStalks - 6;
      const len = (35 + progress * 55) * (0.5 + Math.min(1.0, age / 30) * 0.6) * decayFactor;
      const curve = (i % 2 === 0 ? 1 : -1) * (10 + progress * 15);

      list.push({
        id: i,
        angle,
        length: len,
        curve,
        isUpperFeathery: isUpper,
      });
    }
    return list;
  }, [leafCount, health, age, isBolting, boltingProgress]);

  // Roots: Slender taproot + fine branching filaments
  const rootPaths = useMemo(() => {
    const paths: string[] = [];
    const len = rootLength || 3.0;
    const maxDepth = Math.max(25, Math.min(85, 20 + len * 2.8));
    // Main taproot
    paths.push(`M 200 240 Q ${200 + Math.sin(len) * 3} ${240 + maxDepth * 0.5} 200 ${240 + maxDepth}`);
    // Fine lateral filaments
    paths.push(`M 200 246 Q 185 255 174 ${240 + maxDepth * 0.5}`);
    paths.push(`M 200 246 Q 215 255 226 ${240 + maxDepth * 0.5}`);
    if (len > 3) {
      paths.push(`M 200 255 Q 180 268 165 ${240 + maxDepth * 0.72}`);
      paths.push(`M 200 255 Q 220 268 235 ${240 + maxDepth * 0.72}`);
      paths.push(`M 200 266 Q 188 280 178 ${240 + maxDepth * 0.88}`);
      paths.push(`M 200 266 Q 212 280 222 ${240 + maxDepth * 0.88}`);
    }
    return paths;
  }, [rootLength]);

  // Bolting flower stem
  const boltHeight = isBolting ? Math.min(135, boltingProgress * 150) : 0;
  const umbelRays = [
    { angle: -35, len: 26 },
    { angle: -20, len: 32 },
    { angle: 0, len: 35 },
    { angle: 20, len: 32 },
    { angle: 35, len: 26 },
  ];

  const isReady = age >= 28 && health > 40;
  // Stable, fixed viewport across ALL stages — root and channel never jump
  const viewBoxString = useMemo(() => {
    if (zoom === 1.0) return "0 10 400 360";
    const w = 400 / zoom;
    const h = 360 / zoom;
    const cx = 200;
    const cy = 190;
    const minX = Math.max(0, Math.min(400 - w, cx - w / 2));
    const minY = Math.max(0, Math.min(370 - h, cy - h / 2));
    return `${minX} ${minY} ${w} ${h}`;
  }, [zoom]);

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-[#090a0f] p-8 flex flex-col items-center justify-center select-none animate-in fade-in duration-200"
          : "relative w-full h-full overflow-hidden flex items-center justify-center select-none"
      }
    >
      <div className="absolute inset-0 bg-[radial-gradient(#15803d1a_1px,transparent_1px)] [background-size:12px_12px] pointer-events-none opacity-40" />

      {/* Phase badge */}
      {!isBolting && (
        <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-md bg-emerald-950/90 border border-emerald-600/50 text-emerald-300 font-mono text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
          <span>Coriander: {stage}</span>
        </div>
      )}

      {/* Bolting Warning Badge */}
      {isBolting && (
        <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-md bg-amber-950/90 border border-amber-500/60 text-amber-300 font-mono text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping inline-block" />
          <span>⚠️ Bolting & Floral Umbels ({(boltingProgress * 100).toFixed(0)}%)</span>
        </div>
      )}

      {/* Harvest Ready Indicator */}
      {isReady && onHarvest && (
        <button
          onClick={onHarvest}
          className="absolute top-2.5 right-12 z-10 px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow cursor-pointer transition-all active:scale-95 animate-pulse"
        >
          <span>✂</span> Harvest Cilantro
        </button>
      )}

      {/* Viewport Zoom & Fullscreen Controls */}
      <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1.5 bg-slate-900/80 backdrop-blur-md p-1 rounded-lg border border-slate-700/60 shadow">
        <button
          onClick={() => setZoom((z) => Math.max(0.6, parseFloat((z - 0.2).toFixed(1))))}
          className="w-5 h-5 rounded flex items-center justify-center text-slate-300 hover:text-white font-mono text-xs font-black cursor-pointer"
          title="Zoom Out"
        >
          -
        </button>
        <span className="text-[9px] font-mono font-bold text-slate-400 w-8 text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          onClick={() => setZoom((z) => Math.min(2.0, parseFloat((z + 0.2).toFixed(1))))}
          className="w-5 h-5 rounded flex items-center justify-center text-slate-300 hover:text-white font-mono text-xs font-black cursor-pointer"
          title="Zoom In"
        >
          +
        </button>
        <div className="w-[1px] h-3 bg-slate-700 mx-0.5" />
        <button
          onClick={() => setIsFullscreen(!isFullscreen)}
          className="w-5 h-5 rounded flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
          title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
        >
          {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
        </button>
      </div>

      {/* Main SVG Graphic */}
      <svg
        viewBox={viewBoxString}
        className="w-full h-full max-w-[420px] max-h-[420px] transition-all duration-300 pointer-events-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <filter id="corianderGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <linearGradient id="corianderPetioleGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#86efac" />
            <stop offset="100%" stopColor="#16a34a" />
          </linearGradient>
        </defs>

        {/* LED Grow Light Glow */}
        {ledIntensity > 20 && (
          <ellipse
            cx="200"
            cy="120"
            rx="160"
            ry="75"
            fill="url(#corianderGrowLight)"
            opacity={Math.min(0.65, (ledIntensity / 400) * 0.65)}
          />
        )}
        <radialGradient id="corianderGrowLight" cx="50%" cy="30%" r="50%">
          <stop offset="0%" stopColor="#86efac" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
        </radialGradient>

        {/* NFT Channel & Net Cup */}
        <g id="nft-channel-holder">
          <rect x="30" y="240" width="340" height="90" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="2.5" />
          <rect x="50" y="240" width="300" height="8" fill="#1e293b" />
          <path d="M 182 240 L 218 240 L 212 263 L 188 263 Z" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
          <rect x="186" y="236" width="28" height="18" rx="2" fill="#57534e" opacity="0.85" />
          {/* Water Film Flow */}
          <path d="M 40 310 Q 200 315 360 310 L 360 323 L 40 323 Z" fill="#0284c7" opacity="0.85" />
          {pumpRunning && (
            <path
              d="M 40 310 Q 200 315 360 310"
              fill="none"
              stroke="#67e8f9"
              strokeWidth="2"
              strokeDasharray="8,6"
              opacity={0.8}
            >
              <animate attributeName="stroke-dashoffset" values="0;-28" dur={`${1.2 / scaledSpeed}s`} repeatCount="indefinite" />
            </path>
          )}
        </g>

        {/* Roots */}
        <g id="coriander-roots">
          {rootPaths.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke="#f8fafc"
              strokeWidth={idx === 0 ? "2.2" : "1.2"}
              strokeLinecap="round"
              opacity={0.88}
            />
          ))}
        </g>

        {/* Coriander Canopy */}
        <g id="coriander-canopy">
          {age <= 5 ? (
            /* Dedicated Centered Sprout Rendering (Age <= 5) growing directly from stable root anchor at y=240 */
            <g id="coriander-sprout-stage">
              {/* Split Coriander Mericarp Seed */}
              <circle cx="200" cy="236" r="6.5" fill="#78350f" stroke="#ca8a04" strokeWidth="1.2" />
              <path d="M 200 230 L 200 242" stroke="#fde047" strokeWidth="1.0" strokeDasharray="1.5 1.5" />
              {/* Upright Vibrant Hypocotyl Stem growing tall & centered upwards to y=138 */}
              <path
                d="M 200 236 C 199 200, 197 165, 200 138"
                stroke="#4ade80"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              {/* Paired Oblong Cotyledons & Central Notched Leaflet Centered at y=138 */}
              <g transform="translate(200, 138)">
                <ellipse cx="-16" cy="-4" rx="16" ry="9" fill={leafColor} stroke="#0f172a" strokeWidth="1.0" transform="rotate(-18, -16, -4)" />
                <ellipse cx="16" cy="-4" rx="16" ry="9" fill={leafColor} stroke="#0f172a" strokeWidth="1.0" transform="rotate(18, 16, -4)" />
                {/* Emerging First Fan Leaflet in Center */}
                <path d="M 0 0 C -6 -6 -8 -15 0 -20 C 8 -15 6 -6 0 0 Z" fill={leafColor} stroke="#0f172a" strokeWidth="0.8" />
                <circle cx="-5" cy="-15" r="1.8" fill={leafColor} />
                <circle cx="5" cy="-15" r="1.8" fill={leafColor} />
                <circle cx="0" cy="-21" r="1.6" fill="#86efac" />
              </g>
            </g>
          ) : (
            <>
              {/* Base Crown anchored at y=240 */}
              <ellipse cx="200" cy="238" rx="6" ry="3.5" fill="#14532d" />

              {/* Radiating Petioles and Leaves growing from stable root anchor at y=240 */}
              {stalks.map((stk) => {
                const rad = (stk.angle * Math.PI) / 180;
                const endX = 200 + Math.sin(rad) * stk.length;
                const endY = 240 - Math.cos(rad) * stk.length;
                const ctrlX = 200 + Math.sin(rad) * (stk.length * 0.5) + stk.curve;
                const ctrlY = 240 - Math.cos(rad) * (stk.length * 0.5);

                return (
                  <g key={stk.id}>
                    {/* Slender Petiole Stem */}
                    <path
                      d={`M 200 240 Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
                      fill="none"
                      stroke={petioleColor}
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      opacity={0.9}
                    />

                    {/* Leaf Type Branching */}
                    {stk.isUpperFeathery ? (
                      // Bolting: Finely dissected feathery thread leaflets
                      <g transform={`translate(${endX}, ${endY}) rotate(${stk.angle})`}>
                        <line x1="0" y1="0" x2="-8" y2="-12" stroke={leafColor} strokeWidth="1.1" />
                        <line x1="0" y1="0" x2="8" y2="-12" stroke={leafColor} strokeWidth="1.1" />
                        <line x1="-8" y1="-12" x2="-14" y2="-18" stroke={leafColor} strokeWidth="0.8" />
                        <line x1="-8" y1="-12" x2="-4" y2="-18" stroke={leafColor} strokeWidth="0.8" />
                        <line x1="8" y1="-12" x2="4" y2="-18" stroke={leafColor} strokeWidth="0.8" />
                        <line x1="8" y1="-12" x2="14" y2="-18" stroke={leafColor} strokeWidth="0.8" />
                        <line x1="0" y1="-6" x2="0" y2="-20" stroke={leafColor} strokeWidth="0.9" />
                      </g>
                    ) : (
                      // Basal Fan Leaf: Distinct 3-lobed fan leaflet with serrated margins
                      <g transform={`translate(${endX}, ${endY}) rotate(${stk.angle})`}>
                        {/* Central Lobe */}
                        <path
                          d="M 0 0 C -4 -6 -6 -14 0 -18 C 6 -14 4 -6 0 0 Z"
                          fill={leafColor}
                          stroke="#0f172a"
                          strokeWidth="0.5"
                        />
                        {/* Left Fan Lobe */}
                        <path
                          d="M -1 -3 C -6 -5 -11 -11 -8 -15 C -4 -13 -2 -6 -1 -3 Z"
                          fill={leafColor}
                          stroke="#0f172a"
                          strokeWidth="0.5"
                        />
                        {/* Right Fan Lobe */}
                        <path
                          d="M 1 -3 C 6 -5 11 -11 8 -15 C 4 -13 2 -6 1 -3 Z"
                          fill={leafColor}
                          stroke="#0f172a"
                          strokeWidth="0.5"
                        />
                        {/* Serration notches */}
                        <circle cx="-5" cy="-14" r="1.1" fill={leafColor} />
                        <circle cx="0" cy="-18" r="1.2" fill={leafColor} />
                        <circle cx="5" cy="-14" r="1.1" fill={leafColor} />
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Central Bolting Flower Stalk and Compound Umbels */}
              {isBolting && boltHeight > 15 && (
                <g id="bolting-umbel-complex">
                  {/* Main Central Stalk */}
                  <line
                    x1="200"
                    y1="228"
                    x2="200"
                    y2={228 - boltHeight}
                    stroke="#4ade80"
                    strokeWidth="2.0"
                    strokeLinecap="round"
                  />

                  {/* Terminal Compound Umbel Dome */}
                  <g transform={`translate(200, ${228 - boltHeight})`}>
                    {/* Secondary Involucre Ring */}
                    <ellipse cx="0" cy="0" rx="3.5" ry="1.5" fill="#15803d" />

                    {/* Radiating Umbel Rays */}
                    {umbelRays.map((ray, idx) => {
                      const rad = (ray.angle * Math.PI) / 180;
                      const rx = Math.sin(rad) * ray.len;
                      const ry = -Math.cos(rad) * (ray.len * 0.7);

                      return (
                        <g key={idx}>
                          {/* Spoke Ray */}
                          <line x1="0" y1="0" x2={rx} y2={ry} stroke="#86efac" strokeWidth="0.8" />
                          {/* Umbellet (Cluster of tiny white/pink florets) */}
                          <circle cx={rx} cy={ry} r="3.2" fill="#ffffff" stroke="#fbcfe8" strokeWidth="0.5" />
                          <circle cx={rx - 1.8} cy={ry - 1.2} r="1.5" fill="#fef08a" />
                          <circle cx={rx + 1.8} cy={ry - 1.2} r="1.5" fill="#ffffff" />
                          <circle cx={rx} cy={ry - 2.2} r="1.6" fill="#fbcfe8" />
                        </g>
                      );
                    })}
                  </g>
                </g>
              )}
            </>
          )}
        </g>
      </svg>
    </div>
  );
}

import { useMemo, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import type { LettuceEnvironmentalStats, LettuceMetrics } from "../../../types";
import { useTheme } from "../../ThemeProvider";

export interface ScenarioVisualizerProps {
  stats: LettuceEnvironmentalStats;
  metrics: LettuceMetrics & { aromaIndex?: number; chillingInjuryIndex?: number; flowerSpikeCount?: number };
  reservoirLevel?: number;
  pumpRunning: boolean;
  onHarvest?: () => void;
  animationSpeed?: number;
}

/**
 * Sweet Basil (Ocimum basilicum) SVG Visualizer
 *
 * Distinct botanical characteristics rendered:
 *  - Prominent square stem habit (Lamiaceae family trait).
 *  - Opposite decussate leaf arrangement (paired leaves rotated 90° at successive nodes).
 *  - Broad, elliptical, glossy, convex cup-shaped (involute) leaves.
 *  - Terminal flower spikes at apex with tiers of miniature pale-violet/white blooms.
 *  - Chilling injury visualization: Black necrotic water-soaked patches on leaf surfaces.
 *  - Dense, healthy branching root system.
 */
export default function BasilNormalGrowthVisualizer({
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
  const { ledIntensity, airTemp, waterTemp, targetPH } = stats;
  const { stage, leafCount, rootLength, age, health } = metrics;

  // Chilling injury: Temperatures below 16°C trigger black water-soaked necrosis
  const isChilled = airTemp < 16 || waterTemp < 17 || ((metrics as any).chillingInjuryIndex && (metrics as any).chillingInjuryIndex > 0.3);
  const chillingIndex = isChilled
    ? Math.min(1.0, Math.max(0, (16 - airTemp) / 5) * 0.6 + Math.max(0, (17 - waterTemp) / 5) * 0.4)
    : 0;

  // Inflorescence (flowering): Mature basil produces terminal flower spikes
  const isFlowering = age > 34 || stage === "Mature" || (metrics as any).flowerSpikeCount > 0;
  const flowerSpikeHeight = isFlowering ? Math.min(45, (age - 34) * 4.5) : 0;

  // Basil leaf color: Rich emerald glossy green -> chlorotic yellow -> brown/black necrotic
  const leafColor = useMemo(() => {
    if (health <= 5) return "#1c1917";
    if (health <= 25) return "#451a03";
    if (isChilled && chillingIndex > 0.5) return "#27272a"; // Chilling blackening
    if (health <= 50) return "#713f12";
    if (targetPH > 7.3 || health <= 70) return "#84cc16"; // Mg/Fe chlorosis
    if (targetPH > 6.8 || health <= 85) return "#22c55e";
    return "#15803d"; // Healthy glossy dark basil green
  }, [health, targetPH, isChilled, chillingIndex]);

  // Leaf pair tiers: Decussate pairs (opposite, alternating 90 degrees)
  const leafPairs = useMemo(() => {
    const pairs: Array<{
      id: number;
      stemY: number;
      width: number;
      height: number;
      angle: number;
      cuppingDepth: number;
      hasBlackSpots: boolean;
    }> = [];

    const totalPairs = Math.max(2, Math.min(14, Math.round(leafCount / 2)));
    let decayFactor = 1.0;
    if (health <= 20) decayFactor = 0.55;
    else if (health <= 50) decayFactor = 0.75;
    else if (health <= 80) decayFactor = 0.90;

    const baseStemHeight = Math.min(150, 25 + age * 3.2);
    const startY = 240;

    for (let i = 0; i < totalPairs; i++) {
      const nodeY = startY - ((i + 1) / (totalPairs + 1)) * baseStemHeight;
      // Decussate alternation: Even tiers point left-right (angle ~0), odd tiers point angled (~40/-40)
      const isOddTier = i % 2 === 1;
      const progress = i / totalPairs;
      const leafW = (18 + (1 - progress * 0.4) * 22) * decayFactor;
      const leafH = (14 + (1 - progress * 0.4) * 16) * decayFactor;
      const angle = isOddTier ? 32 : 12;

      pairs.push({
        id: i,
        stemY: nodeY,
        width: leafW,
        height: leafH,
        angle,
        cuppingDepth: Math.max(2, 6 - progress * 2),
        hasBlackSpots: isChilled && (chillingIndex > 0.3 || health < 65),
      });
    }
    return pairs;
  }, [leafCount, health, age, isChilled, chillingIndex]);

  // Roots: Vigorous fibrous network
  const rootPaths = useMemo(() => {
    const paths: string[] = [];
    const len = rootLength || 3.0;
    const maxDepth = Math.max(25, Math.min(85, 22 + len * 2.8));

    paths.push(`M 200 240 Q ${200 + Math.sin(len) * 3} ${240 + maxDepth * 0.5} 200 ${240 + maxDepth}`);
    paths.push(`M 198 245 Q 182 258 168 ${240 + maxDepth * 0.65}`);
    paths.push(`M 202 245 Q 218 258 232 ${240 + maxDepth * 0.65}`);
    if (len > 3) {
      paths.push(`M 195 254 Q 176 270 162 ${240 + maxDepth * 0.82}`);
      paths.push(`M 205 254 Q 224 270 238 ${240 + maxDepth * 0.82}`);
      paths.push(`M 197 264 Q 184 282 174 ${240 + maxDepth * 0.92}`);
      paths.push(`M 203 264 Q 216 282 226 ${240 + maxDepth * 0.92}`);
    }
    return paths;
  }, [rootLength]);

  const isReady = age >= 25 && health > 40;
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

  const currentStemTop = Math.max(65, 240 - Math.min(150, 25 + age * 3.2));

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
      {!isChilled && (
        <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-md bg-emerald-950/90 border border-emerald-600/50 text-emerald-300 font-mono text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
          <span>Sweet Basil: {stage}</span>
        </div>
      )}

      {/* Chilling Warning Badge */}
      {isChilled && (
        <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-md bg-blue-950/90 border border-blue-500/60 text-blue-300 font-mono text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-ping inline-block" />
          <span>❄ Chilling Shock Injury ({(chillingIndex * 100).toFixed(0)}%)</span>
        </div>
      )}

      {/* Harvest Ready Indicator */}
      {isReady && onHarvest && (
        <button
          onClick={onHarvest}
          className="absolute top-2.5 right-12 z-10 px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow cursor-pointer transition-all active:scale-95 animate-pulse"
        >
          <span>✂</span> Harvest Basil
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
          {/* Glossy Leaf Gradient */}
          <linearGradient id="basilGlossGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4ade80" stopOpacity="0.4" />
            <stop offset="60%" stopColor="#15803d" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#052e16" stopOpacity="0.5" />
          </linearGradient>
          {/* Square stem gradient */}
          <linearGradient id="basilStemGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#166534" />
            <stop offset="50%" stopColor="#4ade80" />
            <stop offset="100%" stopColor="#14532d" />
          </linearGradient>
        </defs>

        {/* LED Grow Light Glow */}
        {ledIntensity > 20 && (
          <ellipse
            cx="200"
            cy="110"
            rx="160"
            ry="75"
            fill="url(#basilGrowLight)"
            opacity={Math.min(0.7, (ledIntensity / 400) * 0.7)}
          />
        )}
        <radialGradient id="basilGrowLight" cx="50%" cy="30%" r="50%">
          <stop offset="0%" stopColor="#4ade80" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#16a34a" stopOpacity="0" />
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
        <g id="basil-roots">
          {rootPaths.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke="#f8fafc"
              strokeWidth={idx === 0 ? "2.4" : "1.3"}
              strokeLinecap="round"
              opacity={0.9}
            />
          ))}
        </g>

        {/* Basil Canopy */}
        <g id="basil-canopy">
          {age <= 5 ? (
            /* Dedicated Centered Sprout Rendering (Age <= 5) growing directly from stable root anchor at y=240 */
            <g id="basil-sprout-stage">
              {/* Mucilaginous Gel Aura around seed */}
              <circle cx="200" cy="236" r="16" fill="#a855f7" fillOpacity={0.22} stroke="#c084fc" strokeWidth="1.2" strokeDasharray="2 2" />
              {/* Dark Seed Body */}
              <circle cx="200" cy="236" r="6.5" fill="#18181b" stroke="#3f3f46" strokeWidth="1.2" />
              {/* Upright Vibrant Hypocotyl Stem growing tall & centered upwards from seed to y=138 */}
              <path
                d="M 200 236 C 199 200, 198 165, 200 138"
                stroke="#4ade80"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              {/* Paired Glossy Green Cotyledons Centered at y=138 */}
              <g transform="translate(200, 138)">
                <ellipse cx="-18" cy="-5" rx="18" ry="11" fill={leafColor} stroke="#0f172a" strokeWidth="1.0" transform="rotate(-15, -18, -5)" />
                <ellipse cx="-18" cy="-5" rx="18" ry="11" fill="url(#basilGlossGrad)" />
                <ellipse cx="18" cy="-5" rx="18" ry="11" fill={leafColor} stroke="#0f172a" strokeWidth="1.0" transform="rotate(15, 18, -5)" />
                <ellipse cx="18" cy="-5" rx="18" ry="11" fill="url(#basilGlossGrad)" />
                {/* Emerging true leaf bud */}
                <circle cx="0" cy="-9" r="4.0" fill="#86efac" />
                <circle cx="0" cy="-12" r="2.5" fill="#4ade80" />
              </g>
            </g>
          ) : (
            <>
              {/* Main Upright Square Stem growing from stable root anchor at y=240 */}
              <line
                x1="200"
                y1="240"
                x2="200"
                y2={currentStemTop}
                stroke="url(#basilStemGrad)"
                strokeWidth="5.0"
                strokeLinecap="round"
              />

              {/* Decussate Leaf Pairs */}
              {leafPairs.map((tier) => {
                const y = tier.stemY;
                const w = tier.width;
                const h = tier.height;
                const rot = tier.angle;

                return (
                  <g key={tier.id} transform={`translate(200, ${y})`}>
                    {/* Node Ring */}
                    <ellipse cx="0" cy="0" rx="3.5" ry="2" fill="#166534" />

                    {/* Left Leaf (Convex Cup-shaped) */}
                    <g transform={`rotate(${-rot}) translate(${-w - 4}, ${-h * 0.5})`}>
                      {/* Fleshy cupped body */}
                      <path
                        d={`M ${w} ${h * 0.5} Q ${w * 0.6} 0 0 ${h * 0.4} C ${w * 0.2} ${h} ${w * 0.7} ${h * 0.9} ${w} ${h * 0.5} Z`}
                        fill={leafColor}
                        stroke="#0f172a"
                        strokeWidth="0.8"
                      />
                      {/* Glossy Convex Sheen Overlay */}
                      <path
                        d={`M ${w} ${h * 0.5} Q ${w * 0.6} 0 0 ${h * 0.4} C ${w * 0.2} ${h} ${w * 0.7} ${h * 0.9} ${w} ${h * 0.5} Z`}
                        fill="url(#basilGlossGrad)"
                      />
                      {/* Prominent Leaf Veins */}
                      <path
                        d={`M ${w} ${h * 0.5} Q ${w * 0.5} ${h * 0.4} 2 ${h * 0.4}`}
                        fill="none"
                        stroke="#86efac"
                        strokeWidth="0.8"
                        opacity="0.6"
                      />
                      {/* Chilling injury necrotic black spots */}
                      {tier.hasBlackSpots && (
                        <>
                          <circle cx={w * 0.4} cy={h * 0.3} r="2.8" fill="#18181b" opacity="0.85" />
                          <circle cx={w * 0.6} cy={h * 0.6} r="2.2" fill="#18181b" opacity="0.85" />
                          <circle cx={w * 0.25} cy={h * 0.5} r="1.8" fill="#27272a" opacity="0.8" />
                        </>
                      )}
                    </g>

                    {/* Right Leaf (Convex Cup-shaped) */}
                    <g transform={`rotate(${rot}) translate(4, ${-h * 0.5})`}>
                      <path
                        d={`M 0 ${h * 0.5} Q ${w * 0.4} 0 ${w} ${h * 0.4} C ${w * 0.8} ${h} ${w * 0.3} ${h * 0.9} 0 ${h * 0.5} Z`}
                        fill={leafColor}
                        stroke="#0f172a"
                        strokeWidth="0.8"
                      />
                      <path
                        d={`M 0 ${h * 0.5} Q ${w * 0.4} 0 ${w} ${h * 0.4} C ${w * 0.8} ${h} ${w * 0.3} ${h * 0.9} 0 ${h * 0.5} Z`}
                        fill="url(#basilGlossGrad)"
                      />
                      <path
                        d={`M 0 ${h * 0.5} Q ${w * 0.5} ${h * 0.4} ${w - 2} ${h * 0.4}`}
                        fill="none"
                        stroke="#86efac"
                        strokeWidth="0.8"
                        opacity="0.6"
                      />
                      {tier.hasBlackSpots && (
                        <>
                          <circle cx={w * 0.5} cy={h * 0.35} r="2.6" fill="#18181b" opacity="0.85" />
                          <circle cx={w * 0.3} cy={h * 0.65} r="2.0" fill="#18181b" opacity="0.85" />
                          <circle cx={w * 0.75} cy={h * 0.45} r="1.7" fill="#27272a" opacity="0.8" />
                        </>
                      )}
                    </g>
                  </g>
                );
              })}

              {/* Terminal Flower Inflorescence Spire */}
              {isFlowering && flowerSpikeHeight > 5 && (
                <g id="basil-flower-spire" transform={`translate(200, ${currentStemTop})`}>
                  {/* Central Spire Stem */}
                  <line x1="0" y1="0" x2="0" y2={-flowerSpikeHeight} stroke="#16a34a" strokeWidth="2.0" strokeLinecap="round" />

                  {/* Tiers of miniature white & lavender flowers */}
                  {[1, 2, 3].map((tierIdx) => {
                    const spY = -(tierIdx / 3.5) * flowerSpikeHeight;
                    return (
                      <g key={tierIdx} transform={`translate(0, ${spY})`}>
                        {/* Whorl bracts */}
                        <ellipse cx="0" cy="0" rx="5" ry="1.2" fill="#14532d" />
                        {/* Bilabiate flowers */}
                        <circle cx="-5" cy="-2" r="2.2" fill="#f5d0fe" stroke="#e879f9" strokeWidth="0.4" />
                        <circle cx="5" cy="-2" r="2.2" fill="#f5d0fe" stroke="#e879f9" strokeWidth="0.4" />
                        <circle cx="-2" cy="-4" r="1.8" fill="#ffffff" />
                        <circle cx="2" cy="-4" r="1.8" fill="#ffffff" />
                      </g>
                    );
                  })}
                </g>
              )}
            </>
          )}
        </g>
      </svg>
    </div>
  );
}

import { useMemo, useState, useEffect } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import type { LettuceEnvironmentalStats, LettuceMetrics } from "../../../types";
import { useTheme } from "../../ThemeProvider";

export interface ScenarioVisualizerProps {
  stats: LettuceEnvironmentalStats;
  metrics: LettuceMetrics;
  reservoirLevel?: number;
  pumpRunning: boolean;
  onHarvest?: () => void;
  animationSpeed?: number;
}

/**
 * Spinach SVG Visualizer
 *
 * Spinach has a distinctly different visual from lettuce:
 *  - More upright habit (not flat rosette) — leaves grow more vertically.
 *  - Leaves are broader/rounder (savoyed/crinkled texture on mature leaves).
 *  - Deeper, darker green (#065f46 / #047857) vs lettuce's bright emerald.
 *  - Bolting: central spike elongates visibly with smaller arrow-shaped leaves.
 *  - Roots: denser, more fibrous mat (represented with more sub-roots).
 */
export default function SpinachNormalGrowthVisualizer({
  stats,
  metrics,
  reservoirLevel: _reservoirLevel,
  pumpRunning,
  onHarvest,
  animationSpeed = 1,
}: ScenarioVisualizerProps) {
  const { theme } = useTheme();
  const isDark = theme !== "light";
  const [zoom, setZoom] = useState(1.0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const scaledSpeed = Math.sqrt(animationSpeed);
  const { ledIntensity, airTemp, targetPH, targetEC } = stats;
  const { stage, leafCount, rootLength, age, health } = metrics;

  // Bolting detection: spinach bolts when temp > 22°C or health > threshold
  const isBolting = airTemp > 22 || (age > 35 && health < 80);
  const boltingProgress = isBolting ? Math.min(1.0, (airTemp - 22) / 8 + Math.max(0, age - 35) / 30) : 0;

  // Spinach leaf color: Very dark green → yellow-green (Fe deficiency) → brown
  const leafColor = useMemo(() => {
    if (health <= 5) return "#1c1917";
    if (health <= 25) return "#451a03";
    if (health <= 50) return "#713f12";
    if (isBolting && boltingProgress > 0.5) return "#84cc16"; // pale bolted leaves
    if (targetPH > 8.0 || health <= 70) return "#a3e635"; // chlorosis
    if (targetPH > 7.0 || health <= 85) return "#4ade80"; // mild stress
    return "#065f46"; // healthy: very deep spinach-green
  }, [health, targetPH, isBolting, boltingProgress]);

  const rootColor = useMemo(() => {
    if (age > 45 || health <= 10) return "#1c1917";
    if (health <= 40 || targetPH > 7.5) return "#78350f";
    if (health <= 70) return "#ca8a04";
    return "#fef3c7"; // spinach roots cream-white (denser than lettuce)
  }, [age, health, targetPH]);

  const wiltAngle = useMemo(() => {
    if (health <= 5) return 65;
    if (health <= 20) return 45;
    if (health <= 50) return 25;
    if (health <= 80 && !isBolting) return 10;
    return 0;
  }, [health, isBolting]);

  const tipBurnOpacity = useMemo(() => {
    if (health <= 30 || targetPH > 8.0) return 0.9;
    if (health <= 60 || targetEC > 2.5) return 0.6;
    if (health <= 80 || targetPH > 7.0) return 0.3;
    return 0;
  }, [health, targetPH, targetEC]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") setIsFullscreen(false); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const spinachScale = useMemo(() => {
    if (stage === "Germination") return 0.20;
    if (stage === "Seedling") return 0.42;
    if (stage === "Vegetative") return 0.78;
    return 1.05;
  }, [stage]);

  // Spinach leaves are broader and more upright — different bezier shape
  const leaves = useMemo(() => {
    const list: Array<{ id: number; angle: number; scaleX: number; scaleY: number; isBolted: boolean }> = [];
    const maxRenderLeaves = Math.min(leafCount, 20);
    let decayFactor = 1.0;
    if (health <= 20) decayFactor = 0.55;
    else if (health <= 50) decayFactor = 0.75;
    else if (health <= 80) decayFactor = 0.90;

    for (let i = 0; i < maxRenderLeaves; i++) {
      const angle = (i * 137.5) % 360;
      const ageFactor = i / Math.max(1, maxRenderLeaves);
      // Bolted leaves are narrower and more upright
      const isBolted = isBolting && boltingProgress > 0.4 && i < 4;
      list.push({
        id: i,
        angle,
        scaleX: (isBolted ? 0.25 : 0.55) * (0.4 + ageFactor * 0.7) * decayFactor,
        scaleY: (isBolted ? 0.9 : 0.6) * (0.5 + ageFactor * 0.65) * decayFactor,
        isBolted,
      });
    }
    return list;
  }, [leafCount, health, isBolting, boltingProgress]);

  // Dense fibrous roots for spinach
  const rootPaths = useMemo(() => {
    const paths: string[] = [];
    const len = rootLength || 3.0;
    const maxDepth = Math.max(25, Math.min(85, 20 + len * 3.0));
    paths.push(`M 200 240 Q ${200 + Math.sin(len) * 3} ${240 + maxDepth * 0.5} ${200 + Math.sin(len * 1.3) * 5} ${240 + maxDepth}`);
    paths.push(`M 200 248 Q 183 258 168 ${240 + maxDepth * 0.65}`);
    paths.push(`M 200 248 Q 217 258 232 ${240 + maxDepth * 0.65}`);
    if (len > 2) {
      paths.push(`M 193 258 Q 173 275 158 ${240 + maxDepth * 0.82}`);
      paths.push(`M 207 258 Q 227 275 242 ${240 + maxDepth * 0.82}`);
      paths.push(`M 196 265 Q 178 282 165 ${240 + maxDepth * 0.90}`);
      paths.push(`M 204 265 Q 222 282 235 ${240 + maxDepth * 0.90}`);
    }
    if (len > 6 && age <= 50) {
      paths.push(`M 190 272 Q 178 290 172 ${240 + maxDepth}`);
      paths.push(`M 210 272 Q 222 290 228 ${240 + maxDepth}`);
    }
    return paths;
  }, [rootLength, age]);

  // Bolting stem spike
  const boltStemHeight = isBolting ? Math.min(120, boltingProgress * 130) : 0;

  const isReady = age >= 30 && age <= 40 && health > 75 && !isBolting;
  const viewBoxString = useMemo(() => {
    if (zoom === 1.0) return "0 0 400 400";
    const w = 400 / zoom; const h = 400 / zoom;
    return `${Math.max(0, 200 - w / 2)} ${Math.max(0, 220 - h / 2)} ${w} ${h}`;
  }, [zoom]);

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-[#090a0f] p-8 flex flex-col items-center justify-center select-none animate-in fade-in duration-200"
          : "relative w-full h-full overflow-hidden flex items-center justify-center select-none"
      }
    >
      <div className="absolute inset-0 bg-[radial-gradient(#065f461a_1px,transparent_1px)] [background-size:12px_12px] pointer-events-none opacity-40" />

      {/* Phase badge */}
      {!isBolting && (
        <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-md bg-green-950/90 border border-green-600/50 text-green-300 font-mono text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow">
          <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse inline-block" />
          <span>{metrics.phaseName || "Spinach Growth Baseline"}</span>
          {isReady && <span className="ml-1 text-yellow-300 font-bold">✂ HARVEST READY</span>}
        </div>
      )}
      {isBolting && (
        <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-md bg-orange-950/90 border border-orange-500/60 text-orange-300 font-mono text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow">
          <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-ping inline-block" />
          <span>BOLTING ALERT — Temp {airTemp.toFixed(1)}°C | Health {health.toFixed(0)}%</span>
        </div>
      )}

      {/* Zoom Controls */}
      <div className="absolute top-2.5 right-2.5 flex gap-1.5 z-10">
        <div className="flex gap-1">
          {["-", "+"].map((sym, idx) => (
            <button key={sym} type="button"
              onClick={() => setZoom(z => idx === 0 ? Math.max(1.0, parseFloat((z - 0.25).toFixed(2))) : Math.min(2.5, parseFloat((z + 0.25).toFixed(2))))}
              className={`w-5 h-5 rounded border text-xs cursor-pointer font-black active:scale-90 transition-all flex items-center justify-center ${isDark ? "bg-slate-900/80 hover:bg-slate-800 border-slate-800 text-slate-300" : "bg-white/90 hover:bg-slate-100 border-slate-300 text-slate-700 shadow-sm"}`}
            >{sym}</button>
          ))}
          <span className={`border text-[8px] font-mono font-black px-1.5 rounded flex items-center justify-center min-w-[32px] ${isDark ? "bg-slate-900/80 border-slate-800 text-slate-400" : "bg-white/90 border-slate-300 text-slate-700 shadow-sm"}`}>{Math.round(zoom * 100)}%</span>
        </div>
        <button type="button" onClick={() => setIsFullscreen(!isFullscreen)}
          className={`w-5 h-5 rounded border flex items-center justify-center cursor-pointer active:scale-90 transition-all ${isDark ? "bg-slate-900/80 hover:bg-slate-800 border-slate-800 text-slate-300" : "bg-white/90 hover:bg-slate-100 border-slate-300 text-slate-700 shadow-sm"}`}>
          {isFullscreen ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
        </button>
      </div>

      <svg viewBox={viewBoxString} className={`w-full z-0 transition-all duration-300 ease-out ${isFullscreen ? "h-auto max-h-[85vh] max-w-full" : "h-full max-h-[220px]"}`}>
        <defs>
          <linearGradient id="spinachLedBeam" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={isDark ? 0.20 : 0.40} />
            <stop offset="60%" stopColor="#bbf7d0" stopOpacity={isDark ? 0.04 : 0.10} />
            <stop offset="100%" stopColor="#bbf7d0" stopOpacity={0} />
          </linearGradient>
          <filter id="glowSpinach" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <style>{`
            @keyframes spinachSway {
              0%, 100% { transform: rotate(0deg); }
              50% { transform: rotate(0.8deg); }
            }
            .spinach-sway {
              transform-origin: 200px 240px;
              animation: spinachSway ${5 / scaledSpeed}s ease-in-out infinite;
            }
          `}</style>
        </defs>

        {/* LED Bar */}
        <g id="led-fixture">
          <polygon points="140,30 260,30 345,240 55,240" fill="url(#spinachLedBeam)" opacity={0.12 + (ledIntensity / 400) * 0.78} />
          <rect x="130" y="22" width="140" height="10" rx="3" fill={isDark ? "#334155" : "#64748b"} />
          <rect x="140" y="32" width="120" height="4" fill="#6ee7b7" filter="url(#glowSpinach)" />
        </g>

        {/* NFT Channel */}
        <g id="nft-channel">
          <rect x="30" y="240" width="340" height="90" rx="10" fill={isDark ? "#0f172a" : "#cbd5e1"} stroke={isDark ? "#334155" : "#94a3b8"} strokeWidth="3" />
          <rect x="50" y="240" width="300" height="8" fill={isDark ? "#1e293b" : "#e2e8f0"} />
          <circle cx="200" cy="240" r="22" fill={isDark ? "#020617" : "#cbd5e1"} stroke={isDark ? "#475569" : "#64748b"} strokeWidth="2" />
          <rect x="182" y="240" width="36" height="14" rx="2" fill={isDark ? "#1e293b" : "#94a3b8"} />
          <path d="M 40 310 Q 200 315 360 310 L 360 322 L 40 322 Z" fill="#06b6d4" opacity="0.8" />
          {pumpRunning && (
            <path d="M 40 310 Q 200 315 360 310" fill="none" stroke="#67e8f9" strokeWidth="2" strokeDasharray="8,6" className="animate-pulse" />
          )}
        </g>

        {/* Dense Spinach Roots */}
        <g id="spinach-roots" className={pumpRunning ? "spinach-sway" : ""}>
          {rootPaths.map((d, idx) => (
            <path key={`spinach-root-${idx}`} d={d} fill="none" stroke={rootColor} strokeWidth={idx === 0 ? "3" : "1.5"} strokeLinecap="round" opacity="0.85" />
          ))}
        </g>

        {/* Bolting Spike */}
        {isBolting && boltStemHeight > 0 && (
          <g id="bolt-spike">
            <line x1="200" y1="240" x2="200" y2={240 - boltStemHeight} stroke="#15803d" strokeWidth="3" strokeLinecap="round" />
            {/* Small arrow leaves along bolt stem */}
            {[0.3, 0.6, 0.9].map((frac, idx) => (
              boltStemHeight * frac > 20 && (
                <g key={`bolt-leaf-${idx}`} transform={`translate(200, ${240 - boltStemHeight * frac}) rotate(${idx % 2 === 0 ? 30 : -30})`}>
                  <path d="M 0 0 C -10 -8 -5 -20 0 -24 C 5 -20 10 -8 0 0 Z" fill="#22c55e" opacity="0.8" />
                </g>
              )
            ))}
            {/* Flower bud at tip */}
            {boltingProgress > 0.7 && (
              <circle cx="200" cy={240 - boltStemHeight} r="5" fill="#fbbf24" opacity="0.9" />
            )}
          </g>
        )}

        {/* Spinach Rosette Canopy */}
        <g id="spinach-canopy" className="spinach-sway" transform={wiltAngle > 0 ? `rotate(${wiltAngle}, 200, 240)` : undefined}>
          <g transform={`translate(200, 238) scale(${spinachScale}) translate(-200, -238)`}>
            {leaves.map((leaf) => (
              <g key={`spinach-leaf-${leaf.id}`}
                transform={`translate(200, 235) rotate(${leaf.angle}) scale(${leaf.scaleX}, ${leaf.scaleY}) translate(-200, -235)`}
              >
                {/* Broader, rounder spinach leaf shape (vs lettuce's narrower oval) */}
                <path
                  d="M 200 235 C 148 175, 148 108, 200 95 C 252 108, 252 175, 200 235 Z"
                  fill={leaf.isBolted ? "#4ade80" : leafColor}
                  stroke={isDark ? "#052e16" : "#166534"}
                  strokeWidth="1.5"
                />
                {/* Midrib */}
                <path d="M 200 235 Q 198 165 200 110" fill="none" stroke={health <= 70 ? "#4ade80" : "#86efac"} strokeWidth="1.8" opacity="0.9" />
                {/* Savoyed crinkle texture (lateral veins) */}
                {!leaf.isBolted && [0.3, 0.55, 0.75].map((t2, vi) => (
                  <path key={`vein-${leaf.id}-${vi}`}
                    d={`M 200 ${235 - (235 - 110) * t2} Q ${200 - 22 * (1 - t2)} ${235 - (235 - 110) * t2 - 8} ${200 - 32 * (1 - t2)} ${235 - (235 - 110) * t2 - 3}`}
                    fill="none" stroke={health <= 70 ? "#4ade80" : "#86efac"} strokeWidth="1" opacity="0.55"
                  />
                ))}
                {tipBurnOpacity > 0 && (
                  <path d="M 178 122 C 172 104 200 95 200 95 C 200 95 228 104 222 122"
                    fill="none" stroke="#78350f" strokeWidth="3" opacity={tipBurnOpacity} />
                )}
              </g>
            ))}
            {/* Center bud */}
            <circle cx="200" cy="232" r="9" fill="#4ade80" />
            <circle cx="200" cy="232" r="5" fill="#86efac" />
          </g>
        </g>

        {isReady && onHarvest && (
          <g transform="translate(145, 120)" className="cursor-pointer" onClick={onHarvest}>
            <rect x="0" y="0" width="110" height="26" rx="13" fill="#059669" filter="url(#glowSpinach)" />
            <text x="55" y="17" fill="#ffffff" fontSize="10" fontWeight="900" textAnchor="middle" fontFamily="monospace">✂ HARVEST!</text>
          </g>
        )}
      </svg>
    </div>
  );
}

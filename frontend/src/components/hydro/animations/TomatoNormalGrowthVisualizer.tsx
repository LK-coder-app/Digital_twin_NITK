import { useMemo, useState, useEffect } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import type { LettuceEnvironmentalStats, LettuceMetrics } from "../../../types";
import { useTheme } from "../../ThemeProvider";

export interface TomatoVisualizerMetrics extends Omit<LettuceMetrics, "stage"> {
  stage: string;
}

export interface ScenarioVisualizerProps {
  stats: LettuceEnvironmentalStats;
  metrics: TomatoVisualizerMetrics | LettuceMetrics;
  reservoirLevel?: number;
  pumpRunning: boolean;
  onHarvest?: () => void;
  animationSpeed?: number;
}

/**
 * Tomato SVG Visualizer
 *
 * Tomato has a very different structure from lettuce/spinach:
 *  - Tall upright vine (indeterminate) or compact bush (determinate).
 *  - Compound leaves with 5–7 leaflets per stem.
 *  - Multiple trusses (clusters) with round fruits that change color: green → yellow → red.
 *  - Main stem thick and hairy (trichomes).
 *  - Roots: deep, coarser, lateral branching.
 *  - This visualizer renders a determinate cherry tomato plant.
 */
export default function TomatoNormalGrowthVisualizer({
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
  const { ledIntensity, airTemp: _airTemp, targetPH, targetEC } = stats;
  const { leafCount, rootLength, age, health } = metrics;
  const stage = String(metrics.stage);

  // Tomato leaf color
  const leafColor = useMemo(() => {
    if (health <= 5) return "#1c1917";
    if (health <= 25) return "#451a03";
    if (health <= 50) return "#713f12";
    if (targetPH > 7.5 || health <= 70) return "#a3e635"; // yellowing
    if (targetPH > 6.8 || health <= 85) return "#65a30d";
    return "#15803d"; // healthy dark tomato green
  }, [health, targetPH]);

  const berColor = useMemo(() => {
    // BER on fruits: green → dark brown-black at tip
    if (targetEC > 3.0 || health < 60) return "#1c1917"; // severe BER
    if (targetEC > 2.5 || health < 80) return "#78350f"; // moderate BER
    return null; // no BER
  }, [targetEC, health]);

  // Fruit color by stage: yellow blossoms during flowering, rich red/orange tomatoes during fruiting
  const fruitColor = useMemo(() => {
    if (stage === "Fruiting" && age >= 85) return "#dc2626"; // deep red
    if (stage === "Fruiting") return "#ef4444"; // bright ripe red tomato
    if (stage === "Flowering") return "#eab308"; // yellow floral blossom
    return null;
  }, [stage, age]);

  const rootColor = useMemo(() => {
    if (health <= 10) return "#1c1917";
    if (health <= 40 || targetPH > 7.5) return "#78350f";
    if (health <= 70) return "#d97706";
    return "#fef3c7";
  }, [health, targetPH]);

  const wiltAngle = useMemo(() => {
    if (health <= 5) return 70;
    if (health <= 20) return 50;
    if (health <= 50) return 30;
    if (health <= 80) return 12;
    return 0;
  }, [health]);

  // Stem height scales with age/stage
  const stemHeight = useMemo(() => {
    if (stage === "Seedling") return 30;
    if (stage === "Vegetative") return Math.min(140, 30 + age * 2.5);
    if (stage === "Flowering") return Math.min(170, 140 + (age - 45) * 1.2);
    if (stage === "Fruiting") return Math.min(185, 170 + (age - 70) * 0.5);
    return 180;
  }, [stage, age]);

  // Truss count (fruit clusters)
  const trussCount = useMemo(() => {
    if (stage === "Flowering") return Math.min(3, Math.round((age - 45) / 8));
    if (stage === "Fruiting") return Math.min(8, 3 + Math.round((age - 70) / 5));
    return 0;
  }, [stage, age]);

  // Root paths — coarser and deeper than lettuce/spinach
  const rootPaths = useMemo(() => {
    const paths: string[] = [];
    const len = rootLength || 2.0;
    const maxDepth = Math.max(30, Math.min(90, 25 + len * 2.0));
    paths.push(`M 200 240 Q ${200 + Math.sin(len) * 5} ${240 + maxDepth * 0.45} ${200 + Math.sin(len * 1.2) * 8} ${240 + maxDepth}`);
    paths.push(`M 200 250 Q 182 262 165 ${240 + maxDepth * 0.60}`);
    paths.push(`M 200 250 Q 218 262 235 ${240 + maxDepth * 0.60}`);
    if (len > 5) {
      paths.push(`M 192 265 Q 170 282 155 ${240 + maxDepth * 0.80}`);
      paths.push(`M 208 265 Q 230 282 245 ${240 + maxDepth * 0.80}`);
    }
    if (len > 12) {
      paths.push(`M 185 278 Q 165 295 158 ${240 + maxDepth}`);
      paths.push(`M 215 278 Q 235 295 242 ${240 + maxDepth}`);
    }
    return paths;
  }, [rootLength]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") setIsFullscreen(false); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const isReady = age >= 75 && age <= 110 && health > 70 && stage === "Fruiting";
  const viewBoxString = useMemo(() => {
    if (zoom === 1.0) return "0 0 400 400";
    const w = 400 / zoom; const h = 400 / zoom;
    return `${Math.max(0, 200 - w / 2)} ${Math.max(0, 220 - h / 2)} ${w} ${h}`;
  }, [zoom]);

  // Compound leaf segments along the stem
  const stemY = 240 - stemHeight;
  const leafNodes = useMemo(() => {
    const nodes = [];
    const nodeCount = Math.min(7, Math.max(1, Math.round(leafCount / 3)));
    for (let i = 0; i < nodeCount; i++) {
      const yPos = 240 - (stemHeight * (i + 1)) / (nodeCount + 1);
      const side = i % 2 === 0 ? 1 : -1;
      nodes.push({ yPos, side, scale: 0.5 + (i / nodeCount) * 0.6 });
    }
    return nodes;
  }, [leafCount, stemHeight]);

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-[#090a0f] p-8 flex flex-col items-center justify-center select-none animate-in fade-in duration-200"
          : "relative w-full h-full overflow-hidden flex items-center justify-center select-none"
      }
    >
      <div className="absolute inset-0 bg-[radial-gradient(#15803d18_1px,transparent_1px)] [background-size:14px_14px] pointer-events-none opacity-35" />

      {/* Stage badge */}
      <div className={`absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-md border font-mono text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow ${
        health < 60 ? "bg-red-950/90 border-red-500/60 text-red-300" :
        stage === "Fruiting" ? "bg-red-950/90 border-red-600/50 text-red-300" :
        stage === "Flowering" ? "bg-yellow-950/90 border-yellow-600/50 text-yellow-300" :
        "bg-green-950/90 border-green-600/50 text-green-300"
      }`}>
        <span className={`w-1.5 h-1.5 rounded-full inline-block animate-pulse ${stage === "Fruiting" ? "bg-red-400" : stage === "Flowering" ? "bg-yellow-400" : "bg-green-400"}`} />
        <span>{metrics.phaseName || "Tomato Growth Baseline"}</span>
        {isReady && <span className="ml-1 text-yellow-300 font-bold">🍅 HARVEST!</span>}
      </div>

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
          <linearGradient id="tomatoLedBeam" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={isDark ? 0.22 : 0.42} />
            <stop offset="60%" stopColor="#fca5a5" stopOpacity={isDark ? 0.04 : 0.10} />
            <stop offset="100%" stopColor="#fca5a5" stopOpacity={0} />
          </linearGradient>
          <filter id="glowTomato" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <filter id="glowFruit" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <style>{`
            @keyframes tomatoSway {
              0%, 100% { transform: rotate(0deg); }
              33% { transform: rotate(0.6deg); }
              66% { transform: rotate(-0.4deg); }
            }
            .tomato-sway {
              transform-origin: 200px 240px;
              animation: tomatoSway ${6 / scaledSpeed}s ease-in-out infinite;
            }
          `}</style>
        </defs>

        {/* LED fixture */}
        <g>
          <polygon points="140,30 260,30 348,240 52,240" fill="url(#tomatoLedBeam)" opacity={0.13 + (ledIntensity / 450) * 0.80} />
          <rect x="130" y="22" width="140" height="10" rx="3" fill={isDark ? "#334155" : "#64748b"} />
          <rect x="140" y="32" width="120" height="4" fill="#fca5a5" filter="url(#glowTomato)" />
        </g>

        {/* NFT Channel */}
        <g>
          <rect x="30" y="240" width="340" height="90" rx="10" fill={isDark ? "#0f172a" : "#cbd5e1"} stroke={isDark ? "#334155" : "#94a3b8"} strokeWidth="3" />
          <rect x="50" y="240" width="300" height="8" fill={isDark ? "#1e293b" : "#e2e8f0"} />
          <circle cx="200" cy="240" r="22" fill={isDark ? "#020617" : "#cbd5e1"} stroke={isDark ? "#475569" : "#64748b"} strokeWidth="2" />
          <rect x="182" y="240" width="36" height="14" rx="2" fill={isDark ? "#1e293b" : "#94a3b8"} />
          <path d="M 40 310 Q 200 315 360 310 L 360 322 L 40 322 Z" fill="#06b6d4" opacity="0.8" />
          {pumpRunning && (
            <path d="M 40 310 Q 200 315 360 310" fill="none" stroke="#67e8f9" strokeWidth="2" strokeDasharray="8,6" className="animate-pulse" />
          )}
        </g>

        {/* Roots */}
        <g className={pumpRunning ? "" : ""}>
          {rootPaths.map((d, idx) => (
            <path key={`tom-root-${idx}`} d={d} fill="none" stroke={rootColor} strokeWidth={idx === 0 ? "4" : "2.5"} strokeLinecap="round" opacity="0.85" />
          ))}
        </g>

        {/* Main Stem & Plant */}
        <g className="tomato-sway" transform={wiltAngle > 0 ? `rotate(${wiltAngle}, 200, 240)` : undefined}>
          {/* Main stem — thick tomato stalk */}
          <line x1="200" y1="240" x2="200" y2={stemY} stroke={health < 50 ? "#713f12" : "#166534"} strokeWidth={stage === "Seedling" ? "3.5" : "5"} strokeLinecap="round" />

          {/* Seedling Cotyledons at base */}
          {stage === "Seedling" && (
            <g transform="translate(200, 232)">
              <ellipse cx="-12" cy="-2" rx="11" ry="5" fill={leafColor} stroke="#052e16" strokeWidth="0.8" transform="rotate(-15, -12, -2)" />
              <ellipse cx="12" cy="-2" rx="11" ry="5" fill={leafColor} stroke="#052e16" strokeWidth="0.8" transform="rotate(15, 12, -2)" />
            </g>
          )}

          {/* Compound leaf nodes along the stem */}
          {leafNodes.map((node, idx) => (
            <g key={`leaf-node-${idx}`} transform={`translate(${200 + node.side * 8}, ${node.yPos})`}>
              {/* Petiole */}
              <line x1="0" y1="0" x2={node.side * 28 * node.scale} y2={-10 * node.scale} stroke={health < 50 ? "#713f12" : "#166534"} strokeWidth="2" />
              {/* 3 leaflets: center and two side leaflets */}
              {[-1, 0, 1].map((lPos) => (
                <g key={`leaflet-${idx}-${lPos}`} transform={`translate(${node.side * 28 * node.scale + lPos * 16 * node.scale}, ${-10 * node.scale})`}>
                  <path
                    d={`M 0 0 C ${-10 * node.scale} ${-14 * node.scale} ${-5 * node.scale} ${-28 * node.scale} 0 ${-32 * node.scale} C ${5 * node.scale} ${-28 * node.scale} ${10 * node.scale} ${-14 * node.scale} 0 0 Z`}
                    fill={leafColor}
                    stroke={isDark ? "#052e16" : "#14532d"}
                    strokeWidth="0.8"
                    transform={`rotate(${lPos * 20})`}
                  />
                </g>
              ))}
            </g>
          ))}

          {/* Flower / Fruit Trusses */}
          {trussCount > 0 && Array.from({ length: trussCount }).map((_, ti) => {
            const trussY = 240 - stemHeight * (0.5 + ti * 0.12);
            const trussX = 200 + (ti % 2 === 0 ? 1 : -1) * 18;
            const fruitsInTruss = Math.min(5, 2 + Math.round(age / 20));
            return (
              <g key={`truss-${ti}`}>
                {/* Truss peduncle */}
                <line x1="200" y1={trussY} x2={trussX} y2={trussY - 10} stroke="#166534" strokeWidth="1.5" />
                {/* Flowers or Fruits in cluster */}
                {Array.from({ length: fruitsInTruss }).map((_, fi) => {
                  const fx = trussX + (fi - Math.floor(fruitsInTruss / 2)) * 12;
                  const fy = trussY - 20 - (fi % 2) * 8;

                  if (stage === "Flowering") {
                    // 5-Pointed Yellow Star Blossom
                    return (
                      <g key={`flower-${ti}-${fi}`} transform={`translate(${fx}, ${fy})`}>
                        <polygon
                          points="0,-6 1.8,-1.8 6.3,-1.8 2.7,0.8 4.1,5.4 0,2.6 -4.1,5.4 -2.7,0.8 -6.3,-1.8 -1.8,-1.8"
                          fill="#facc15"
                          stroke="#ca8a04"
                          strokeWidth="0.5"
                        />
                        <circle cx="0" cy="0" r="1.5" fill="#fef08a" />
                      </g>
                    );
                  }

                  const fruitR = Math.min(9, 5 + (age - 70) * 0.12);
                  const isOrange = fi % 2 === 1 && age < 85;
                  const itemColor = isOrange ? "#f97316" : (fruitColor || "#ef4444");

                  return (
                    <g key={`fruit-${ti}-${fi}`}>
                      <circle cx={fx} cy={fy} r={fruitR} fill={itemColor} filter="url(#glowFruit)" />
                      {/* BER dark spot on bottom of fruit if stressed */}
                      {berColor && fruitR > 5 && (
                        <ellipse cx={fx} cy={fy + fruitR * 0.7} rx={fruitR * 0.45} ry={fruitR * 0.35} fill={berColor} opacity="0.85" />
                      )}
                      {/* Star Calyx */}
                      <path
                        d={`M ${fx} ${fy - fruitR} Q ${fx - 4} ${fy - fruitR - 5} ${fx - 3} ${fy - fruitR - 8} M ${fx} ${fy - fruitR} Q ${fx} ${fy - fruitR - 6} ${fx + 1} ${fy - fruitR - 9} M ${fx} ${fy - fruitR} Q ${fx + 4} ${fy - fruitR - 5} ${fx + 3} ${fy - fruitR - 8}`}
                        fill="none"
                        stroke="#15803d"
                        strokeWidth="1.2"
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Growing tip */}
          <ellipse cx="200" cy={stemY} rx="6" ry="4" fill="#22c55e" />
          <circle cx="200" cy={stemY - 6} r="4" fill="#4ade80" />
        </g>

        {isReady && onHarvest && (
          <g transform="translate(145, 120)" className="cursor-pointer" onClick={onHarvest}>
            <rect x="0" y="0" width="110" height="26" rx="13" fill="#dc2626" filter="url(#glowFruit)" />
            <text x="55" y="17" fill="#ffffff" fontSize="10" fontWeight="900" textAnchor="middle" fontFamily="monospace">🍅 HARVEST!</text>
          </g>
        )}
      </svg>
    </div>
  );
}

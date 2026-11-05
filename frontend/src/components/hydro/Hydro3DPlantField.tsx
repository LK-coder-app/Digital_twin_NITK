import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import axios from 'axios';
import { Activity, Camera, Sprout, Layers, Sparkles } from 'lucide-react';
import topoDataRaw from './hydroPlantTopology.json';
import { BACKEND_URL } from '@/utils/apiUrl';

const TOPO_MAP = topoDataRaw as Record<string, { glb_name: string; glb_x: number; glb_y: number; glb_z: number }>;
const GLB_TO_PID: Record<string, string> = {};
Object.entries(TOPO_MAP).forEach(([pid, val]) => {
  GLB_TO_PID[val.glb_name] = pid;
});

export interface PlantCVData {
  plant_id: string;
  layer_number: number;
  tube_number: number;
  hole_number: number;
  cam_id: string;
  glb_node_name?: string;
  name: string;
  variety: string;
  age_days: number;
  health_score: number;
  chlorosis_pct: number;
  necrosis_pct: number;
  canopy_coverage_pct: number;
  leaf_angle_deg: number;
  height_cm: number;
  biomass_estimate_g: number;
  stress_state: 'healthy' | 'chlorosis' | 'necrosis' | 'mild_stress';
  anomaly_status: 'normal' | 'warning' | 'critical';
  diagnosis: string;
  recommendation: string;
  last_updated: string;
  observed_by?: string[];
  is_dual_cam?: boolean;
  position_3d: {
    x: number;
    y: number;
    z: number;
  };
  glb_coordinates?: {
    x: number;
    y: number;
    z: number;
  };
}

interface Hydro3DPlantFieldProps {
  onSwitchToCamera?: (camId: string) => void;
  selectedPlantIdProp?: string;
}

// -------------------------------------------------------------
// Interactive 3D Plant Mesh Component
// -------------------------------------------------------------
function Plant3DMesh({
  plant,
  species = 'Lettuce',
  isSelected,
  onSelect
}: {
  plant: PlantCVData;
  species?: 'Lettuce' | 'Spinach' | 'Tomato' | 'Coriander' | 'Basil';
  isSelected: boolean;
  onSelect: () => void;
}) {
  const meshRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  // Derive leaf color based on physiological state from CV model
  const leafColor = useMemo(() => {
    if (plant.stress_state === 'necrosis') {
      return new THREE.Color('#78350f'); // Brown necrotic lesion
    }
    if (plant.stress_state === 'chlorosis') {
      return new THREE.Color('#eab308'); // Yellow chlorotic foliage
    }
    if (plant.stress_state === 'mild_stress') {
      return new THREE.Color('#84cc16'); // Light green
    }
    if (species === 'Basil') return new THREE.Color('#15803d');
    if (species === 'Spinach') return new THREE.Color('#166534');
    if (species === 'Tomato') return new THREE.Color('#15803d');
    if (species === 'Coriander') return new THREE.Color('#22c55e');
    return new THREE.Color('#22c55e');   // Lush emerald healthy green
  }, [plant.stress_state, species]);

  const scale = useMemo(() => {
    const base = 0.55 + plant.layer_number * 0.16;
    return isSelected ? base * 1.25 : (hovered ? base * 1.12 : base);
  }, [plant.layer_number, isSelected, hovered]);

  // Gentle wind sway animation
  useFrame((state) => {
    if (meshRef.current) {
      const t = state.clock.getElapsedTime() + (plant.hole_number * 0.5) + (plant.tube_number * 0.8);
      meshRef.current.rotation.y = Math.sin(t * 0.7) * 0.04;
      meshRef.current.rotation.z = Math.cos(t * 0.5) * 0.02;
    }
  });

  const { x, y, z } = plant.position_3d;

  return (
    <group position={[x, y, z]}>
      {/* Selection / Hover Aura Ring on Net Pot */}
      {(isSelected || hovered) && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.16, 0.22, 32]} />
          <meshBasicMaterial
            color={isSelected ? '#38bdf8' : (hovered ? '#4ade80' : '#22c55e')}
            side={THREE.DoubleSide}
            transparent
            opacity={0.85}
          />
        </mesh>
      )}

      {/* Net Pot Basin */}
      <mesh position={[0, -0.04, 0]}>
        <cylinderGeometry args={[0.14, 0.11, 0.10, 20]} />
        <meshStandardMaterial color="#1e293b" roughness={0.6} />
      </mesh>

      {/* Rockwool / Hydroponic substrate inside net pot */}
      <mesh position={[0, -0.01, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.03, 16]} />
        <meshStandardMaterial color="#334155" roughness={0.9} />
      </mesh>

      {/* Interactive Plant Group */}
      <group
        ref={meshRef}
        scale={[scale, scale, scale]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
        }}
      >
        {/* ── TOMATO 3D MODEL ── */}
        {species === 'Tomato' && (
          <group>
            <mesh position={[0, plant.layer_number === 1 ? 0.08 : plant.layer_number === 2 ? 0.14 : 0.20, 0]}>
              <cylinderGeometry
                args={[
                  plant.layer_number === 1 ? 0.015 : 0.025,
                  plant.layer_number === 1 ? 0.02 : 0.035,
                  plant.layer_number === 1 ? 0.16 : plant.layer_number === 2 ? 0.28 : 0.40,
                  8,
                ]}
              />
              <meshStandardMaterial color={leafColor} roughness={0.4} />
            </mesh>

            {plant.layer_number === 1 && (
              <>
                <mesh position={[-0.07, 0.12, 0]} rotation={[0, 0, 0.4]}>
                  <boxGeometry args={[0.09, 0.01, 0.03]} />
                  <meshStandardMaterial color={leafColor} roughness={0.3} />
                </mesh>
                <mesh position={[0.07, 0.12, 0]} rotation={[0, 0, -0.4]}>
                  <boxGeometry args={[0.09, 0.01, 0.03]} />
                  <meshStandardMaterial color={leafColor} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.17, 0]}>
                  <coneGeometry args={[0.02, 0.04, 6]} />
                  <meshStandardMaterial color="#86efac" roughness={0.2} />
                </mesh>
              </>
            )}

            {plant.layer_number >= 2 && (
              <>
                {[-1, 1].map((dir, sIdx) => (
                  <group key={`tom-branch-${sIdx}`} position={[dir * 0.06, 0.15, 0]} rotation={[0.2, dir * 0.5, dir * 0.3]}>
                    <mesh position={[dir * 0.06, 0, 0]}>
                      <boxGeometry args={[0.12, 0.012, 0.04]} />
                      <meshStandardMaterial color={leafColor} roughness={0.3} />
                    </mesh>
                    <mesh position={[dir * 0.12, 0.01, 0]}>
                      <sphereGeometry args={[0.035, 8, 8]} />
                      <meshStandardMaterial color={leafColor} roughness={0.3} />
                    </mesh>
                  </group>
                ))}
              </>
            )}

            {plant.layer_number === 3 && (
              <group position={[0.04, 0.18, 0.06]}>
                {[
                  { pos: [0, 0, 0], r: 0.05, col: '#ef4444' },
                  { pos: [-0.05, -0.03, 0.03], r: 0.042, col: '#f97316' },
                  { pos: [0.04, -0.04, 0.04], r: 0.038, col: '#ef4444' },
                ].map((tom, tIdx) => (
                  <group key={`tom-fruit-${tIdx}`} position={tom.pos as [number, number, number]}>
                    <mesh>
                      <sphereGeometry args={[tom.r, 16, 16]} />
                      <meshStandardMaterial color={tom.col} roughness={0.2} metalness={0.15} />
                    </mesh>
                    <mesh position={[0, tom.r * 0.9, 0]}>
                      <cylinderGeometry args={[tom.r * 0.7, 0, 0.01, 5]} />
                      <meshStandardMaterial color="#22c55e" roughness={0.3} />
                    </mesh>
                  </group>
                ))}
              </group>
            )}
          </group>
        )}

        {/* ── BASIL 3D MODEL ── */}
        {species === 'Basil' && (
          <group>
            <mesh position={[0, plant.layer_number === 1 ? 0.06 : plant.layer_number === 2 ? 0.12 : 0.18, 0]}>
              <boxGeometry
                args={[
                  0.03,
                  plant.layer_number === 1 ? 0.12 : plant.layer_number === 2 ? 0.24 : 0.36,
                  0.03,
                ]}
              />
              <meshStandardMaterial color={leafColor} roughness={0.4} />
            </mesh>

            {[0, Math.PI / 2, 0, Math.PI / 2].slice(0, plant.layer_number + 1).map((rot, tier) => (
              <group key={`basil-tier-${tier}`} position={[0, 0.06 + tier * 0.07, 0]} rotation={[0, rot, 0]}>
                <mesh position={[-0.08, 0, 0]} rotation={[0, 0, 0.2]}>
                  <sphereGeometry args={[0.075, 12, 8]} scale={[1.3, 0.35, 0.9]} />
                  <meshStandardMaterial color={leafColor} roughness={0.25} />
                </mesh>
                <mesh position={[0.08, 0, 0]} rotation={[0, 0, -0.2]}>
                  <sphereGeometry args={[0.075, 12, 8]} scale={[1.3, 0.35, 0.9]} />
                  <meshStandardMaterial color={leafColor} roughness={0.25} />
                </mesh>
              </group>
            ))}

            {plant.layer_number === 3 && (
              <group position={[0, 0.38, 0]}>
                <mesh position={[0, 0.03, 0]}>
                  <cylinderGeometry args={[0.02, 0.03, 0.08, 8]} />
                  <meshStandardMaterial color="#c084fc" roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.07, 0]}>
                  <sphereGeometry args={[0.025, 8, 8]} />
                  <meshStandardMaterial color="#a855f7" roughness={0.3} />
                </mesh>
              </group>
            )}
          </group>
        )}

        {/* ── CORIANDER 3D MODEL ── */}
        {species === 'Coriander' && (
          <group>
            {[0, 72, 144, 216, 288].slice(0, plant.layer_number === 1 ? 2 : plant.layer_number === 2 ? 4 : 5).map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const len = 0.08 + plant.layer_number * 0.05;
              return (
                <group key={`cor-stalk-${idx}`} rotation={[0.3, rad, 0]}>
                  <mesh position={[0, len * 0.5, 0]}>
                    <cylinderGeometry args={[0.008, 0.012, len, 6]} />
                    <meshStandardMaterial color="#4ade80" roughness={0.3} />
                  </mesh>
                  <mesh position={[0, len, 0]}>
                    <sphereGeometry args={[0.045, 10, 8]} scale={[1.2, 0.25, 1.2]} />
                    <meshStandardMaterial color={leafColor} roughness={0.3} />
                  </mesh>
                </group>
              );
            })}

            {plant.layer_number === 3 && (
              <group position={[0, 0.24, 0]}>
                {[-0.04, 0, 0.04].map((ox, uIdx) => (
                  <mesh key={`umbel-${uIdx}`} position={[ox, 0.04, 0]}>
                    <sphereGeometry args={[0.022, 8, 8]} />
                    <meshStandardMaterial color="#f8fafc" roughness={0.4} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        )}

        {/* ── SPINACH 3D MODEL ── */}
        {species === 'Spinach' && (
          <group>
            {[0, 60, 120, 180, 240, 300].slice(0, plant.layer_number === 1 ? 3 : 6).map((deg, i) => {
              const rad = (deg * Math.PI) / 180;
              const dist = 0.07 + plant.layer_number * 0.03;
              return (
                <mesh
                  key={`sp-leaf-${i}`}
                  position={[Math.cos(rad) * dist, 0.05, Math.sin(rad) * dist]}
                  rotation={[0.4 * Math.sin(rad), -rad, 0.4 * Math.cos(rad)]}
                >
                  <sphereGeometry args={[0.08 + plant.layer_number * 0.025, 12, 10]} scale={[1.4, 0.4, 0.9]} />
                  <meshStandardMaterial color={leafColor} roughness={0.5} />
                </mesh>
              );
            })}
            {plant.layer_number >= 2 && (
              <mesh position={[0, 0.12, 0]}>
                <sphereGeometry args={[0.07, 10, 8]} scale={[1.1, 0.5, 1.1]} />
                <meshStandardMaterial color={leafColor} roughness={0.4} />
              </mesh>
            )}
          </group>
        )}

        {/* ── LETTUCE 3D MODEL ── */}
        {species === 'Lettuce' && (
          <group>
            <mesh position={[0, 0.06, 0]}>
              <cylinderGeometry args={[0.03, 0.05, 0.12, 10]} />
              <meshStandardMaterial color={leafColor} roughness={0.4} />
            </mesh>

            {[0, 60, 120, 180, 240, 300].slice(0, plant.layer_number === 1 ? 3 : 6).map((deg, i) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <mesh
                  key={`leaf-outer-${i}`}
                  position={[Math.cos(rad) * 0.10, 0.06, Math.sin(rad) * 0.10]}
                  rotation={[0.45 * Math.sin(rad), -rad, 0.45 * Math.cos(rad)]}
                >
                  <sphereGeometry args={[0.12, 14, 14]} />
                  <meshStandardMaterial color={leafColor} roughness={0.3} metalness={0.1} />
                </mesh>
              );
            })}

            {plant.layer_number >= 2 &&
              [30, 90, 150, 210, 270, 330].map((deg, i) => {
                const rad = (deg * Math.PI) / 180;
                return (
                  <mesh
                    key={`leaf-inner-${i}`}
                    position={[Math.cos(rad) * 0.06, 0.12, Math.sin(rad) * 0.06]}
                    rotation={[0.25 * Math.sin(rad), -rad, 0.25 * Math.cos(rad)]}
                  >
                    <sphereGeometry args={[0.09, 12, 12]} />
                    <meshStandardMaterial
                      color={
                        plant.stress_state === 'chlorosis'
                          ? '#fef08a'
                          : plant.stress_state === 'necrosis'
                          ? '#451a03'
                          : '#4ade80'
                      }
                      roughness={0.25}
                    />
                  </mesh>
                );
              })}

            <mesh position={[0, 0.16, 0]}>
              <coneGeometry args={[0.06, 0.12, 12]} />
              <meshStandardMaterial color="#86efac" roughness={0.2} />
            </mesh>
          </group>
        )}
      </group>

      {/* Floating 3D Plant ID Tag on Selected or Hovered */}
      {(isSelected || hovered || plant.stress_state === 'chlorosis' || plant.stress_state === 'necrosis') && (
        <Html position={[0, 0.32, 0]} center distanceFactor={8} zIndexRange={[100, 0]}>
          <div
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold tracking-tight shadow-md border cursor-pointer whitespace-nowrap transition-transform duration-200 hover:scale-110 flex items-center gap-1 ${
              isSelected
                ? 'bg-cyan-500 text-black border-white ring-2 ring-cyan-400 font-extrabold'
                : (plant.stress_state === 'necrosis'
                    ? 'bg-rose-950/90 text-rose-300 border-rose-500 animate-pulse'
                    : (plant.stress_state === 'chlorosis'
                        ? 'bg-amber-950/90 text-amber-300 border-amber-500'
                        : 'bg-slate-900/80 text-emerald-300 border-emerald-500/40'))
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                plant.stress_state === 'necrosis'
                  ? 'bg-rose-500'
                  : (plant.stress_state === 'chlorosis' ? 'bg-amber-400' : 'bg-emerald-400')
              }`}
            />
            {plant.plant_id}
          </div>
        </Html>
      )}
    </group>
  );
}

// -------------------------------------------------------------
// Accurate 3D Hydroponic NFT Rig (3 Layers x 5 Tubes x 8 Holes)
// -------------------------------------------------------------
function HydroNFTStructure120() {
  const layerY = [ -1.0, 0.0, 1.05 ];
  const tubeX = [ -1.35, -0.78, -0.01, 0.78, 1.35 ];
  const holeZ = [ -1.75, -1.25, -0.75, -0.25, 0.25, 0.75, 1.25, 1.75 ];

  return (
    <group>
      {/* 3 Tier Levels */}
      {layerY.map((y, lIdx) => (
        <group key={`layer-${lIdx}`} position={[0, y, 0]}>
          {/* 5 PVC Tubes per Layer */}
          {tubeX.map((x, tIdx) => (
            <group key={`tube-${tIdx}`} position={[x, 0, 0]}>
              {/* White Food-Grade PVC Channel extending along Z */}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.18, 0.18, 4.2, 28]} />
                <meshStandardMaterial
                  color="#f1f5f9"
                  roughness={0.25}
                  metalness={0.08}
                />
              </mesh>

              {/* End Caps on both sides */}
              <mesh position={[0, 0, -2.1]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.19, 0.19, 0.08, 24]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.4} />
              </mesh>
              <mesh position={[0, 0, 2.1]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.19, 0.19, 0.08, 24]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.4} />
              </mesh>

              {/* Net pot holes cutout rings along the tube */}
              {holeZ.map((hz, hIdx) => (
                <mesh key={`hole-${hIdx}`} position={[0, 0.181, hz]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.11, 0.14, 20]} />
                  <meshBasicMaterial color="#1e293b" side={THREE.DoubleSide} />
                </mesh>
              ))}

              {/* Internal NFT nutrient water stream line */}
              <mesh position={[0, 0.182, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.04, 3.8]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.35} />
              </mesh>
            </group>
          ))}

          {/* Cross support beams beneath the 5 tubes */}
          {[-1.6, 0, 1.6].map((zBeam, bIdx) => (
            <mesh key={`beam-${bIdx}`} position={[0, -0.16, zBeam]}>
              <boxGeometry args={[3.2, 0.08, 0.08]} />
              <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Vertical Metal Rack Framing (Uprights) */}
      {[-1.6, 1.6].map((xPost, px) =>
        [-1.8, 1.8].map((zPost, pz) => (
          <mesh key={`upright-${px}-${pz}`} position={[xPost, 0.05, zPost]}>
            <boxGeometry args={[0.08, 2.7, 0.08]} />
            <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.2} />
          </mesh>
        ))
      )}

      {/* Bottom Reservoir Basin */}
      <mesh position={[0, -1.6, 0]}>
        <boxGeometry args={[3.1, 0.5, 3.8]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} />
      </mesh>
    </group>
  );
}

// -------------------------------------------------------------
// Physical GLB Model Component with 120 Plant Raycast Interactivity
// -------------------------------------------------------------
function PhysicalGLBTwin({
  plants,
  selectedPlantId,
  onSelectPlant
}: {
  plants: PlantCVData[];
  selectedPlantId: string;
  onSelectPlant: (pid: string) => void;
}) {
  const { scene } = useGLTF('/hydroponic.glb') as any;

  // Clone scene so we can color/select plants without mutating global GLTF
  const clonedScene = useMemo(() => {
    return scene.clone(true);
  }, [scene]);

  // Apply colors to the 120 plants based on CV diagnostics
  useEffect(() => {
    if (!clonedScene) return;

    clonedScene.traverse((obj: any) => {
      if (obj.isMesh && obj.name.includes('Plant')) {
        const pid = GLB_TO_PID[obj.name];
        const plantData = plants.find((p) => p.plant_id === pid);

        if (plantData) {
          // Clone material for this individual plant so we can tint it independently
          const mat = obj.material.clone();
          if (plantData.stress_state === 'necrosis') {
            mat.color = new THREE.Color('#78350f');
          } else if (plantData.stress_state === 'chlorosis') {
            mat.color = new THREE.Color('#eab308');
          } else if (plantData.plant_id === selectedPlantId) {
            mat.color = new THREE.Color('#38bdf8');
          } else {
            mat.color = new THREE.Color('#22c55e');
          }
          obj.material = mat;
        }
      }
    });
  }, [clonedScene, plants, selectedPlantId]);

  return (
    <primitive
      object={clonedScene}
      scale={[0.1, 0.1, 0.1]}
      position={[3.0, 0, 0]}
      onClick={(e: any) => {
        e.stopPropagation();
        let target = e.object;
        while (target && !target.name.includes('Plant') && target.parent) {
          target = target.parent;
        }
        if (target && target.name.includes('Plant')) {
          const pid = GLB_TO_PID[target.name];
          if (pid) onSelectPlant(pid);
        }
      }}
    />
  );
}

// -------------------------------------------------------------
// Main Hydro3DPlantField Component
// -------------------------------------------------------------
export const Hydro3DPlantField: React.FC<Hydro3DPlantFieldProps> = ({
  onSwitchToCamera,
  selectedPlantIdProp
}) => {
  const [plants, setPlants] = useState<PlantCVData[]>([]);
  const [selectedPlantId, setSelectedPlantId] = useState<string>(selectedPlantIdProp || 'P_L2_T1_02');
  const [layerFilter, setLayerFilter] = useState<number | 'all'>('all');
  const [renderMode, setRenderMode] = useState<'canopy' | 'glb'>('canopy');
  const [species, setSpecies] = useState<'Lettuce' | 'Spinach' | 'Tomato' | 'Coriander' | 'Basil'>('Lettuce');

  const fetchPlants = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/hydro/cv/plants`);
      setPlants(res.data);
    } catch (err) {
      console.error('Failed to load plants from CV service:', err);
    }
  };

  useEffect(() => {
    fetchPlants();
    const interval = setInterval(fetchPlants, 4000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (selectedPlantIdProp) {
      setSelectedPlantId(selectedPlantIdProp);
    }
  }, [selectedPlantIdProp]);

  const selectedPlant = plants.find((p) => p.plant_id === selectedPlantId) || plants[0];

  const visiblePlants = layerFilter === 'all'
    ? plants
    : plants.filter((p) => p.layer_number === layerFilter);

  return (
    <div className="w-full h-full relative flex flex-col bg-[#0b1015] select-none overflow-hidden font-sans">
      {/* ââ Sub-Toolbar (Accessible, No Overlap) ââ */}
      <div className="px-5 py-2.5 bg-[#101722] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 z-10">
        {/* Left: Section Info */}
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
            <Sprout size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-white tracking-wide uppercase">
                3D Foliar Canopy Twin
              </h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono font-bold border border-emerald-500/30">
                120 Plants (3 Layers Ã 5 Tubes Ã 8 Holes)
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Click individual plants to inspect ExG canopy coverage, chlorosis, and necrosis diagnostics
            </p>
          </div>
        </div>

        {/* Right: Layer Filters & View Mode */}
        <div className="flex items-center gap-2">
          {/* Layer Filter Pills */}
          <div className="flex bg-slate-900/90 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
            <button
              onClick={() => setLayerFilter('all')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                layerFilter === 'all' ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              All Layers (120)
            </button>
            <button
              onClick={() => setLayerFilter(1)}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                layerFilter === 1 ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              L1 Nursery (40)
            </button>
            <button
              onClick={() => setLayerFilter(2)}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                layerFilter === 2 ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              L2 Veg (40)
            </button>
            <button
              onClick={() => setLayerFilter(3)}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                layerFilter === 3 ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              L3 Mature (40)
            </button>
          </div>

          {/* Species Switcher */}
          <div className="flex bg-slate-900/90 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
            {[
              { id: 'Lettuce', label: '🥬 Lettuce' },
              { id: 'Spinach', label: '🍃 Spinach' },
              { id: 'Tomato', label: '🍅 Tomato' },
              { id: 'Coriander', label: '🌿 Coriander' },
              { id: 'Basil', label: '🌱 Basil' },
            ].map((sp) => (
              <button
                key={sp.id}
                onClick={() => setSpecies(sp.id as any)}
                className={`px-2 py-1 rounded-lg transition-all ${
                  species === sp.id ? 'bg-emerald-600 text-white shadow-sm font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>

          {/* Render Mode Switcher */}
          <div className="flex bg-slate-900/90 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
            <button
              onClick={() => setRenderMode('canopy')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all ${
                renderMode === 'canopy' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles size={12} /> Canopy Matrix
            </button>
            <button
              onClick={() => setRenderMode('glb')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all ${
                renderMode === 'glb' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers size={12} /> Physical GLB Twin
            </button>
          </div>
        </div>
      </div>

      {/* ââ 3D Canvas ââ */}
      <div className="flex-1 w-full h-full min-h-0 relative">
        <Canvas
          shadows
          camera={{ position: [0, 2.2, 5.2], fov: 46 }}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
        >
          <color attach="background" args={['#090e13']} />
          <ambientLight intensity={0.9} />
          <directionalLight position={[6, 9, 6]} intensity={1.5} castShadow />
          <directionalLight position={[-6, 5, -4]} intensity={0.6} color="#38bdf8" />
          <pointLight position={[0, 2, 0]} intensity={0.8} color="#ffffff" />

          {renderMode === 'canopy' ? (
            <>
              {/* 3-Layer x 5-Tube x 8-Hole Structure */}
              <HydroNFTStructure120 />

              {/* 120 Interactive Plants with Stage & Species Accuracy */}
              {visiblePlants.map((plant) => (
                <Plant3DMesh
                  key={plant.plant_id}
                  plant={plant}
                  species={species}
                  isSelected={selectedPlantId === plant.plant_id}
                  onSelect={() => setSelectedPlantId(plant.plant_id)}
                />
              ))}
            </>
          ) : (
            <PhysicalGLBTwin
              plants={plants}
              selectedPlantId={selectedPlantId}
              onSelectPlant={(pid) => setSelectedPlantId(pid)}
            />
          )}

          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.06}
            minDistance={2.0}
            maxDistance={12.0}
            maxPolarAngle={Math.PI / 1.95}
          />
        </Canvas>

        {/* ââ Floating Plant Diagnostic Inspector Card ââ */}
        {selectedPlant && (
          <div className="absolute bottom-4 right-4 z-20 w-80 bg-[#111923]/95 backdrop-blur-xl rounded-2xl border border-slate-700/80 shadow-2xl p-4 text-xs font-sans animate-in fade-in slide-in-from-bottom-3 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full ${
                    selectedPlant.stress_state === 'necrosis'
                      ? 'bg-rose-500 animate-pulse'
                      : (selectedPlant.stress_state === 'chlorosis' ? 'bg-amber-400' : 'bg-emerald-400')
                  }`}
                />
                <div>
                  <h4 className="font-extrabold text-sm text-white font-mono">{selectedPlant.plant_id}</h4>
                  <p className="text-[10px] text-slate-400">{selectedPlant.name}</p>
                </div>
              </div>

              <span
                className={`px-2 py-0.5 rounded-full font-bold text-[9px] uppercase border ${
                  selectedPlant.stress_state === 'necrosis'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : (selectedPlant.stress_state === 'chlorosis'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40')
                }`}
              >
                {selectedPlant.stress_state.replace('_', ' ')}
              </span>
            </div>

            {/* Health Score & Diagnostics */}
            <div className="grid grid-cols-3 gap-2 my-2.5 text-center">
              <div className="p-2 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[9px] uppercase text-slate-400 font-bold">Health</div>
                <div
                  className={`text-base font-extrabold ${
                    selectedPlant.health_score > 85
                      ? 'text-emerald-400'
                      : (selectedPlant.health_score > 70 ? 'text-amber-400' : 'text-rose-400')
                  }`}
                >
                  {selectedPlant.health_score}%
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[9px] uppercase text-slate-400 font-bold">Chlorosis</div>
                <div
                  className={`text-base font-extrabold ${
                    selectedPlant.chlorosis_pct > 15 ? 'text-amber-400 font-bold' : 'text-slate-300'
                  }`}
                >
                  {selectedPlant.chlorosis_pct}%
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[9px] uppercase text-slate-400 font-bold">Necrosis</div>
                <div
                  className={`text-base font-extrabold ${
                    selectedPlant.necrosis_pct > 8 ? 'text-rose-400 font-bold' : 'text-slate-300'
                  }`}
                >
                  {selectedPlant.necrosis_pct}%
                </div>
              </div>
            </div>

            {/* Plant Physical Coordinates & Phenotyping */}
            <div className="space-y-1.5 py-2 border-t border-slate-800 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Position in Rig:</span>
                <span className="font-semibold text-white">
                  Layer {selectedPlant.layer_number} â¢ Tube {selectedPlant.tube_number} â¢ Hole {selectedPlant.hole_number}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Plant Age &amp; Height:</span>
                <span className="font-semibold text-slate-200">
                  {selectedPlant.age_days}d ({selectedPlant.height_cm} cm)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Est. Foliar Biomass:</span>
                <span className="font-semibold text-emerald-400">{selectedPlant.biomass_estimate_g} g</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Leaf Elevation Angle:</span>
                <span className="font-mono text-cyan-300">{selectedPlant.leaf_angle_deg}Â°</span>
              </div>
            </div>

            {/* AI/CV Diagnostic Report */}
            <div className="mt-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                <Activity size={12} /> CV Diagnostic Analysis
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                {selectedPlant.diagnosis}
              </p>
              <div className="pt-1 text-[10px] text-amber-300/90 font-medium">
                ð¡ {selectedPlant.recommendation}
              </div>
            </div>

            {/* Shortcut to Camera View */}
            <div className="mt-2.5">
              <button
                onClick={() => onSwitchToCamera?.(selectedPlant.cam_id)}
                className="w-full py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 font-bold text-xs text-white shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Camera size={13} /> View in Surveillance Cam ({selectedPlant.cam_id})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

useGLTF.preload('/hydroponic.glb');

import { useState, useEffect, useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import axios from 'axios';
import { BACKEND_URL } from '@/utils/apiUrl';
import {
  Wind, Thermometer, Droplets, Activity,
  RotateCcw, Radio, RefreshCw, Compass, Layers,
  Flame, ShieldAlert, Sparkles
} from 'lucide-react';

interface SensorData {
  aqi: number;
  pm25: number;
  pm10: number;
  co2: number;
  temperature: number;
  humidity: number;
  smoke: number;
  ch4: number;
  lpg: number;
  co: number;
  lastUpdated: string;
}

// ── Atmospheric Wind & Particulate Stream Simulation ──
function WindStreamSimulation({ pm25, pm10, aqi }: { pm25: number; pm10: number; aqi: number }) {
  const count = Math.min(450, Math.max(120, Math.round(pm25 * 6 + pm10 * 3)));
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Atmospheric particle color
  const color = useMemo(() => {
    if (aqi <= 50) return new THREE.Color(0x38bdf8); // Sky blue
    if (aqi <= 100) return new THREE.Color(0xfbbf24); // Warm Amber
    return new THREE.Color(0xf43f5e); // Rose / Red
  }, [aqi]);

  const windParticles = useMemo(() => {
    const temp = [];
    for (let i = 0; i < count; i++) {
      temp.push({
        x: (Math.random() - 0.5) * 18,
        y: Math.random() * 8 + 0.3,
        z: (Math.random() - 0.5) * 18,
        speedX: 0.8 + Math.random() * 1.5,
        factor: Math.random() * Math.PI * 2,
        scale: Math.random() * 0.05 + 0.02
      });
    }
    return temp;
  }, [count]);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    windParticles.forEach((p, i) => {
      // Wind drifts primarily along X direction with gentle turbulence
      p.x += delta * (p.speedX * 2.5);
      p.y += Math.sin(state.clock.elapsedTime * 1.5 + p.factor) * 0.008;
      p.z += Math.cos(state.clock.elapsedTime * 0.8 + p.factor) * 0.012;

      // Wrap around bounds
      if (p.x > 9) p.x = -9;
      if (p.z > 9) p.z = -9;
      if (p.z < -9) p.z = 9;

      dummy.position.set(p.x, p.y, p.z);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      meshRef.current?.setMatrixAt(i, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 6, 6]} />
      <meshBasicMaterial color={color} transparent opacity={0.6} />
    </instancedMesh>
  );
}

// ── Outdoor Environmental Monitoring Mast & Instrumentation ──
function OutdoorWeatherMast({ data, deviceName }: { data: SensorData; deviceName: string }) {
  const anemometerRef = useRef<THREE.Group>(null);
  const statusBeaconRef = useRef<THREE.Mesh>(null);

  // Status color based on AQI
  const statusColor = useMemo(() => {
    if (data.aqi <= 50) return '#10b981';
    if (data.aqi <= 100) return '#f59e0b';
    return '#ef4444';
  }, [data.aqi]);

  useFrame((_, delta) => {
    if (anemometerRef.current) {
      // Rotate 3-cup wind speed anemometer continuously
      anemometerRef.current.rotation.y += delta * 4.5;
    }
    if (statusBeaconRef.current) {
      statusBeaconRef.current.rotation.y += delta * 1.2;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Heavy Concrete Foundation Block */}
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[3.2, 0.3, 3.2]} />
        <meshStandardMaterial color="#334155" roughness={0.9} metalness={0.1} />
      </mesh>

      {/* Safety Yellow Perimeter Stripes on Concrete */}
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.1, 3.1]} />
        <meshBasicMaterial color="#eab308" wireframe />
      </mesh>

      {/* Steel Base Pedestal */}
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.5, 0.65, 0.3, 8]} />
        <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.2} />
      </mesh>

      {/* Main Steel Lattice Mast Section 1 (0.6m to 3.0m) */}
      <mesh position={[0, 1.8, 0]}>
        <cylinderGeometry args={[0.18, 0.28, 2.7, 8]} />
        <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Steel Truss Cross Braces */}
      {[1.0, 1.6, 2.2, 2.8].map((yPos, idx) => (
        <mesh key={idx} position={[0, yPos, 0]} rotation={[0, idx * (Math.PI / 4), 0]}>
          <torusGeometry args={[0.26 - idx * 0.02, 0.02, 8, 8]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} />
        </mesh>
      ))}

      {/* Solar Panel Array on Mast for Remote Field Autonomy */}
      <group position={[0, 2.2, 0.4]} rotation={[-Math.PI / 6, 0, 0]}>
        {/* Support Arm */}
        <mesh position={[0, 0, -0.2]}>
          <boxGeometry args={[0.08, 0.08, 0.4]} />
          <meshStandardMaterial color="#475569" metalness={0.9} />
        </mesh>
        {/* Solar Panel Frame */}
        <mesh>
          <boxGeometry args={[1.4, 0.9, 0.05]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} />
        </mesh>
        {/* Blue Silicon Photovoltaic Cells */}
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[1.32, 0.82]} />
          <meshStandardMaterial color="#1e3a8a" roughness={0.2} metalness={0.7} />
        </mesh>
      </group>

      {/* Weatherproof Telemetry & Battery Control Cabinet */}
      <mesh position={[0, 1.2, -0.35]}>
        <boxGeometry args={[0.6, 0.8, 0.4]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.6} roughness={0.3} />
      </mesh>

      {/* Upper Mast Section (3.0m to 6.0m) */}
      <mesh position={[0, 4.4, 0]}>
        <cylinderGeometry args={[0.09, 0.18, 2.6, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>

      {/* Lower Boom: Stevenson Shield for Ambient Temp & Humidity */}
      <group position={[0.7, 3.5, 0]}>
        <mesh position={[-0.35, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.7, 8]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        {/* Louvered Radiation Shield Rings */}
        {[0, 0.08, 0.16, 0.24].map((y, i) => (
          <mesh key={i} position={[0, y - 0.12, 0]}>
            <cylinderGeometry args={[0.2, 0.22, 0.05, 16]} />
            <meshStandardMaterial color="#ffffff" roughness={0.3} />
          </mesh>
        ))}
      </group>

      {/* Mid Boom: Multi-Gas Atmospheric Spectrometer Chamber */}
      <group position={[-0.7, 4.2, 0]}>
        <mesh position={[0.35, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.7, 8]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.18, 0.18, 0.45, 16]} />
          <meshStandardMaterial color="#334155" metalness={0.8} />
        </mesh>
        {/* Glowing Gas Detection Port */}
        <mesh position={[0, 0, 0.19]}>
          <circleGeometry args={[0.08, 16]} />
          <meshBasicMaterial color={statusColor} />
        </mesh>
      </group>

      {/* Upper Boom: Optical PM2.5 / PM10 Cyclone Sampling Head */}
      <group position={[0, 5.2, 0.6]}>
        <mesh position={[0, 0, -0.3]}>
          <boxGeometry args={[0.04, 0.04, 0.6]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        {/* Cyclone Inverted Cone Head */}
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[0.14, 0.06, 0.25, 16]} />
          <meshStandardMaterial color="#0284c7" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.28, 0]}>
          <cylinderGeometry args={[0.18, 0.18, 0.12, 16]} />
          <meshStandardMaterial color="#0369a1" metalness={0.9} />
        </mesh>
      </group>

      {/* Top Mast Crown: Anemometer & Wind Vane (at 6.2m) */}
      <group position={[0, 5.8, 0]}>
        {/* Rotating 3-Cup Anemometer */}
        <group ref={anemometerRef} position={[0, 0.35, 0]}>
          <mesh>
            <cylinderGeometry args={[0.06, 0.06, 0.1, 16]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((angle, idx) => (
            <group key={idx} rotation={[0, angle, 0]}>
              <mesh position={[0.2, 0, 0]}>
                <boxGeometry args={[0.4, 0.015, 0.015]} />
                <meshStandardMaterial color="#64748b" />
              </mesh>
              {/* Cup */}
              <mesh position={[0.4, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <sphereGeometry args={[0.07, 12, 12, 0, Math.PI]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.8} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Aerodynamic Directional Wind Vane */}
        <group position={[0, 0.15, 0]} rotation={[0, Math.PI / 4, 0]}>
          <mesh position={[0.15, 0, 0]}>
            <boxGeometry args={[0.5, 0.02, 0.02]} />
            <meshStandardMaterial color="#eab308" metalness={0.9} />
          </mesh>
          {/* Tail Fin */}
          <mesh position={[-0.1, 0.06, 0]}>
            <boxGeometry args={[0.18, 0.16, 0.01]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
        </group>

        {/* Aviation Hazard Warning Beacon */}
        <mesh ref={statusBeaconRef} position={[0, 0.58, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.12, 16]} />
          <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={2.5} />
        </mesh>
      </group>

      {/* Floating 3D Holographic Billboards */}
      <Html position={[0, 6.7, 0]} center distanceFactor={10}>
        <div className="flex flex-col items-center pointer-events-none select-none">
          <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2 rounded-xl border border-white/20 shadow-2xl flex items-center gap-3">
            <span
              className="w-3.5 h-3.5 rounded-full animate-ping"
              style={{ backgroundColor: statusColor }}
            />
            <div>
              <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                {deviceName}
              </div>
              <div className="text-sm font-extrabold text-white flex items-center gap-2">
                <span>AQI {data.aqi.toFixed(1)}</span>
                <span
                  className="text-xs px-2 py-0.5 rounded-full font-semibold"
                  style={{
                    backgroundColor: `${statusColor}22`,
                    color: statusColor,
                    border: `1px solid ${statusColor}66`
                  }}
                >
                  {data.aqi <= 50 ? 'Good' : data.aqi <= 100 ? 'Moderate' : 'Poor Air'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Html>
    </group>
  );
}

// ── Procedural Conifer / Pine Tree ──
function PineTree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      {/* Trunk */}
      <mesh position={[0, 0.7, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.26, 1.4, 8]} />
        <meshStandardMaterial color="#451a03" roughness={0.9} />
      </mesh>
      {/* Tiered Conical Foliage */}
      <mesh position={[0, 1.6, 0]} castShadow>
        <coneGeometry args={[1.35, 1.5, 8]} />
        <meshStandardMaterial color="#14532d" roughness={0.7} />
      </mesh>
      <mesh position={[0, 2.5, 0]} castShadow>
        <coneGeometry args={[1.05, 1.4, 8]} />
        <meshStandardMaterial color="#166534" roughness={0.7} />
      </mesh>
      <mesh position={[0, 3.3, 0]} castShadow>
        <coneGeometry args={[0.75, 1.2, 8]} />
        <meshStandardMaterial color="#15803d" roughness={0.7} />
      </mesh>
      <mesh position={[0, 3.9, 0]} castShadow>
        <coneGeometry args={[0.45, 0.9, 8]} />
        <meshStandardMaterial color="#22c55e" roughness={0.7} />
      </mesh>
    </group>
  );
}

// ── Broadleaf / Deciduous Tree ──
function BroadleafTree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      {/* Trunk with slight lean */}
      <mesh position={[0, 1.0, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.3, 2.0, 8]} />
        <meshStandardMaterial color="#5c3817" roughness={0.9} />
      </mesh>
      {/* Clustered Foliage Canopy */}
      <mesh position={[0, 2.4, 0]} castShadow>
        <sphereGeometry args={[1.3, 12, 12]} />
        <meshStandardMaterial color="#166534" roughness={0.6} />
      </mesh>
      <mesh position={[0.45, 2.9, 0.35]} castShadow>
        <sphereGeometry args={[0.95, 10, 10]} />
        <meshStandardMaterial color="#22c55e" roughness={0.6} />
      </mesh>
      <mesh position={[-0.45, 2.8, -0.25]} castShadow>
        <sphereGeometry args={[1.0, 10, 10]} />
        <meshStandardMaterial color="#15803d" roughness={0.6} />
      </mesh>
      <mesh position={[0.1, 3.3, -0.1]} castShadow>
        <sphereGeometry args={[0.8, 10, 10]} />
        <meshStandardMaterial color="#4ade80" roughness={0.6} />
      </mesh>
    </group>
  );
}

// ── Understory Shrub & Flower Bush ──
function Bush({ position, scale = 1, color = '#15803d' }: { position: [number, number, number]; scale?: number; color?: string }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.35, 0]}>
        <sphereGeometry args={[0.6, 8, 8]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      <mesh position={[0.25, 0.45, 0.15]}>
        <sphereGeometry args={[0.45, 8, 8]} />
        <meshStandardMaterial color="#22c55e" roughness={0.8} />
      </mesh>
      <mesh position={[-0.2, 0.3, -0.1]}>
        <sphereGeometry args={[0.5, 8, 8]} />
        <meshStandardMaterial color="#14532d" roughness={0.8} />
      </mesh>
    </group>
  );
}

// ── Outdoor Environment & Terrain with Lush Landscape ──
function OutdoorTerrain() {
  return (
    <group position={[0, 0, 0]}>
      {/* Ground Grid */}
      <gridHelper args={[26, 26, 0x38bdf8, 0x1e293b]} position={[0, 0.01, 0]} />

      {/* Ground Soil & Lawn Base */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[26, 0.1, 26]} />
        <meshStandardMaterial color="#0f172a" roughness={0.9} metalness={0.1} />
      </mesh>

      {/* Natural Green Grass Patches around Station */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.2, 12.5, 32]} />
        <meshStandardMaterial color="#14532d" roughness={0.9} opacity={0.35} transparent />
      </mesh>

      {/* Access Stone Walkway to Station */}
      {[-2.8, -2.1, -1.4, -0.7].map((z, i) => (
        <mesh key={i} position={[0, 0.02, z + 5.5]}>
          <boxGeometry args={[1.2, 0.04, 0.5]} />
          <meshStandardMaterial color="#475569" roughness={0.8} />
        </mesh>
      ))}

      {/* ── Perimeter Warning Beacons ── */}
      {[
        [-4.5, -4.5],
        [4.5, -4.5],
        [-4.5, 4.5],
        [4.5, 4.5]
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.4, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.8, 8]} />
            <meshStandardMaterial color="#eab308" />
          </mesh>
          <mesh position={[0, 0.85, 0]}>
            <sphereGeometry args={[0.08, 12, 12]} />
            <meshBasicMaterial color="#eab308" />
          </mesh>
        </group>
      ))}

      {/* ── Surrounding Trees & Botanical Landscape ── */}
      {/* Background Tall Pine Trees */}
      <PineTree position={[-8.5, 0, -8.0]} scale={1.3} />
      <PineTree position={[-6.2, 0, -9.5]} scale={1.1} />
      <PineTree position={[6.5, 0, -9.0]} scale={1.25} />
      <PineTree position={[9.0, 0, -7.5]} scale={1.15} />
      <PineTree position={[9.5, 0, 2.5]} scale={1.2} />
      <PineTree position={[-9.5, 0, 2.0]} scale={1.25} />

      {/* Deciduous / Broadleaf Trees */}
      <BroadleafTree position={[-7.5, 0, 7.5]} scale={1.2} />
      <BroadleafTree position={[-9.0, 0, -2.5]} scale={1.1} />
      <BroadleafTree position={[8.0, 0, -3.0]} scale={1.2} />
      <BroadleafTree position={[7.5, 0, 7.0]} scale={1.15} />
      <BroadleafTree position={[3.5, 0, -8.5]} scale={0.95} />
      <BroadleafTree position={[-3.5, 0, -8.5]} scale={0.95} />

      {/* Foreground Natural Shrubbery & Bushes */}
      <Bush position={[-3.8, 0, -3.6]} scale={1.1} color="#15803d" />
      <Bush position={[3.8, 0, -3.6]} scale={1.05} color="#166534" />
      <Bush position={[-3.6, 0, 3.8]} scale={1.15} color="#15803d" />
      <Bush position={[3.6, 0, 3.8]} scale={1.1} color="#22c55e" />
      <Bush position={[-5.8, 0, 0]} scale={1.3} color="#14532d" />
      <Bush position={[5.8, 0, 0.5]} scale={1.25} color="#15803d" />
      <Bush position={[-2.2, 0, 5.0]} scale={0.8} color="#166534" />
      <Bush position={[2.2, 0, 5.0]} scale={0.85} color="#15803d" />
      <Bush position={[-7.0, 0, 4.5]} scale={1.0} color="#22c55e" />
      <Bush position={[6.8, 0, 4.5]} scale={0.95} color="#14532d" />
    </group>
  );
}

// ── Main Outdoor Air Quality 3D Digital Twin Viewer ──
export default function OutdoorAirQuality3DViewer({
  topologyId,
  deviceName
}: {
  topologyId: string | number;
  deviceName: string;
}) {
  const [data, setData] = useState<SensorData>({
    aqi: 65.0,
    pm25: 36.0,
    pm10: 62.0,
    co2: 416.0,
    temperature: 31.5,
    humidity: 53.0,
    smoke: 30.0,
    ch4: 2.05,
    lpg: 14.5,
    co: 0.58,
    lastUpdated: new Date().toISOString()
  });

  const [loading, setLoading] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const controlsRef = useRef<any>(null);

  const fetchSensorData = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/topologies/${topologyId}`);
      if (res.data && res.data.nodes && res.data.nodes.length > 0) {
        const node = res.data.nodes[0];
        const sensors = node.sensors || [];

        const findVal = (type: string, fallback: number) => {
          const s = sensors.find((item: any) => item.sensorType === type);
          return s && s.value !== undefined ? Number(s.value) : fallback;
        };

        setData({
          aqi: findVal('aqi', 65.0),
          pm25: findVal('pm25', 36.0),
          pm10: findVal('pm10', 62.0),
          co2: findVal('co2', 416.0),
          temperature: findVal('temperature', 31.5),
          humidity: findVal('humidity', 53.0),
          smoke: findVal('smoke', 30.0),
          ch4: findVal('ch4', 2.05),
          lpg: findVal('lpg', 14.5),
          co: findVal('co', 0.58),
          lastUpdated: new Date().toISOString()
        });
      }
      setLoading(false);
    } catch (err) {
      console.error('[OAQ-3D] Failed to fetch sensor readings:', err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSensorData();
    const interval = setInterval(fetchSensorData, 3000);
    return () => clearInterval(interval);
  }, [topologyId]);

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
  };

  return (
    <div className="relative w-full h-full bg-[#07090e] overflow-hidden select-none">
      {/* ── 3D Canvas Scene ── */}
      <Canvas
        camera={{ position: [0, 6, 12], fov: 45 }}
        style={{ width: '100%', height: '100%' }}
      >
        <color attach="background" args={['#06080d']} />
        <ambientLight intensity={0.9} />
        <directionalLight position={[10, 15, 8]} intensity={1.8} castShadow />
        <pointLight position={[0, 6, 0]} intensity={1.4} color="#38bdf8" />
        <pointLight position={[-4, 2, -4]} intensity={0.8} color="#eab308" />

        <OrbitControls
          ref={controlsRef}
          autoRotate={autoRotate}
          autoRotateSpeed={0.6}
          maxPolarAngle={Math.PI / 2 - 0.05}
          minDistance={3.5}
          maxDistance={25}
          target={[0, 3.2, 0]}
        />

        <OutdoorTerrain />
        <OutdoorWeatherMast data={data} deviceName={deviceName} />
        <WindStreamSimulation pm25={data.pm25} pm10={data.pm10} aqi={data.aqi} />
      </Canvas>

      {/* ── Top Floating Quick HUD ── */}
      <div className="absolute top-4 left-4 z-20 flex flex-col gap-2 pointer-events-auto">
        <div className="bg-slate-900/85 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10 shadow-2xl min-w-[290px]">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-wider text-white">
                3D Outdoor Atmospheric Twin
              </span>
            </div>
            <span className="text-[11px] text-cyan-400 font-mono font-semibold">LIVE DB SYNC</span>
          </div>
          <div className="text-sm font-extrabold text-white mb-1">{deviceName}</div>
          <p className="text-xs text-slate-400">
            Real-time atmospheric wind stream & particulate dispersion driven by PostgreSQL telemetry.
          </p>
        </div>
      </div>

      {/* ── Top-Right Controls Toolbar ── */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-2 pointer-events-auto">
        <button
          onClick={() => setAutoRotate(!autoRotate)}
          className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 shadow-lg ${
            autoRotate
              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
              : 'bg-slate-900/80 text-slate-400 border-white/10 hover:text-white'
          }`}
          title="Toggle Auto Orbit"
        >
          <Radio size={14} />
          {autoRotate ? 'Orbit ON' : 'Orbit Paused'}
        </button>

        <button
          onClick={resetCamera}
          className="p-2 rounded-xl bg-slate-900/80 text-slate-400 hover:text-white border border-white/10 transition-all shadow-lg"
          title="Reset Camera View"
        >
          <RotateCcw size={16} />
        </button>

        <button
          onClick={fetchSensorData}
          className="p-2 rounded-xl bg-slate-900/80 text-cyan-400 hover:text-cyan-300 border border-white/10 transition-all shadow-lg"
          title="Refresh Sensor Readings"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* ── Bottom Telemetry Floating Metric Strip ── */}
      <div className="absolute bottom-5 left-4 right-4 z-20 pointer-events-auto flex items-center gap-3 overflow-x-auto pb-1">
        {/* AQI Badge */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <Activity size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Outdoor Air Quality</div>
            <div className="text-base font-extrabold text-white flex items-center gap-1.5">
              <span>{data.aqi.toFixed(1)}</span>
              <span className="text-[10px] font-bold text-amber-400">AQI</span>
            </div>
          </div>
        </div>

        {/* PM2.5 Fine Particulates */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Wind size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">PM2.5 Particles</div>
            <div className="text-base font-extrabold text-white">
              {data.pm25.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal">µg/m³</span>
            </div>
          </div>
        </div>

        {/* PM10 Coarse Particulates */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Layers size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">PM10 Coarse Dust</div>
            <div className="text-base font-extrabold text-white">
              {data.pm10.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal">µg/m³</span>
            </div>
          </div>
        </div>

        {/* CO2 Concentration */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <Compass size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">CO2 Ambient</div>
            <div className="text-base font-extrabold text-white">
              {data.co2.toFixed(0)} <span className="text-[10px] text-slate-400 font-normal">ppm</span>
            </div>
          </div>
        </div>

        {/* Ambient Temperature */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Thermometer size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Ambient Temp</div>
            <div className="text-base font-extrabold text-white">
              {data.temperature.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal">°C</span>
            </div>
          </div>
        </div>

        {/* Relative Humidity */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-teal-500/10 text-teal-400 border border-teal-500/20">
            <Droplets size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Atmospheric Humidity</div>
            <div className="text-base font-extrabold text-white">
              {data.humidity.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal">%</span>
            </div>
          </div>
        </div>

        {/* Smoke Level */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <Flame size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Smoke Level</div>
            <div className="text-base font-extrabold text-white">
              {data.smoke.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal">ppm</span>
            </div>
          </div>
        </div>

        {/* Carbon Monoxide CO */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
            <ShieldAlert size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">CO Concentration</div>
            <div className="text-base font-extrabold text-white">
              {data.co.toFixed(2)} <span className="text-[10px] text-slate-400 font-normal">ppm</span>
            </div>
          </div>
        </div>

        {/* Methane CH4 */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Sparkles size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Methane CH4</div>
            <div className="text-base font-extrabold text-white">
              {data.ch4.toFixed(2)} <span className="text-[10px] text-slate-400 font-normal">ppm</span>
            </div>
          </div>
        </div>

        {/* LPG */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-orange-500/10 text-orange-400 border border-orange-500/20">
            <Flame size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">LPG Gas</div>
            <div className="text-base font-extrabold text-white">
              {data.lpg.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal">ppm</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

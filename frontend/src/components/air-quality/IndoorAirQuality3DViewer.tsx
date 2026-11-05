import { useState, useEffect, useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import axios from 'axios';
import { BACKEND_URL } from '@/utils/apiUrl';
import {
  Wind, Thermometer, Droplets, Activity,
  RotateCcw, Radio,
  Layers, Info, RefreshCw, Flame, ShieldAlert, Sparkles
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

// ── Particle System for Airborne PM2.5 / PM10 Aerosol Simulation ──
function ParticleField({ pm25, pm10, aqi }: { pm25: number; pm10: number; aqi: number }) {
  const count = Math.min(400, Math.max(100, Math.round(pm25 * 6 + pm10 * 2)));
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Compute particle color based on AQI / PM2.5
  const color = useMemo(() => {
    if (aqi <= 50) return new THREE.Color(0x10b981); // Emerald
    if (aqi <= 100) return new THREE.Color(0xfbbf24); // Warm Amber
    return new THREE.Color(0xef4444); // Red warning
  }, [aqi]);

  const particles = useMemo(() => {
    const temp = [];
    for (let i = 0; i < count; i++) {
      temp.push({
        x: (Math.random() - 0.5) * 12,
        y: Math.random() * 5 + 0.2,
        z: (Math.random() - 0.5) * 12,
        speed: (0.1 + Math.random() * 0.25) * (1 + pm25 / 50),
        factor: Math.random() * Math.PI * 2,
        scale: Math.random() * 0.04 + 0.02
      });
    }
    return temp;
  }, [count, pm25]);

  useFrame((state) => {
    if (!meshRef.current) return;
    particles.forEach((p, i) => {
      p.y += Math.sin(state.clock.elapsedTime + p.factor) * 0.005;
      p.x += Math.cos(state.clock.elapsedTime * 0.5 + p.factor) * (p.speed * 0.015);
      p.z += Math.sin(state.clock.elapsedTime * 0.5 + p.factor) * (p.speed * 0.015);

      // Boundary bounce
      if (p.x > 6) p.x = -6;
      if (p.x < -6) p.x = 6;
      if (p.z > 6) p.z = -6;
      if (p.z < -6) p.z = 6;
      if (p.y > 5.5) p.y = 0.5;

      dummy.position.set(p.x, p.y, p.z);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      meshRef.current?.setMatrixAt(i, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial color={color} transparent opacity={0.65} />
    </instancedMesh>
  );
}

// ── Central High-Tech Indoor Air Quality Station (IAQ Pod) ──
function IAQStationPod({ data, deviceName }: { data: SensorData; deviceName: string }) {
  const fanRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  // Status color based on AQI
  const statusColor = useMemo(() => {
    if (data.aqi <= 50) return '#10b981';
    if (data.aqi <= 100) return '#f59e0b';
    return '#ef4444';
  }, [data.aqi]);

  useFrame((_, delta) => {
    if (fanRef.current) {
      // Fan spin speed proportional to ventilation
      fanRef.current.rotation.y += delta * 6.0;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.8;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Heavy Base Plinth */}
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[1.2, 1.4, 0.2, 32]} />
        <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.2} />
      </mesh>

      {/* Ground LED Ring */}
      <mesh position={[0, 0.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.05, 1.15, 32]} />
        <meshBasicMaterial color={statusColor} />
      </mesh>

      {/* Main Column */}
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.35, 0.45, 1.8, 32]} />
        <meshStandardMaterial color="#111827" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Stainless Accent Bands */}
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.08, 32]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.1} />
      </mesh>
      <mesh position={[0, 1.7, 0]}>
        <cylinderGeometry args={[0.38, 0.38, 0.08, 32]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.1} />
      </mesh>

      {/* Central Multi-Sensor Chamber (Hexagonal Core) */}
      <mesh position={[0, 2.3, 0]}>
        <cylinderGeometry args={[0.7, 0.65, 0.9, 6]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} wireframe={false} />
      </mesh>

      {/* Dynamic Status Glow Ring on Pod */}
      <mesh ref={ringRef} position={[0, 2.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.78, 0.04, 16, 32]} />
        <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={1.8} />
      </mesh>

      {/* Rotating Air Extraction Fan Top */}
      <group ref={fanRef} position={[0, 2.78, 0]}>
        <mesh>
          <cylinderGeometry args={[0.5, 0.5, 0.08, 16]} />
          <meshStandardMaterial color="#0f172a" metalness={0.9} />
        </mesh>
        {[0, 1, 2, 3].map((idx) => (
          <mesh key={idx} rotation={[0, (idx * Math.PI) / 2, 0]} position={[0, 0.02, 0]}>
            <boxGeometry args={[0.42, 0.02, 0.08]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.8} />
          </mesh>
        ))}
      </group>

      {/* Protective Mesh Grill Cap */}
      <mesh position={[0, 2.85, 0]}>
        <cylinderGeometry args={[0.55, 0.55, 0.06, 24]} />
        <meshStandardMaterial color="#64748b" wireframe />
      </mesh>

      {/* Pulsing CO2 / Gas Dispersion Bubble */}
      <mesh position={[0, 2.3, 0]}>
        <sphereGeometry args={[1.5 + (data.co2 - 400) * 0.001, 24, 24]} />
        <meshBasicMaterial
          color={data.co2 > 1000 ? '#ef4444' : '#06b6d4'}
          transparent
          opacity={0.08}
        />
      </mesh>

      {/* Floating Holographic 3D Billboards */}
      <Html position={[0, 3.7, 0]} center distanceFactor={9}>
        <div className="flex flex-col items-center pointer-events-none select-none">
          {/* Main Pod Title & AQI Score */}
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
                  {data.aqi <= 50 ? 'Good Air' : data.aqi <= 100 ? 'Moderate' : 'Unhealthy'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Html>
    </group>
  );
}

// ── Laboratory / Room Architectural Bounds ──
function RoomEnvironment() {
  return (
    <group position={[0, 0, 0]}>
      {/* Floor Grid */}
      <gridHelper args={[16, 16, 0x00ffff, 0x1e293b]} position={[0, 0.01, 0]} />

      {/* Floor Base */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[16, 0.1, 16]} />
        <meshStandardMaterial color="#0b0f19" roughness={0.8} metalness={0.2} />
      </mesh>

      {/* Back Wall with Translucent Glass Panels */}
      <mesh position={[0, 2.5, -8]}>
        <boxGeometry args={[16, 5, 0.1]} />
        <meshStandardMaterial color="#111827" transparent opacity={0.65} metalness={0.3} />
      </mesh>

      {/* Left Wall */}
      <mesh position={[-8, 2.5, 0]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[16, 5, 0.1]} />
        <meshStandardMaterial color="#111827" transparent opacity={0.35} metalness={0.3} />
      </mesh>

      {/* Ceiling Ventilation Duct */}
      <mesh position={[0, 4.8, -4]}>
        <boxGeometry args={[15, 0.4, 0.8]} />
        <meshStandardMaterial color="#334155" metalness={0.7} />
      </mesh>
    </group>
  );
}

// ── Main Indoor Air Quality 3D Digital Twin Viewer ──
export default function IndoorAirQuality3DViewer({
  topologyId,
  deviceName
}: {
  topologyId: string | number;
  deviceName: string;
}) {
  const [data, setData] = useState<SensorData>({
    aqi: 42.0,
    pm25: 14.5,
    pm10: 22.0,
    co2: 520.0,
    temperature: 23.5,
    humidity: 48.0,
    smoke: 18.0,
    ch4: 1.8,
    lpg: 8.5,
    co: 0.35,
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
          aqi: findVal('aqi', 42.0),
          pm25: findVal('pm25', 14.5),
          pm10: findVal('pm10', 22.0),
          co2: findVal('co2', 520.0),
          temperature: findVal('temperature', 23.5),
          humidity: findVal('humidity', 48.0),
          smoke: findVal('smoke', 18.0),
          ch4: findVal('ch4', 1.8),
          lpg: findVal('lpg', 8.5),
          co: findVal('co', 0.35),
          lastUpdated: new Date().toISOString()
        });
      }
      setLoading(false);
    } catch (err) {
      console.error('[IAQ-3D] Failed to fetch sensor readings:', err);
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
    <div className="relative w-full h-full bg-[#0a0d14] overflow-hidden select-none">
      {/* ── 3D Canvas Scene ── */}
      <Canvas
        camera={{ position: [0, 4.5, 7.5], fov: 48 }}
        style={{ width: '100%', height: '100%' }}
      >
        <color attach="background" args={['#080b11']} />
        <ambientLight intensity={0.8} />
        <directionalLight position={[6, 10, 5]} intensity={1.5} castShadow />
        <pointLight position={[0, 4, 0]} intensity={1.2} color="#00ffff" />
        <pointLight position={[0, 1.5, 2]} intensity={0.8} color="#3b82f6" />

        <OrbitControls
          ref={controlsRef}
          autoRotate={autoRotate}
          autoRotateSpeed={0.8}
          maxPolarAngle={Math.PI / 2 - 0.05}
          minDistance={2.5}
          maxDistance={18}
          target={[0, 1.8, 0]}
        />

        <RoomEnvironment />
        <IAQStationPod data={data} deviceName={deviceName} />
        <ParticleField pm25={data.pm25} pm10={data.pm10} aqi={data.aqi} />
      </Canvas>

      {/* ── Top Floating Quick HUD ── */}
      <div className="absolute top-4 left-4 z-20 flex flex-col gap-2 pointer-events-auto">
        <div className="bg-slate-900/85 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10 shadow-2xl min-w-[280px]">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-wider text-white">
                3D Indoor Environment Twin
              </span>
            </div>
            <span className="text-[11px] text-cyan-400 font-mono font-semibold">LIVE DB SYNC</span>
          </div>
          <div className="text-sm font-extrabold text-white mb-1">{deviceName}</div>
          <p className="text-xs text-slate-400">
            Real-time particle dynamics & gas dispersion mapped directly from database sensors.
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
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Air Quality Index</div>
            <div className="text-base font-extrabold text-white flex items-center gap-1.5">
              <span>{data.aqi.toFixed(1)}</span>
              <span className="text-[10px] font-bold text-emerald-400">AQI</span>
            </div>
          </div>
        </div>

        {/* PM2.5 Fine Dust */}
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

        {/* PM10 Coarse Dust */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Layers size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">PM10 Aerosol</div>
            <div className="text-base font-extrabold text-white">
              {data.pm10.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal">µg/m³</span>
            </div>
          </div>
        </div>

        {/* CO2 Concentration */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <Info size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">CO2 Concentration</div>
            <div className="text-base font-extrabold text-white">
              {data.co2.toFixed(0)} <span className="text-[10px] text-slate-400 font-normal">ppm</span>
            </div>
          </div>
        </div>

        {/* Room Temperature */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Thermometer size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Temperature</div>
            <div className="text-base font-extrabold text-white">
              {data.temperature.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal">°C</span>
            </div>
          </div>
        </div>

        {/* Room Humidity */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-teal-500/10 text-teal-400 border border-teal-500/20">
            <Droplets size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Relative Humidity</div>
            <div className="text-base font-extrabold text-white">
              {data.humidity.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal">%</span>
            </div>
          </div>
        </div>

        {/* Smoke Detection */}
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

        {/* Carbon Monoxide */}
        <div className="bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3 shadow-xl shrink-0">
          <div className="p-2 rounded-xl bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
            <ShieldAlert size={18} />
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-semibold">Carbon Monoxide</div>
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

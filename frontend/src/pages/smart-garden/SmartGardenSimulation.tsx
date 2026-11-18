import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Play, Square, RotateCcw, Sun, Zap
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';
import { useTheme } from '../../components/ThemeProvider';
import { BACKEND_URL } from '@/utils/apiUrl';

interface SmartGardenSimulationProps {
  globalTopologyId: number | string | null;
}

export default function SmartGardenSimulation({ globalTopologyId }: SmartGardenSimulationProps) {
  const { theme } = useTheme();
  const dark = theme === 'dark';

  // --- Simulation Setup Controls ---
  const [scenario, setScenario] = useState<string>('Peak Solar Noon & Scheduled Drip');
  const [solarIrradiance, setSolarIrradiance] = useState<number>(850); // W/m²
  const [panelSoiling, setPanelSoiling] = useState<string>('Clean Panels (0% Loss)');
  const [ambientTemp, setAmbientTemp] = useState<number>(31.0); // °C
  const [irrigationMode, setIrrigationMode] = useState<string>('Auto Threshold (< 35%)');
  const [flowRateSetting, setFlowRateSetting] = useState<number>(2.5); // L/min
  const [simulationSpeed, setSimulationSpeed] = useState<string>('1x (Real-time)');
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // --- Dynamic Simulation Output States ---
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [solarPower, setSolarPower] = useState<number>(325); // Watts
  const [solarVoltage, setSolarVoltage] = useState<number>(18.4); // Volts
  const [solarCurrent, setSolarCurrent] = useState<number>(17.6); // Amps
  const [soilMoistureZ1, setSoilMoistureZ1] = useState<number>(44.0); // %
  const [soilMoistureZ2, setSoilMoistureZ2] = useState<number>(41.5); // %
  const [isValveOpen, setIsValveOpen] = useState<boolean>(false);
  const [accumulatedWaterLiters, setAccumulatedWaterLiters] = useState<number>(18.5);
  const [batterySoc, setBatterySoc] = useState<number>(88.0); // %
  const [totalEnergyWh, setTotalEnergyWh] = useState<number>(1420);
  const [simulatedLogs, setSimulatedLogs] = useState<string[]>([]);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [centerTab, setCenterTab] = useState<'sandbox' | 'phases'>('sandbox');
  const [topologyName, setTopologyName] = useState<string>('Smart Garden Solar Station');

  // Fetch initial topology name
  useEffect(() => {
    if (!globalTopologyId) return;
    axios.get(`${BACKEND_URL}/api/topologies/${globalTopologyId}`)
      .then(res => {
        if (res.data?.name) setTopologyName(res.data.name);
      })
      .catch(() => {});
  }, [globalTopologyId]);

  // Simulation physics loop
  useEffect(() => {
    if (!isSimulating) return;

    const speedMultiplier = simulationSpeed.includes('5x') ? 5 : simulationSpeed.includes('2x') ? 2 : 1;
    const intervalTime = Math.max(200, 1000 / speedMultiplier);

    const interval = setInterval(() => {
      // 1. Solar Generation Calculation
      // Soiling derate: Clean = 1.0, Light = 0.88, Heavy = 0.65
      const soilingFactor = panelSoiling.includes('Clean') ? 1.0 : panelSoiling.includes('Dusty') ? 0.88 : 0.65;
      // Thermal derate: above 25°C loses 0.4% per °C
      const thermalLoss = Math.max(0, (ambientTemp - 25) * 0.004);
      const thermalFactor = Math.max(0.70, 1.0 - thermalLoss);
      
      // Target power (400W nominal peak at 1000 W/m²)
      let baseIrradiance = solarIrradiance;
      if (scenario.includes('Cloud Cover')) baseIrradiance = Math.min(320, solarIrradiance);
      if (scenario.includes('Night')) baseIrradiance = 0;

      const targetPower = Math.max(0, (baseIrradiance / 1000) * 380 * soilingFactor * thermalFactor);
      
      setSolarPower(prev => Math.max(0, +(prev + (targetPower - prev) * 0.15 + (Math.random() - 0.5) * 2).toFixed(1)));
      setSolarVoltage(prev => {
        const targetV = targetPower > 5 ? 18.2 + (Math.random() - 0.5) * 0.4 : 0.5;
        return +(prev + (targetV - prev) * 0.15).toFixed(2);
      });
      setSolarCurrent(prev => {
        const targetA = solarVoltage > 1 ? +(solarPower / solarVoltage).toFixed(2) : 0;
        return +(prev + (targetA - prev) * 0.15).toFixed(2);
      });

      // 2. Battery State of Charge & Energy Accumulation
      setBatterySoc(prev => {
        const netFlow = (solarPower > 40 ? 0.08 : -0.05);
        return Math.max(10, Math.min(100, +(prev + netFlow).toFixed(1)));
      });
      setTotalEnergyWh(prev => +(prev + (solarPower / 3600) * speedMultiplier).toFixed(1));

      // 3. Soil Moisture & Irrigation Dynamics
      const avgSoil = (soilMoistureZ1 + soilMoistureZ2) / 2;
      let valveShouldOpen = false;

      if (irrigationMode.includes('Manual Valve Open')) {
        valveShouldOpen = true;
      } else if (irrigationMode.includes('Auto Threshold')) {
        valveShouldOpen = avgSoil < 35;
      } else {
        valveShouldOpen = false;
      }

      setIsValveOpen(valveShouldOpen);

      if (valveShouldOpen) {
        // Irrigation replenishes soil
        setSoilMoistureZ1(prev => Math.min(85, +(prev + 0.45 * (flowRateSetting / 2.5)).toFixed(1)));
        setSoilMoistureZ2(prev => Math.min(82, +(prev + 0.40 * (flowRateSetting / 2.5)).toFixed(1)));
        setAccumulatedWaterLiters(prev => +(prev + (flowRateSetting / 60) * speedMultiplier).toFixed(2));
      } else {
        // Natural evapotranspiration drying out soil
        const dryingFactor = scenario.includes('Heatwave') ? 0.35 : 0.12;
        setSoilMoistureZ1(prev => Math.max(12, +(prev - dryingFactor + (Math.random() - 0.5) * 0.05).toFixed(1)));
        setSoilMoistureZ2(prev => Math.max(10, +(prev - dryingFactor * 0.9 + (Math.random() - 0.5) * 0.05).toFixed(1)));
      }

      // Record history frame
      const now = new Date().toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' });
      setHistoryData(prev => [
        ...prev,
        {
          time: now,
          power: solarPower,
          moistureZ1: soilMoistureZ1,
          moistureZ2: soilMoistureZ2,
          soc: batterySoc
        }
      ].slice(-16));

      // Periodic Log insertion
      if (Math.random() > 0.65) {
        let msg = `[${now}] Solar: ${solarPower}W (${solarVoltage}V/${solarCurrent}A) | Soil Z1: ${soilMoistureZ1}% | Valve: ${valveShouldOpen ? 'OPEN (FLOWING)' : 'CLOSED'} | Battery: ${batterySoc}%`;
        setSimulatedLogs(prev => [msg, ...prev].slice(0, 50));
      }

    }, intervalTime);

    return () => clearInterval(interval);
  }, [isSimulating, scenario, solarIrradiance, panelSoiling, ambientTemp, irrigationMode, flowRateSetting, simulationSpeed, solarPower, solarVoltage, solarCurrent, soilMoistureZ1, soilMoistureZ2, batterySoc]);

  const cardStyle: React.CSSProperties = {
    background: dark ? '#1c1d22' : '#ffffff',
    border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'}`,
    borderRadius: 18,
    padding: 22,
    boxShadow: dark ? '0 4px 20px rgba(0,0,0,0.30)' : '0 2px 8px rgba(0,0,0,0.04)',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    height: '100%',
    boxSizing: 'border-box',
  };

  const getSelectInputStyle = (fieldName: string): React.CSSProperties => ({
    height: 40,
    padding: '0 12px',
    borderRadius: 10,
    width: '100%',
    border: `1px solid ${focusedField === fieldName ? (dark ? '#10b981' : '#059669') : (dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)')}`,
    background: dark ? '#22232a' : '#f8fafc',
    fontSize: 13,
    color: dark ? '#f0f0f2' : '#17181c',
    outline: 'none',
    fontWeight: 600,
    boxShadow: focusedField === fieldName ? `0 0 0 3px ${dark ? 'rgba(16,185,129,0.15)' : 'rgba(5,150,105,0.15)'}` : 'none',
    transition: 'all 0.15s ease',
  });

  const getLabelStyle = (): React.CSSProperties => ({
    fontSize: 11,
    fontWeight: 700,
    color: dark ? '#9ca3af' : '#4b5563',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    marginBottom: 6,
    display: 'block'
  });

  return (
    <div style={{ display: 'flex', gap: 20, height: '100%', width: '100%', padding: 24, boxSizing: 'border-box', background: dark ? '#17181c' : '#f8fafc', overflow: 'hidden' }}>
      
      {/* =================================================================
         LEFT COLUMN — SMART GARDEN TWIN SETUP
         ================================================================= */}
      <div style={{ ...cardStyle, width: 330, flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
            SMART GARDEN TWIN SETUP
          </span>
          <span style={{
            fontSize: 9, fontWeight: 700, padding: '2px 8px', borderRadius: 6,
            background: isSimulating ? 'rgba(16,185,129,0.12)' : (dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)'),
            border: `1px solid ${isSimulating ? '#10b981' : (dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)')}`,
            color: isSimulating ? '#10b981' : (dark ? '#9ca3af' : '#6b7280'),
          }}>
            {isSimulating ? 'SIMULATOR ON' : 'MUTED'}
          </span>
        </div>
        <span style={{ fontSize: 10.5, color: '#9ca3af', marginBottom: 18 }}>
          {topologyName} Simulation
        </span>

        {/* Controls Container */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1, overflowY: 'auto' }}>
          
          {/* Active Scenario */}
          <div>
            <label style={getLabelStyle()}>Operational Scenario</label>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              onFocus={() => setFocusedField('scenario')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('scenario')}
            >
              <option value="Peak Solar Noon & Scheduled Drip">Peak Solar Noon & Scheduled Drip</option>
              <option value="Cloud Cover & Low PV Yield">Cloud Cover & Reduced PV Yield</option>
              <option value="Heatwave & Rapid Desiccation">Heatwave & High Soil Evapotranspiration</option>
              <option value="Heavy Rain Infiltration">Heavy Rain (PV Muted, Saturated Soil)</option>
              <option value="Night Storage Cycling">Night-time Battery Cycling</option>
            </select>
          </div>

          {/* Solar Irradiance Slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ ...getLabelStyle(), marginBottom: 0 }}>Solar Irradiance</label>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: '#f59e0b' }}>{solarIrradiance} W/m²</span>
            </div>
            <input
              type="range"
              min="50"
              max="1200"
              step="50"
              value={solarIrradiance}
              onChange={(e) => setSolarIrradiance(parseInt(e.target.value, 10))}
              style={{ width: '100%', accentColor: '#f59e0b', cursor: 'pointer' }}
            />
          </div>

          {/* Panel Soiling */}
          <div>
            <label style={getLabelStyle()}>Photovoltaic Soiling / Dust</label>
            <select
              value={panelSoiling}
              onChange={(e) => setPanelSoiling(e.target.value)}
              onFocus={() => setFocusedField('soiling')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('soiling')}
            >
              <option value="Clean Panels (0% Loss)">Clean Panels (0% Dust Loss)</option>
              <option value="Dusty Layer (12% Loss)">Dusty Layer (12% Attenuation)</option>
              <option value="Heavy Soiling (35% Loss)">Heavy Dust & Debris (35% Loss)</option>
            </select>
          </div>

          {/* Ambient Temperature */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ ...getLabelStyle(), marginBottom: 0 }}>Ambient Temperature</label>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: '#ef4444' }}>{ambientTemp.toFixed(1)} °C</span>
            </div>
            <input
              type="range"
              min="15.0"
              max="45.0"
              step="0.5"
              value={ambientTemp}
              onChange={(e) => setAmbientTemp(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: '#ef4444', cursor: 'pointer' }}
            />
          </div>

          {/* Irrigation Mode */}
          <div>
            <label style={getLabelStyle()}>Irrigation Solenoid Valve</label>
            <select
              value={irrigationMode}
              onChange={(e) => setIrrigationMode(e.target.value)}
              onFocus={() => setFocusedField('irrigation')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('irrigation')}
            >
              <option value="Auto Threshold (< 35%)">Auto Dynamic Threshold (&lt; 35% Soil)</option>
              <option value="Manual Valve Open (Drip Active)">Manual Override: OPEN (Flowing)</option>
              <option value="Manual Valve Closed (Off)">Manual Override: CLOSED (Muted)</option>
            </select>
          </div>

          {/* Flow Rate Setting */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ ...getLabelStyle(), marginBottom: 0 }}>Emitter Flow Rate</label>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: '#06b6d4' }}>{flowRateSetting.toFixed(1)} L/min</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="6.0"
              step="0.5"
              value={flowRateSetting}
              onChange={(e) => setFlowRateSetting(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: '#06b6d4', cursor: 'pointer' }}
            />
          </div>

          {/* Simulation Speed */}
          <div>
            <label style={getLabelStyle()}>Simulation Speed</label>
            <select
              value={simulationSpeed}
              onChange={(e) => setSimulationSpeed(e.target.value)}
              onFocus={() => setFocusedField('speed')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('speed')}
            >
              <option value="1x (Real-time)">1x (Real-time)</option>
              <option value="2x (Accelerated)">2x (Accelerated)</option>
              <option value="5x (High Speed)">5x (High Speed)</option>
            </select>
          </div>

        </div>

        {/* Bottom Action Buttons */}
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <button
            onClick={() => setIsSimulating(!isSimulating)}
            style={{
              flex: 3, height: 42, borderRadius: 12, border: 'none', cursor: 'pointer',
              background: isSimulating ? '#ef4444' : '#10b981',
              color: isSimulating ? '#ffffff' : '#000000',
              fontWeight: 800, fontSize: 12.5,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              boxShadow: isSimulating ? '0 4px 14px rgba(239,68,68,0.3)' : '0 4px 14px rgba(16,185,129,0.3)',
              transition: 'all 0.15s ease'
            }}
          >
            {isSimulating ? <><Square size={14} fill="#fff" /> Stop Simulation</> : <><Play size={14} fill="#000" /> Run Simulation</>}
          </button>

          <button
            onClick={() => {
              setSolarIrradiance(850);
              setPanelSoiling('Clean Panels (0% Loss)');
              setAmbientTemp(31.0);
              setIrrigationMode('Auto Threshold (< 35%)');
              setFlowRateSetting(2.5);
              setScenario('Peak Solar Noon & Scheduled Drip');
              setSolarPower(325);
              setSoilMoistureZ1(44.0);
              setSoilMoistureZ2(41.5);
              setBatterySoc(88.0);
              setSimulatedLogs(prev => [`[Reset] Smart garden state reverted to baseline.`, ...prev]);
            }}
            title="Reset Simulation"
            style={{
              flex: 1, height: 42, borderRadius: 12,
              border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)'}`,
              background: dark ? '#22232a' : '#f8fafc',
              color: dark ? '#9ca3af' : '#4b5563', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      {/* =================================================================
         MIDDLE / RIGHT COLUMN — SOLAR & SOIL SANDBOX & CHARTS
         ================================================================= */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, height: '100%', flex: 1, minWidth: 0 }}>
        
        {/* View Mode Switcher Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{
            display: 'flex', gap: 6, background: dark ? '#1c1d22' : '#ffffff',
            padding: 4, borderRadius: 12,
            border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`
          }}>
            <button
              onClick={() => setCenterTab('sandbox')}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '6px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: 11.5, fontWeight: 700,
                background: centerTab === 'sandbox' ? '#10b981' : 'transparent',
                color: centerTab === 'sandbox' ? '#000000' : (dark ? '#94a3af' : '#64748b'),
                transition: 'all 0.15s ease'
              }}
            >
              Garden Agrivoltaic Sandbox
            </button>
            <button
              onClick={() => setCenterTab('phases')}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '6px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: 11.5, fontWeight: 700,
                background: centerTab === 'phases' ? '#10b981' : 'transparent',
                color: centerTab === 'phases' ? '#000000' : (dark ? '#94a3af' : '#64748b'),
                transition: 'all 0.15s ease'
              }}
            >
              Energy & Moisture Dynamics
            </button>
          </div>

          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#10b981' }}>
            {topologyName} Live Twin
          </span>
        </div>

        {/* Content Display */}
        {centerTab === 'sandbox' ? (
          <div style={{ ...cardStyle, flex: 1, display: 'flex', flexDirection: 'column', padding: 20, minHeight: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sun size={16} color="#f59e0b" />
                <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                  Agrivoltaic Solar & Micro-Irrigation Model
                </span>
              </div>
              <span style={{
                fontSize: 11, fontWeight: 800,
                color: isValveOpen ? '#06b6d4' : '#10b981'
              }}>
                Valve: {isValveOpen ? '💧 IRRIGATING ACTIVE' : '💤 IDLE / RECHARGING'}
              </span>
            </div>

            {/* Agrivoltaic 2D Sandbox Visual */}
            <div style={{
              flex: 1, borderRadius: 14,
              background: dark ? 'radial-gradient(circle at center, #064e3b 0%, #022c22 100%)' : 'radial-gradient(circle at center, #dcfce7 0%, #bbf7d0 100%)',
              border: `1.5px dashed ${dark ? 'rgba(16,185,129,0.30)' : 'rgba(16,185,129,0.40)'}`,
              position: 'relative', overflow: 'hidden',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              {/* Solar Sun Ray Warmth Glow */}
              <div style={{
                position: 'absolute', inset: 0,
                background: solarPower > 200 ? 'radial-gradient(circle, rgba(245,158,11,0.18) 0%, transparent 70%)' : 'transparent',
                pointerEvents: 'none', transition: 'background 0.5s ease'
              }} />

              {/* Water Dripper Droplet Glow when irrigating */}
              {isValveOpen && (
                <div style={{
                  position: 'absolute', inset: 0,
                  background: 'radial-gradient(circle, rgba(6,182,212,0.15) 0%, transparent 65%)',
                  pointerEvents: 'none'
                }} />
              )}

              {/* Center Smart Garden Station Unit */}
              <div style={{
                width: 210, height: 180, borderRadius: 24,
                background: dark ? '#1c1d22' : '#ffffff',
                border: `2px solid ${isValveOpen ? '#06b6d4' : '#10b981'}`,
                boxShadow: `0 0 35px ${isValveOpen ? 'rgba(6,182,212,0.25)' : 'rgba(16,185,129,0.25)'}`,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
                zIndex: 10
              }}>
                <Zap size={26} color="#10b981" />
                <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#fff' : '#0f172a' }}>Agri-Twin Controller</span>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#f59e0b' }}>☀️ Solar: {solarPower} W</span>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: '#06b6d4' }}>💧 Soil Avg: {((soilMoistureZ1 + soilMoistureZ2) / 2).toFixed(1)}%</span>
                <span style={{ fontSize: 9.5, fontWeight: 700, color: '#8b5cf6' }}>🔋 Battery: {batterySoc}% ({solarVoltage}V)</span>
              </div>

              {/* Garden Status Badges */}
              <div style={{ position: 'absolute', top: 16, left: 16, display: 'flex', gap: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                  ☀️ {solarIrradiance} W/m²
                </span>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                  🌱 Zone 1: {soilMoistureZ1}% | Zone 2: {soilMoistureZ2}%
                </span>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                  ⚡ Yield: {totalEnergyWh.toFixed(0)} Wh
                </span>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                  🌡️ {ambientTemp}°C
                </span>
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginTop: 14 }}>
              {[
                { label: 'Solar Power Yield', val: `${solarPower} W`, color: '#f59e0b' },
                { label: 'Zone 1 Soil Moisture', val: `${soilMoistureZ1}%`, color: soilMoistureZ1 < 30 ? '#ef4444' : '#10b981' },
                { label: 'Zone 2 Soil Moisture', val: `${soilMoistureZ2}%`, color: soilMoistureZ2 < 30 ? '#ef4444' : '#10b981' },
                { label: 'Battery Storage', val: `${batterySoc}%`, color: '#8b5cf6' },
                { label: 'Total Irrigation Water', val: `${accumulatedWaterLiters} L`, color: '#06b6d4' },
              ].map(item => (
                <div key={item.label} style={{ padding: '8px 12px', borderRadius: 10, background: dark ? '#22232a' : '#f1f5f9', display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 9.5, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>{item.label}</span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: item.color }}>{item.val}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ ...cardStyle, flex: 1, display: 'flex', flexDirection: 'column', padding: 20, minHeight: 0 }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c', marginBottom: 12 }}>
              Dynamic Energy & Soil Hydration Curves
            </span>
            
            <div style={{ height: 210, width: '100%', marginBottom: 16 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'} />
                  <XAxis dataKey="time" stroke={dark ? '#64748b' : '#94a3b8'} fontSize={10} />
                  <YAxis stroke={dark ? '#64748b' : '#94a3b8'} fontSize={10} domain={['auto', 'auto']} />
                  <Tooltip contentStyle={{ background: '#111215', borderRadius: 8, border: '1px solid #10b981', fontSize: 10 }} />
                  <Area type="monotone" dataKey="power" name="Solar Power (W)" stroke="#f59e0b" fill="rgba(245,158,11,0.15)" strokeWidth={2} />
                  <Area type="monotone" dataKey="moistureZ1" name="Soil Zone 1 (%)" stroke="#10b981" fill="rgba(16,185,129,0.15)" strokeWidth={2} />
                  <Area type="monotone" dataKey="soc" name="Battery SoC (%)" stroke="#8b5cf6" fill="rgba(139,92,246,0.12)" strokeWidth={1.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Event Logs */}
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>
              Agrivoltaic Telemetry Stream
            </span>
            <div style={{ flex: 1, overflowY: 'auto', background: dark ? '#111215' : '#f8fafc', padding: 10, borderRadius: 10, fontFamily: 'monospace', fontSize: 10.5, color: dark ? '#94a3b8' : '#334155' }}>
              {simulatedLogs.length > 0 ? (
                simulatedLogs.map((log, idx) => <div key={idx} style={{ marginBottom: 4 }}>{log}</div>)
              ) : (
                <div style={{ color: '#64748b' }}>Simulation running... Agrivoltaic events will appear here.</div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
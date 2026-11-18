import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Play, Square, RotateCcw, Wind, Radio
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';
import { useTheme } from '../../components/ThemeProvider';
import { BACKEND_URL } from '@/utils/apiUrl';

interface IndoorAirQualitySimulationProps {
  globalTopologyId: number | string | null;
}

export default function IndoorAirQualitySimulation({ globalTopologyId }: IndoorAirQualitySimulationProps) {
  const { theme } = useTheme();
  const dark = theme === 'dark';

  // --- Simulation Setup Controls ---
  const [scenario, setScenario] = useState<string>('Normal Indoor Ventilation');
  const [occupants, setOccupants] = useState<number>(4);
  const [hvacRate, setHvacRate] = useState<number>(3.0); // Air changes/hr
  const [filterMode, setFilterMode] = useState<string>('HEPA Filtration Active');
  const [windowState, setWindowState] = useState<string>('Closed');
  const [simulationSpeed, setSimulationSpeed] = useState<string>('1x (Real-time)');
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // --- Dynamic Simulation Output States ---
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [simulatedAqi, setSimulatedAqi] = useState<number>(32);
  const [simulatedCo2, setSimulatedCo2] = useState<number>(450);
  const [simulatedPm25, setSimulatedPm25] = useState<number>(11.5);
  const [simulatedPm10, setSimulatedPm10] = useState<number>(24.0);
  const [simulatedTvoc, setSimulatedTvoc] = useState<number>(0.12);
  const [simulatedLogs, setSimulatedLogs] = useState<string[]>([]);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [centerTab, setCenterTab] = useState<'sandbox' | 'phases'>('sandbox');
  const [topologyName, setTopologyName] = useState<string>('Indoor Air Quality Station');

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
      // 1. CO2 Calculation: Occupants generate CO2 (~30 ppm/person), HVAC/Windows flush it out
      const co2GenRate = occupants * 4.5;
      const windowFlushFactor = windowState === 'Wide Open' ? 3.0 : windowState === 'Partially Open' ? 1.5 : 0.8;
      const hvacFlushRate = (hvacRate * 3.2) * windowFlushFactor;
      const targetCo2 = Math.max(390, Math.min(2200, 420 + (co2GenRate * 25) - (hvacFlushRate * 12)));

      setSimulatedCo2(prev => +(prev + (targetCo2 - prev) * 0.08 + (Math.random() - 0.5) * 4).toFixed(0));

      // 2. PM2.5 & PM10 Calculation based on Scenario and Filter Mode
      let basePm25 = 10;
      let basePm10 = 22;
      let baseTvoc = 0.10;

      if (scenario.includes('Kitchen')) {
        basePm25 = 58;
        basePm10 = 92;
        baseTvoc = 0.85;
      } else if (scenario.includes('Smoke')) {
        basePm25 = 145;
        basePm10 = 195;
        baseTvoc = 1.40;
      } else if (scenario.includes('Filter Degradation')) {
        basePm25 = 42;
        basePm10 = 68;
        baseTvoc = 0.45;
      }

      const filterEfficiency = filterMode.includes('HEPA') ? 0.25 : filterMode.includes('High') ? 0.45 : filterMode.includes('Low') ? 0.70 : 1.0;
      const finalPm25Target = basePm25 * filterEfficiency;
      const finalPm10Target = basePm10 * filterEfficiency;

      setSimulatedPm25(prev => Math.max(3, +(prev + (finalPm25Target - prev) * 0.1 + (Math.random() - 0.5) * 0.5).toFixed(1)));
      setSimulatedPm10(prev => Math.max(6, +(prev + (finalPm10Target - prev) * 0.1 + (Math.random() - 0.5) * 1.0).toFixed(1)));
      setSimulatedTvoc(prev => Math.max(0.05, +(prev + (baseTvoc - prev) * 0.05 + (Math.random() - 0.5) * 0.02).toFixed(2)));

      // 3. AQI index computation
      setSimulatedAqi(prev => {
        const estAqi = Math.round((simulatedPm25 * 2.2) + (simulatedCo2 > 1000 ? (simulatedCo2 - 1000) * 0.04 : 0));
        return Math.max(15, Math.min(300, Math.round(prev + (estAqi - prev) * 0.15)));
      });

      // 4. Record history frame
      const now = new Date().toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' });
      setHistoryData(prev => [
        ...prev,
        {
          time: now,
          co2: simulatedCo2,
          pm25: simulatedPm25,
          aqi: simulatedAqi
        }
      ].slice(-15));

      // 5. Periodic Log insertion
      if (Math.random() > 0.7) {
        let msg = `[${now}] Occupancy: ${occupants}p | Ventilation: ${hvacRate.toFixed(1)} ACH | CO2: ${simulatedCo2}ppm | PM2.5: ${simulatedPm25}µg/m³`;
        setSimulatedLogs(prev => [msg, ...prev].slice(0, 50));
      }

    }, intervalTime);

    return () => clearInterval(interval);
  }, [isSimulating, scenario, occupants, hvacRate, filterMode, windowState, simulationSpeed, simulatedPm25, simulatedCo2, simulatedAqi]);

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
    border: `1px solid ${focusedField === fieldName ? (dark ? '#00ffff' : '#0891b2') : (dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)')}`,
    background: dark ? '#22232a' : '#f8fafc',
    fontSize: 13,
    color: dark ? '#f0f0f2' : '#17181c',
    outline: 'none',
    fontWeight: 600,
    boxShadow: focusedField === fieldName ? `0 0 0 3px ${dark ? 'rgba(0,255,255,0.12)' : 'rgba(8,145,178,0.12)'}` : 'none',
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
         LEFT COLUMN — INDOOR AIR QUALITY TWIN SETUP
         ================================================================= */}
      <div style={{ ...cardStyle, width: 330, flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
            INDOOR AIR TWIN SETUP
          </span>
          <span style={{
            fontSize: 9, fontWeight: 700, padding: '2px 8px', borderRadius: 6,
            background: isSimulating ? 'rgba(6,182,212,0.12)' : (dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)'),
            border: `1px solid ${isSimulating ? '#06b6d4' : (dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)')}`,
            color: isSimulating ? '#06b6d4' : (dark ? '#9ca3af' : '#6b7280'),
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
            <label style={getLabelStyle()}>Active Scenario</label>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              onFocus={() => setFocusedField('scenario')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('scenario')}
            >
              <option value="Normal Indoor Ventilation">Normal Indoor Ventilation</option>
              <option value="High Occupancy Meeting">High Occupancy Meeting (Surge CO2)</option>
              <option value="Kitchen / Cooking Aerosols">Cooking & Cleaning (High PM2.5/VOC)</option>
              <option value="Filter Degradation">HVAC Filter Degradation</option>
              <option value="Wildfire / Smoke Infiltration">External Smoke Infiltration</option>
            </select>
          </div>

          {/* Occupants Count */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ ...getLabelStyle(), marginBottom: 0 }}>Room Occupancy</label>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: '#38bdf8' }}>{occupants} Persons</span>
            </div>
            <input
              type="range"
              min="0"
              max="35"
              step="1"
              value={occupants}
              onChange={(e) => setOccupants(parseInt(e.target.value, 10))}
              style={{ width: '100%', accentColor: '#38bdf8', cursor: 'pointer' }}
            />
          </div>

          {/* HVAC Airflow (ACH) */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ ...getLabelStyle(), marginBottom: 0 }}>HVAC Ventilation Rate</label>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: '#22c55e' }}>{hvacRate.toFixed(1)} ACH</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="8.0"
              step="0.5"
              value={hvacRate}
              onChange={(e) => setHvacRate(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: '#22c55e', cursor: 'pointer' }}
            />
          </div>

          {/* Air Purifier Filtration Mode */}
          <div>
            <label style={getLabelStyle()}>Purifier / Filter Mode</label>
            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value)}
              onFocus={() => setFocusedField('filter')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('filter')}
            >
              <option value="HEPA Filtration Active">HEPA Filtration Active (99.9%)</option>
              <option value="Medium Filtration">Medium Carbon Filter</option>
              <option value="Low Fan Mode">Low Flow Filter</option>
              <option value="Filter Off">Bypass / Filtration Off</option>
            </select>
          </div>

          {/* Window Ventilation */}
          <div>
            <label style={getLabelStyle()}>Windows / Apertures</label>
            <select
              value={windowState}
              onChange={(e) => setWindowState(e.target.value)}
              onFocus={() => setFocusedField('window')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('window')}
            >
              <option value="Closed">Closed (Hermetic)</option>
              <option value="Partially Open">Partially Ajar (Natural Drift)</option>
              <option value="Wide Open">Wide Open (Cross Breeze)</option>
            </select>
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
              background: isSimulating ? '#ef4444' : '#00ffff',
              color: isSimulating ? '#ffffff' : '#000000',
              fontWeight: 800, fontSize: 12.5,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              boxShadow: isSimulating ? '0 4px 14px rgba(239,68,68,0.3)' : '0 4px 14px rgba(0,255,255,0.3)',
              transition: 'all 0.15s ease'
            }}
          >
            {isSimulating ? <><Square size={14} fill="#fff" /> Stop Simulation</> : <><Play size={14} fill="#000" /> Run Simulation</>}
          </button>

          <button
            onClick={() => {
              setOccupants(4);
              setHvacRate(3.0);
              setFilterMode('HEPA Filtration Active');
              setWindowState('Closed');
              setScenario('Normal Indoor Ventilation');
              setSimulatedCo2(450);
              setSimulatedPm25(11.5);
              setSimulatedPm10(24.0);
              setSimulatedAqi(32);
              setSimulatedLogs(prev => [`[Reset] Simulation state reverted to baseline.`, ...prev]);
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
         MIDDLE / RIGHT COLUMN — AEROSOL SANDBOX & TELEMETRY CHARTS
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
                background: centerTab === 'sandbox' ? '#00ffff' : 'transparent',
                color: centerTab === 'sandbox' ? '#000000' : (dark ? '#94a3af' : '#64748b'),
                transition: 'all 0.15s ease'
              }}
            >
              Room Dispersion Sandbox
            </button>
            <button
              onClick={() => setCenterTab('phases')}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '6px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: 11.5, fontWeight: 700,
                background: centerTab === 'phases' ? '#00ffff' : 'transparent',
                color: centerTab === 'phases' ? '#000000' : (dark ? '#94a3af' : '#64748b'),
                transition: 'all 0.15s ease'
              }}
            >
              Telemetry & Dispersion Dynamics
            </button>
          </div>

          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#38bdf8' }}>
            {topologyName} Live Twin
          </span>
        </div>

        {/* Content Display */}
        {centerTab === 'sandbox' ? (
          <div style={{ ...cardStyle, flex: 1, display: 'flex', flexDirection: 'column', padding: 20, minHeight: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Wind size={16} color="#38bdf8" />
                <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                  Indoor Room Microclimate Simulation
                </span>
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, color: simulatedAqi <= 50 ? '#10b981' : simulatedAqi <= 100 ? '#f59e0b' : '#ef4444' }}>
                AQI: {simulatedAqi} ({simulatedAqi <= 50 ? 'Good' : simulatedAqi <= 100 ? 'Moderate' : 'Unhealthy'})
              </span>
            </div>

            {/* Room 2D Model Representation */}
            <div style={{
              flex: 1, borderRadius: 14,
              background: dark ? 'radial-gradient(circle at center, #1e293b 0%, #0f172a 100%)' : 'radial-gradient(circle at center, #f1f5f9 0%, #e2e8f0 100%)',
              border: `1.5px dashed ${dark ? 'rgba(56,189,248,0.25)' : 'rgba(56,189,248,0.35)'}`,
              position: 'relative', overflow: 'hidden',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              {/* Animated particle mist based on PM2.5 */}
              <div style={{
                position: 'absolute', inset: 0,
                background: simulatedPm25 > 35 ? 'radial-gradient(circle, rgba(239,68,68,0.18) 0%, transparent 70%)' : 'radial-gradient(circle, rgba(16,185,129,0.08) 0%, transparent 70%)',
                transition: 'background 0.5s ease',
                pointerEvents: 'none'
              }} />

              {/* Center Air Station Pod Visual */}
              <div style={{
                width: 170, height: 170, borderRadius: 24,
                background: dark ? '#1c1d22' : '#ffffff',
                border: `2px solid ${simulatedAqi <= 50 ? '#10b981' : '#f59e0b'}`,
                boxShadow: `0 0 30px ${simulatedAqi <= 50 ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}`,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
                zIndex: 10
              }}>
                <Radio size={28} color="#38bdf8" />
                <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#fff' : '#0f172a' }}>IAQ Sensing Pod</span>
                <span style={{ fontSize: 10, fontWeight: 700, color: '#38bdf8' }}>CO2: {simulatedCo2} ppm</span>
                <span style={{ fontSize: 10, fontWeight: 700, color: '#a855f7' }}>PM2.5: {simulatedPm25} µg/m³</span>
              </div>

              {/* Environmental Indicators */}
              <div style={{ position: 'absolute', top: 16, left: 16, display: 'flex', gap: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.5)', color: '#fff' }}>
                  👥 {occupants} Occupants
                </span>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.5)', color: '#fff' }}>
                  💨 {hvacRate} ACH HVAC
                </span>
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginTop: 14 }}>
              {[
                { label: 'CO2 Carbon Dioxide', val: `${simulatedCo2} ppm`, color: simulatedCo2 > 1000 ? '#ef4444' : '#22c55e' },
                { label: 'PM2.5 Particulate', val: `${simulatedPm25} µg/m³`, color: simulatedPm25 > 35 ? '#ef4444' : '#38bdf8' },
                { label: 'PM10 Inhalables', val: `${simulatedPm10} µg/m³`, color: '#818cf8' },
                { label: 'Total VOCs', val: `${simulatedTvoc} ppm`, color: '#c084fc' },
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
              Dynamic Concentration Curves
            </span>
            
            <div style={{ height: 210, width: '100%', marginBottom: 16 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'} />
                  <XAxis dataKey="time" stroke={dark ? '#64748b' : '#94a3b8'} fontSize={10} />
                  <YAxis stroke={dark ? '#64748b' : '#94a3b8'} fontSize={10} domain={['auto', 'auto']} />
                  <Tooltip contentStyle={{ background: '#111215', borderRadius: 8, border: '1px solid #38bdf8', fontSize: 10 }} />
                  <Area type="monotone" dataKey="co2" name="CO2 (ppm)" stroke="#22c55e" fill="rgba(34,197,94,0.15)" strokeWidth={2} />
                  <Area type="monotone" dataKey="pm25" name="PM2.5 (µg/m³)" stroke="#38bdf8" fill="rgba(56,189,248,0.15)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Event Logs */}
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>
              Simulation Event Stream
            </span>
            <div style={{ flex: 1, overflowY: 'auto', background: dark ? '#111215' : '#f8fafc', padding: 10, borderRadius: 10, fontFamily: 'monospace', fontSize: 10.5, color: dark ? '#94a3b8' : '#334155' }}>
              {simulatedLogs.length > 0 ? (
                simulatedLogs.map((log, idx) => <div key={idx} style={{ marginBottom: 4 }}>{log}</div>)
              ) : (
                <div style={{ color: '#64748b' }}>Simulation running... Telemetry events will appear here.</div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

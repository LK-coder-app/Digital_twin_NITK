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

interface OutdoorAirQualitySimulationProps {
  globalTopologyId: number | string | null;
}

export default function OutdoorAirQualitySimulation({ globalTopologyId }: OutdoorAirQualitySimulationProps) {
  const { theme } = useTheme();
  const dark = theme === 'dark';

  // --- Simulation Setup Controls ---
  const [scenario, setScenario] = useState<string>('Urban Rush Hour Traffic');
  const [trafficDensity, setTrafficDensity] = useState<number>(2400); // vehicles/hour
  const [windSpeed, setWindSpeed] = useState<number>(4.2); // m/s
  const [windDirection, setWindDirection] = useState<string>('North-West');
  const [precipitation, setPrecipitation] = useState<string>('Clear (0 mm/h)');
  const [simulationSpeed, setSimulationSpeed] = useState<string>('1x (Real-time)');
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // --- Dynamic Simulation Output States ---
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [simulatedAqi, setSimulatedAqi] = useState<number>(78);
  const [simulatedPm25, setSimulatedPm25] = useState<number>(28.4);
  const [simulatedPm10, setSimulatedPm10] = useState<number>(54.2);
  const [simulatedCo, setSimulatedCo] = useState<number>(1.85); // ppm
  const [simulatedGas, setSimulatedGas] = useState<number>(42); // ppm / MQ reading
  const [simulatedTemp, setSimulatedTemp] = useState<number>(29.5);
  const [simulatedHumidity, setSimulatedHumidity] = useState<number>(55.0);
  const [simulatedLogs, setSimulatedLogs] = useState<string[]>([]);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [centerTab, setCenterTab] = useState<'sandbox' | 'phases'>('sandbox');
  const [topologyName, setTopologyName] = useState<string>('Outdoor Air Quality Station');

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
      // 1. Dispersion & scrubbing factors
      // Higher wind speed clears out local accumulation
      const dispersionFactor = Math.max(0.35, 1.0 - (windSpeed * 0.04));
      // Rain precipitation scrubs particulates out of the air
      const rainScrubFactor = precipitation.includes('Heavy') ? 0.35 : precipitation.includes('Light') ? 0.70 : 1.0;

      // 2. Base emission by scenario and traffic density
      let basePm25 = 15;
      let basePm10 = 30;
      let baseCo = 0.8;
      let baseGas = 25;

      const trafficScale = trafficDensity / 1000; // 0 to 5

      if (scenario.includes('Rush Hour')) {
        basePm25 = 20 + trafficScale * 14;
        basePm10 = 35 + trafficScale * 22;
        baseCo = 0.9 + trafficScale * 0.9;
        baseGas = 30 + trafficScale * 12;
      } else if (scenario.includes('Dust')) {
        basePm25 = 45 + (windSpeed * 2.5);
        basePm10 = 110 + (windSpeed * 6.5);
        baseCo = 0.6;
        baseGas = 20;
      } else if (scenario.includes('Industrial Flare')) {
        basePm25 = 75;
        basePm10 = 120;
        baseCo = 4.2;
        baseGas = 95;
      } else if (scenario.includes('Wildfire')) {
        basePm25 = 160;
        basePm10 = 220;
        baseCo = 6.5;
        baseGas = 130;
      } else {
        // Clean Coastal
        basePm25 = 8;
        basePm10 = 16;
        baseCo = 0.4;
        baseGas = 15;
      }

      // Compute targets after dispersion & rain scrubbing
      const targetPm25 = Math.max(3, basePm25 * dispersionFactor * rainScrubFactor);
      const targetPm10 = Math.max(6, basePm10 * dispersionFactor * rainScrubFactor);
      const targetCo = Math.max(0.1, baseCo * dispersionFactor);
      const targetGas = Math.max(5, baseGas * dispersionFactor);

      // Smooth step updates with micro-jitter
      setSimulatedPm25(prev => +(prev + (targetPm25 - prev) * 0.12 + (Math.random() - 0.5) * 0.8).toFixed(1));
      setSimulatedPm10(prev => +(prev + (targetPm10 - prev) * 0.12 + (Math.random() - 0.5) * 1.5).toFixed(1));
      setSimulatedCo(prev => +(prev + (targetCo - prev) * 0.10 + (Math.random() - 0.5) * 0.05).toFixed(2));
      setSimulatedGas(prev => +(prev + (targetGas - prev) * 0.10 + (Math.random() - 0.5) * 1.2).toFixed(0));

      // Calculate realistic AQI based on EPA breakpoint scale approximation
      setSimulatedAqi(prev => {
        let aqiFromPm25 = simulatedPm25 * 3.2;
        let aqiFromCo = simulatedCo * 22;
        let finalEst = Math.max(aqiFromPm25, aqiFromCo);
        return Math.max(10, Math.min(450, Math.round(prev + (finalEst - prev) * 0.15)));
      });

      // Ambient temperature and humidity dynamics
      setSimulatedTemp(prev => {
        const targetT = precipitation.includes('Heavy') ? 24.2 : 29.5;
        return +(prev + (targetT - prev) * 0.05 + (Math.random() - 0.5) * 0.1).toFixed(1);
      });
      setSimulatedHumidity(prev => {
        const targetH = precipitation.includes('Heavy') ? 88.0 : precipitation.includes('Light') ? 74.0 : 54.0;
        return +(prev + (targetH - prev) * 0.05 + (Math.random() - 0.5) * 0.2).toFixed(1);
      });

      // Record history frame for time-series charts
      const now = new Date().toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' });
      setHistoryData(prev => [
        ...prev,
        {
          time: now,
          aqi: simulatedAqi,
          pm25: simulatedPm25,
          pm10: simulatedPm10,
          co: simulatedCo,
        }
      ].slice(-16));

      // Periodic Log insertion
      if (Math.random() > 0.65) {
        let msg = `[${now}] Wind: ${windSpeed.toFixed(1)}m/s ${windDirection} | Traffic: ${trafficDensity}veh/h | AQI: ${simulatedAqi} | PM2.5: ${simulatedPm25}µg/m³ | CO: ${simulatedCo}ppm`;
        setSimulatedLogs(prev => [msg, ...prev].slice(0, 50));
      }

    }, intervalTime);

    return () => clearInterval(interval);
  }, [isSimulating, scenario, trafficDensity, windSpeed, windDirection, precipitation, simulationSpeed, simulatedPm25, simulatedPm10, simulatedCo, simulatedAqi]);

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
         LEFT COLUMN — OUTDOOR AIR QUALITY TWIN SETUP
         ================================================================= */}
      <div style={{ ...cardStyle, width: 330, flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
            OUTDOOR AIR TWIN SETUP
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
            <label style={getLabelStyle()}>Atmospheric Scenario</label>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              onFocus={() => setFocusedField('scenario')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('scenario')}
            >
              <option value="Urban Rush Hour Traffic">Urban Rush Hour Traffic (High PM/CO)</option>
              <option value="Clean Coastal Breeze">Clean Coastal / Open Park</option>
              <option value="Dry Wind & Dust Resuspension">Dry Wind & Dust Resuspension</option>
              <option value="Industrial Flare & Emissions">Industrial Flare / Combustion Burst</option>
              <option value="Wildfire Smoke Infiltration">Wildfire Smoke Infiltration</option>
            </select>
          </div>

          {/* Traffic Density Slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ ...getLabelStyle(), marginBottom: 0 }}>Traffic Volume</label>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: '#38bdf8' }}>{trafficDensity.toLocaleString()} veh/h</span>
            </div>
            <input
              type="range"
              min="100"
              max="5000"
              step="100"
              value={trafficDensity}
              onChange={(e) => setTrafficDensity(parseInt(e.target.value, 10))}
              style={{ width: '100%', accentColor: '#38bdf8', cursor: 'pointer' }}
            />
          </div>

          {/* Wind Speed Slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ ...getLabelStyle(), marginBottom: 0 }}>Wind Velocity</label>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: '#22c55e' }}>{windSpeed.toFixed(1)} m/s</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="15.0"
              step="0.5"
              value={windSpeed}
              onChange={(e) => setWindSpeed(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: '#22c55e', cursor: 'pointer' }}
            />
          </div>

          {/* Wind Direction Selector */}
          <div>
            <label style={getLabelStyle()}>Wind Direction</label>
            <select
              value={windDirection}
              onChange={(e) => setWindDirection(e.target.value)}
              onFocus={() => setFocusedField('direction')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('direction')}
            >
              <option value="North">North (0°)</option>
              <option value="North-East">North-East (45°)</option>
              <option value="East">East (90°)</option>
              <option value="South-East">South-East (135°)</option>
              <option value="South">South (180°)</option>
              <option value="South-West">South-West (225°)</option>
              <option value="North-West">North-West (315°)</option>
            </select>
          </div>

          {/* Precipitation / Rain Scrubbing */}
          <div>
            <label style={getLabelStyle()}>Weather & Precipitation</label>
            <select
              value={precipitation}
              onChange={(e) => setPrecipitation(e.target.value)}
              onFocus={() => setFocusedField('precip')}
              onBlur={() => setFocusedField(null)}
              style={getSelectInputStyle('precip')}
            >
              <option value="Clear (0 mm/h)">Clear Skies (0 mm/h)</option>
              <option value="Light Rain (3 mm/h)">Light Drizzle / Rain Scrubbing (3 mm/h)</option>
              <option value="Heavy Rain (18 mm/h)">Heavy Downpour Scrubbing (18 mm/h)</option>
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
              setTrafficDensity(2400);
              setWindSpeed(4.2);
              setWindDirection('North-West');
              setPrecipitation('Clear (0 mm/h)');
              setScenario('Urban Rush Hour Traffic');
              setSimulatedAqi(78);
              setSimulatedPm25(28.4);
              setSimulatedPm10(54.2);
              setSimulatedCo(1.85);
              setSimulatedGas(42);
              setSimulatedLogs(prev => [`[Reset] Outdoor simulation reverted to baseline.`, ...prev]);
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
         MIDDLE / RIGHT COLUMN — ATMOSPHERIC SANDBOX & TELEMETRY CHARTS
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
              Atmospheric Dispersion Sandbox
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
                  Outdoor Atmospheric Dispersion Model
                </span>
              </div>
              <span style={{
                fontSize: 11, fontWeight: 800,
                color: simulatedAqi <= 50 ? '#10b981' : simulatedAqi <= 100 ? '#f59e0b' : '#ef4444'
              }}>
                AQI: {simulatedAqi} ({simulatedAqi <= 50 ? 'Good' : simulatedAqi <= 100 ? 'Moderate' : 'Unhealthy'})
              </span>
            </div>

            {/* Outdoor 2D Dispersion Sandbox Representation */}
            <div style={{
              flex: 1, borderRadius: 14,
              background: dark ? 'radial-gradient(circle at center, #0f172a 0%, #090d16 100%)' : 'radial-gradient(circle at center, #e0f2fe 0%, #bae6fd 100%)',
              border: `1.5px dashed ${dark ? 'rgba(56,189,248,0.25)' : 'rgba(56,189,248,0.35)'}`,
              position: 'relative', overflow: 'hidden',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              {/* Dynamic Plume Dispersion Shade based on PM2.5 & AQI */}
              <div style={{
                position: 'absolute', inset: 0,
                background: simulatedAqi > 100 ? 'radial-gradient(circle, rgba(239,68,68,0.22) 0%, transparent 75%)' :
                            simulatedAqi > 50 ? 'radial-gradient(circle, rgba(245,158,11,0.18) 0%, transparent 75%)' :
                            'radial-gradient(circle, rgba(16,185,129,0.10) 0%, transparent 75%)',
                transition: 'background 0.5s ease',
                pointerEvents: 'none'
              }} />

              {/* Rain Scrubbing visual overlay */}
              {precipitation.includes('Rain') && (
                <div style={{
                  position: 'absolute', inset: 0,
                  background: 'repeating-linear-gradient(170deg, transparent, transparent 18px, rgba(56,189,248,0.12) 19px, rgba(56,189,248,0.12) 20px)',
                  pointerEvents: 'none'
                }} />
              )}

              {/* Center Outdoor Meteorological Tower Visual */}
              <div style={{
                width: 190, height: 180, borderRadius: 24,
                background: dark ? '#1c1d22' : '#ffffff',
                border: `2px solid ${simulatedAqi <= 50 ? '#10b981' : simulatedAqi <= 100 ? '#f59e0b' : '#ef4444'}`,
                boxShadow: `0 0 35px ${simulatedAqi <= 50 ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.25)'}`,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
                zIndex: 10
              }}>
                <Radio size={28} color="#00ffff" />
                <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#fff' : '#0f172a' }}>Outdoor Mast Twin</span>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: '#38bdf8' }}>PM2.5: {simulatedPm25} µg/m³</span>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: '#f59e0b' }}>CO: {simulatedCo} ppm</span>
                <span style={{ fontSize: 9.5, fontWeight: 700, color: '#a855f7' }}>Wind: {windSpeed}m/s {windDirection}</span>
              </div>

              {/* Surrounding Ambient Indicators */}
              <div style={{ position: 'absolute', top: 16, left: 16, display: 'flex', gap: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                  🚗 {trafficDensity} veh/h
                </span>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                  🌧️ {precipitation.split(' ')[0]}
                </span>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                  🌡️ {simulatedTemp}°C | {simulatedHumidity}%
                </span>
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginTop: 14 }}>
              {[
                { label: 'Overall AQI', val: `${simulatedAqi}`, color: simulatedAqi > 100 ? '#ef4444' : '#10b981' },
                { label: 'PM2.5 Fine Dust', val: `${simulatedPm25} µg/m³`, color: simulatedPm25 > 35 ? '#ef4444' : '#38bdf8' },
                { label: 'PM10 Coarse Dust', val: `${simulatedPm10} µg/m³`, color: '#818cf8' },
                { label: 'Carbon Monoxide', val: `${simulatedCo} ppm`, color: simulatedCo > 2.0 ? '#ef4444' : '#f59e0b' },
                { label: 'Combustible Gas', val: `${simulatedGas} ppm`, color: '#c084fc' },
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
              Dynamic Atmospheric Plume Curves
            </span>
            
            <div style={{ height: 210, width: '100%', marginBottom: 16 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'} />
                  <XAxis dataKey="time" stroke={dark ? '#64748b' : '#94a3b8'} fontSize={10} />
                  <YAxis stroke={dark ? '#64748b' : '#94a3b8'} fontSize={10} domain={['auto', 'auto']} />
                  <Tooltip contentStyle={{ background: '#111215', borderRadius: 8, border: '1px solid #38bdf8', fontSize: 10 }} />
                  <Area type="monotone" dataKey="aqi" name="AQI" stroke="#f59e0b" fill="rgba(245,158,11,0.15)" strokeWidth={2} />
                  <Area type="monotone" dataKey="pm25" name="PM2.5 (µg/m³)" stroke="#38bdf8" fill="rgba(56,189,248,0.15)" strokeWidth={2} />
                  <Area type="monotone" dataKey="pm10" name="PM10 (µg/m³)" stroke="#a855f7" fill="rgba(168,85,247,0.12)" strokeWidth={1.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Event Logs */}
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>
              Atmospheric Event Stream
            </span>
            <div style={{ flex: 1, overflowY: 'auto', background: dark ? '#111215' : '#f8fafc', padding: 10, borderRadius: 10, fontFamily: 'monospace', fontSize: 10.5, color: dark ? '#94a3b8' : '#334155' }}>
              {simulatedLogs.length > 0 ? (
                simulatedLogs.map((log, idx) => <div key={idx} style={{ marginBottom: 4 }}>{log}</div>)
              ) : (
                <div style={{ color: '#64748b' }}>Simulation running... Atmospheric telemetry events will appear here.</div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
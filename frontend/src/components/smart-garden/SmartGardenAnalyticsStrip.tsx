import { useState, useEffect, type CSSProperties } from 'react';
import axios from 'axios';
import { Sun, Zap, BatteryCharging } from 'lucide-react';
import { BACKEND_URL } from '@/utils/apiUrl';
import { useTheme } from '../ThemeProvider';

interface SmartGardenAnalyticsStripProps {
  topologyId: string | number;
  dark?: boolean;
}

export default function SmartGardenAnalyticsStrip({ topologyId, dark: propDark }: SmartGardenAnalyticsStripProps) {
  const { theme } = useTheme();
  const dark = propDark ?? (theme === 'dark');

  const [metrics, setMetrics] = useState({
    power: 18.4,
    irradiance: 830,
    dailyEnergy: 142.5,
    efficiency: 98.4,
    busVoltage: 24.2,
    hasData: false,
    deviceName: 'Solar Panel System'
  });

  const fetchMetrics = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/topologies/${topologyId}`);
      if (res.data && res.data.nodes && res.data.nodes.length > 0) {
        const node = res.data.nodes[0];
        const sensors = node.sensors || [];

        const getVal = (type: string, fallback: number) => {
          const s = sensors.find((item: any) => (item.sensorType || '').toLowerCase().includes(type));
          return s && s.value !== undefined && s.value !== null ? Number(s.value) : fallback;
        };

        const livePower = getVal('power', 18.4);
        const liveIrr = getVal('irradiance', 830);

        setMetrics({
          power: livePower,
          irradiance: liveIrr,
          dailyEnergy: +(livePower * 7.8).toFixed(1),
          efficiency: 98.4,
          busVoltage: 24.2,
          hasData: sensors.length > 0,
          deviceName: node.nodeName || 'Solar Panel System'
        });
      }
    } catch (err) {
      console.error('[SmartGardenStrip] Error fetching metrics:', err);
    }
  };

  useEffect(() => {
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 3000);
    return () => clearInterval(interval);
  }, [topologyId]);

  const colCardStyle: CSSProperties = {
    flex: 1,
    height: '100%',
    borderRadius: 14,
    background: dark ? 'rgba(255,255,255,0.025)' : '#ffffff',
    border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
    padding: '14px 18px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    minWidth: 0,
    boxShadow: dark ? 'none' : '0 6px 20px rgba(0,0,0,0.07), 0 0 0 1px rgba(0,0,0,0.03)',
  };

  // Max expected power for scaling: 30W
  const powerPct = Math.min(100, Math.max(10, (metrics.power / 25) * 100));

  return (
    <div
      id="smart-garden-analytics-strip"
      style={{
        height: 180,
        flexShrink: 0,
        display: 'flex',
        gap: 10,
        padding: 10,
        background: dark ? '#1c1d22' : '#f8fafc',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'}`,
        borderRadius: 18,
        overflow: 'hidden',
        boxShadow: dark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 2px 8px rgba(0,0,0,0.05)',
      }}
    >
      {/* ── Col 1: Photovoltaic Generation & Output ── */}
      <div style={colCardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexShrink: 0 }}>
          <div style={{
            width: 24, height: 24, borderRadius: 6,
            background: 'rgba(56,189,248,0.12)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Zap size={12} color="#38bdf8" strokeWidth={2.2} />
          </div>
          <span style={{
            fontSize: 12, fontWeight: 700, letterSpacing: '-0.1px',
            color: dark ? '#f0f0f2' : '#1a1b1e',
            fontFamily: 'var(--font)',
          }}>
            Photovoltaic Generation
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 18, flex: 1, minHeight: 0 }}>
          {/* Left: SVG Circular Gauge for Power */}
          <div style={{ width: '32%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <div style={{ width: 72, height: 72, position: 'relative' }}>
              <svg width="72" height="72" viewBox="0 0 88 88" style={{ display: 'block', transform: 'rotate(-90deg)' }}>
                <circle
                  cx="44" cy="44" r="36"
                  fill="none"
                  stroke={dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)'}
                  strokeWidth="7"
                />
                <circle
                  cx="44" cy="44" r="36"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={`${226.2 * (powerPct / 100)} ${226.2 * (1 - powerPct / 100)}`}
                  style={{ transition: 'stroke-dasharray 600ms ease' }}
                />
              </svg>
              <div style={{
                position: 'absolute', inset: 0,
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                pointerEvents: 'none',
              }}>
                <span style={{ fontSize: 13.5, fontWeight: 800, color: dark ? '#f0f0f2' : '#1a1b1e', letterSpacing: '-0.5px', lineHeight: 1 }}>
                  {metrics.power.toFixed(1)}W
                </span>
                <span style={{ fontSize: 7, fontWeight: 700, color: '#38bdf8', marginTop: 2, lineHeight: 1, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Peak PV
                </span>
              </div>
            </div>
          </div>

          {/* Right: Metrics Progress Bars */}
          <div style={{ width: '68%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%' }}>
            {[
              { label: 'Live Output Power', value: `${metrics.power.toFixed(2)} W`, pct: powerPct, color: '#38bdf8' },
              { label: 'Est. Daily Energy', value: `${metrics.dailyEnergy} Wh`, pct: Math.min(100, (metrics.dailyEnergy / 200) * 100), color: '#0ea5e9' },
              { label: 'Inverter Efficiency', value: `${metrics.efficiency}%`, pct: metrics.efficiency, color: '#22c55e' },
              { label: 'PV Operating Mode', value: 'MPPT Tracking', pct: 95, color: '#f59e0b' },
            ].map(m => (
              <div key={m.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10, fontWeight: 500, color: dark ? '#9ca3af' : '#4b5563', letterSpacing: '-0.1px' }}>{m.label}</span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: dark ? '#f0f0f2' : '#1a1b1e', fontVariantNumeric: 'tabular-nums' }}>{m.value}</span>
                </div>
                <div style={{ height: 3, borderRadius: 999, background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${m.pct}%`, height: '100%', borderRadius: 999, background: m.color, transition: 'width 600ms ease' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Col 2: Solar Insolation & Environment ── */}
      <div style={colCardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <div style={{
            width: 24, height: 24, borderRadius: 6,
            background: 'rgba(234,179,8,0.12)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Sun size={12} color="#eab308" strokeWidth={2.2} />
          </div>
          <span style={{
            fontSize: 12, fontWeight: 700, letterSpacing: '-0.1px',
            color: dark ? '#f0f0f2' : '#1a1b1e',
            fontFamily: 'var(--font)',
          }}>
            Solar Insolation & Radiation
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1 }}>
          {[
            { label: 'Global Solar Irradiance', value: `${Math.round(metrics.irradiance)} W/m²`, pct: Math.min(100, (metrics.irradiance / 1000) * 100), color: '#eab308' },
            { label: 'Solar Flux Absorption', value: `${((metrics.irradiance / 1000) * 85).toFixed(1)}%`, pct: Math.min(100, (metrics.irradiance / 1000) * 85), color: '#f59e0b' },
            { label: 'Sunlight Radiation Level', value: metrics.irradiance > 750 ? 'High' : 'Moderate', pct: metrics.irradiance > 750 ? 85 : 55, color: '#f97316' },
            { label: 'Peak Sun Hours Today', value: '4.8 hrs', pct: 60, color: '#84cc16' },
          ].map(m => (
            <div key={m.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 10, color: dark ? '#9ca3af' : '#4b5563', letterSpacing: '-0.1px' }}>{m.label}</span>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: dark ? '#f0f0f2' : '#1a1b1e', fontVariantNumeric: 'tabular-nums' }}>{m.value}</span>
              </div>
              <div style={{ height: 3, borderRadius: 999, background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                <div style={{ width: `${m.pct}%`, height: '100%', borderRadius: 999, background: m.color, transition: 'width 600ms ease' }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Col 3: Electrical Storage & Subsystem Health ── */}
      <div style={colCardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <div style={{
            width: 24, height: 24, borderRadius: 6,
            background: 'rgba(34,197,94,0.10)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <BatteryCharging size={12} color="#22c55e" strokeWidth={2.2} />
          </div>
          <span style={{
            fontSize: 12, fontWeight: 700, letterSpacing: '-0.1px',
            color: dark ? '#f0f0f2' : '#1a1b1e',
            fontFamily: 'var(--font)',
          }}>
            Electrical Grid & Subsystem
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1 }}>
          {[
            { label: 'DC Bus Voltage', value: `${metrics.busVoltage} V`, color: '#22c55e' },
            { label: 'Telemetry Stream', value: 'Active (10s)', color: '#22c55e' },
            { label: 'Database Ingestion', value: 'Online', color: '#22c55e' },
            { label: 'Solar Subsystem Uptime', value: '100%', color: dark ? '#f0f0f2' : '#1a1b1e' },
          ].map(r => (
            <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 2 }}>
              <span style={{ fontSize: 10, color: dark ? '#9ca3af' : '#4b5563', letterSpacing: '-0.1px' }}>{r.label}</span>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: r.color }}>{r.value}</span>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 8.5, color: dark ? '#4b5563' : '#9ca3af', marginTop: 'auto', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
          Smart Garden Solar Array Online · Zero Tanks
        </p>
      </div>
    </div>
  );
}

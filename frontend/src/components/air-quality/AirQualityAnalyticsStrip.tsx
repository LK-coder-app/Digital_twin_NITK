import { useState, useEffect, type CSSProperties } from 'react';
import axios from 'axios';
import { BACKEND_URL } from '@/utils/apiUrl';
import { Activity, Wind, Thermometer, ShieldCheck } from 'lucide-react';

interface AirQualityAnalyticsStripProps {
  topologyId: string | number;
  dark?: boolean;
}

export default function AirQualityAnalyticsStrip({ topologyId, dark = true }: AirQualityAnalyticsStripProps) {
  const [metrics, setMetrics] = useState({
    aqi: 50,
    pm25: 20,
    pm10: 40,
    co2: 415,
    temp: 24,
    humidity: 50,
    smoke: 15,
    co: 0.3,
    ch4: 1.8,
    lpg: 5.0,
    hasData: false,
    deviceName: ''
  });

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const res = await axios.get(`${BACKEND_URL}/api/topologies/${topologyId}`);
        if (res.data && res.data.nodes && res.data.nodes.length > 0) {
          const node = res.data.nodes[0];
          const sensors = node.sensors || [];

          const getVal = (type: string, fallback: number) => {
            const s = sensors.find((item: any) => item.sensorType === type);
            return s && s.value !== undefined ? Number(s.value) : fallback;
          };

          setMetrics({
            aqi: getVal('aqi', 50),
            pm25: getVal('pm25', 20),
            pm10: getVal('pm10', 40),
            co2: getVal('co2', 415),
            temp: getVal('temperature', 24),
            humidity: getVal('humidity', 50),
            smoke: getVal('smoke', 15),
            co: getVal('co', 0.3),
            ch4: getVal('ch4', 1.8),
            lpg: getVal('lpg', 5.0),
            hasData: sensors.length > 0,
            deviceName: node.nodeName || res.data.name
          });
        }
      } catch (err) {
        console.error('[AirQualityStrip] Failed to load metrics:', err);
      }
    };

    fetchMetrics();
    const interval = setInterval(fetchMetrics, 3000);
    return () => clearInterval(interval);
  }, [topologyId]);

  const colCardStyle: CSSProperties = {
    flex: 1,
    height: '100%',
    borderRadius: 14,
    background: dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
    border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
    padding: '10px 14px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    minWidth: 0,
  };

  const aqiColor = metrics.aqi <= 50 ? '#10b981' : metrics.aqi <= 100 ? '#f59e0b' : '#ef4444';
  const aqiGrade = metrics.aqi <= 50 ? 'Good Air' : metrics.aqi <= 100 ? 'Moderate' : 'Unhealthy';

  return (
    <div
      style={{
        height: 104,
        flexShrink: 0,
        background: dark ? '#1c1d22' : '#ffffff',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'}`,
        borderRadius: 18,
        padding: '10px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        boxShadow: dark ? '0 4px 20px rgba(0,0,0,0.4)' : '0 2px 8px rgba(0,0,0,0.05)',
      }}
    >
      {/* ── Col 1: Air Quality Assessment ── */}
      <div style={colCardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              width: 22, height: 22, borderRadius: 6,
              background: `${aqiColor}22`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Activity size={12} color={aqiColor} />
          </div>
          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: dark ? '#9ca3af' : '#4b5563', letterSpacing: '0.08em' }}>
            Air Quality Rating
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 24, fontWeight: 800, color: dark ? '#ffffff' : '#0f172a', lineHeight: 1 }}>
            {metrics.aqi.toFixed(1)}
          </span>
          <span style={{ fontSize: 11, fontWeight: 700, color: aqiColor, padding: '2px 8px', borderRadius: 99, background: `${aqiColor}18`, border: `1px solid ${aqiColor}44` }}>
            {aqiGrade}
          </span>
        </div>

        <div style={{ height: 3.5, borderRadius: 999, background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)', overflow: 'hidden' }}>
          <div style={{ width: `${Math.min(100, (metrics.aqi / 150) * 100)}%`, height: '100%', borderRadius: 999, background: aqiColor, transition: 'width 600ms ease' }} />
        </div>
      </div>

      {/* ── Col 2: Particulate Matter Spectrum (PM2.5 & PM10) ── */}
      <div style={colCardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              width: 22, height: 22, borderRadius: 6,
              background: 'rgba(56,189,248,0.12)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Wind size={12} color="#38bdf8" />
          </div>
          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: dark ? '#9ca3af' : '#4b5563', letterSpacing: '0.08em' }}>
            Particulate Matter
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 10.5, color: dark ? '#9ca3af' : '#6b7280' }}>PM2.5 Fine Particles</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#f0f0f2' : '#1e293b' }}>
              {metrics.pm25.toFixed(1)} <span style={{ fontSize: 9, color: '#94a3b8' }}>µg/m³</span>
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 10.5, color: dark ? '#9ca3af' : '#6b7280' }}>PM10 Coarse Aerosol</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#f0f0f2' : '#1e293b' }}>
              {metrics.pm10.toFixed(1)} <span style={{ fontSize: 9, color: '#94a3b8' }}>µg/m³</span>
            </span>
          </div>
        </div>
      </div>

      {/* ── Col 3: Atmospheric / Room Climate ── */}
      <div style={colCardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              width: 22, height: 22, borderRadius: 6,
              background: 'rgba(251,146,60,0.12)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Thermometer size={12} color="#fb923c" />
          </div>
          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: dark ? '#9ca3af' : '#4b5563', letterSpacing: '0.08em' }}>
            Climate Conditions
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 10.5, color: dark ? '#9ca3af' : '#6b7280' }}>Temperature</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#f0f0f2' : '#1e293b' }}>
              {metrics.temp.toFixed(1)} °C
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 10.5, color: dark ? '#9ca3af' : '#6b7280' }}>Relative Humidity</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#f0f0f2' : '#1e293b' }}>
              {metrics.humidity.toFixed(1)} %
            </span>
          </div>
        </div>
      </div>

      {/* ── Col 4: Gas Safety & Greenhouse Monitors ── */}
      <div style={colCardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              width: 22, height: 22, borderRadius: 6,
              background: 'rgba(192,132,252,0.12)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <ShieldCheck size={12} color="#c084fc" />
          </div>
          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: dark ? '#9ca3af' : '#4b5563', letterSpacing: '0.08em' }}>
            Gas Safety Monitors
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 9, color: dark ? '#9ca3af' : '#6b7280' }}>CO2</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#f0f0f2' : '#1e293b' }}>{metrics.co2.toFixed(0)} <span style={{ fontSize: 8 }}>ppm</span></span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 9, color: dark ? '#9ca3af' : '#6b7280' }}>VOC</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#f0f0f2' : '#1e293b' }}>{metrics.smoke.toFixed(0)} <span style={{ fontSize: 8 }}>ppm</span></span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 9, color: dark ? '#9ca3af' : '#6b7280' }}>CO</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#f0f0f2' : '#1e293b' }}>{metrics.co.toFixed(2)} <span style={{ fontSize: 8 }}>ppm</span></span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 9, color: dark ? '#9ca3af' : '#6b7280' }}>CH4</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#f0f0f2' : '#1e293b' }}>{metrics.ch4.toFixed(1)} <span style={{ fontSize: 8 }}>ppm</span></span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 9, color: dark ? '#9ca3af' : '#6b7280' }}>LPG</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#f0f0f2' : '#1e293b' }}>{metrics.lpg.toFixed(1)} <span style={{ fontSize: 8 }}>ppm</span></span>
          </div>
        </div>
      </div>
    </div>
  );
}

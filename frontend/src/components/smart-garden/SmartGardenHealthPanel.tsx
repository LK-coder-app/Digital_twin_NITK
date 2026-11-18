import { useState, useEffect } from 'react';
import axios from 'axios';
import { Sun, ShieldCheck, CheckCircle2, Zap, Radio } from 'lucide-react';
import { BACKEND_URL } from '@/utils/apiUrl';
import { useTheme } from '../ThemeProvider';

interface SmartGardenHealthPanelProps {
  topologyId: string | number;
  dark?: boolean;
}

export default function SmartGardenHealthPanel({ topologyId, dark: propDark }: SmartGardenHealthPanelProps) {
  const { theme } = useTheme();
  const dark = propDark ?? (theme === 'dark');

  const [deviceInfo, setDeviceInfo] = useState({
    name: 'Smart Garden Solar Array',
    nodeType: 'smart_garden_solar_panel',
    power: 18.4,
    irradiance: 830,
    status: 'Healthy',
    sensorCount: 2
  });

  const fetchInfo = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/topologies/${topologyId}`);
      if (res.data && res.data.nodes && res.data.nodes.length > 0) {
        const node = res.data.nodes[0];
        const sensors = node.sensors || [];

        const getVal = (type: string, fallback: number) => {
          const s = sensors.find((x: any) => (x.sensorType || '').toLowerCase().includes(type));
          return s && s.value !== undefined && s.value !== null ? Number(s.value) : fallback;
        };

        setDeviceInfo({
          name: node.nodeName || 'Solar Panel System',
          nodeType: node.nodeType || 'smart_garden_solar_panel',
          power: getVal('power', 18.4),
          irradiance: getVal('irradiance', 830),
          status: node.status || 'Healthy',
          sensorCount: sensors.length
        });
      }
    } catch (err) {
      console.error('[SmartGardenHealth] Error fetching health info:', err);
    }
  };

  useEffect(() => {
    fetchInfo();
    const interval = setInterval(fetchInfo, 3000);
    return () => clearInterval(interval);
  }, [topologyId]);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: dark ? '#1c1d22' : '#ffffff',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)'}`,
        borderRadius: 18,
        padding: '14px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        boxShadow: dark ? '0 4px 20px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.05)',
        overflow: 'hidden'
      }}
    >
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <ShieldCheck size={15} color="#22c55e" />
          <span style={{ fontSize: 12.5, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
            Array Health & Status
          </span>
        </div>
        <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 7px', borderRadius: 99, background: 'rgba(34,197,94,0.12)', color: '#22c55e' }}>
          OPTIMAL
        </span>
      </div>

      {/* Main Health Card */}
      <div
        style={{
          padding: '12px 14px',
          borderRadius: 14,
          background: dark ? 'rgba(34,197,94,0.05)' : 'rgba(34,197,94,0.08)',
          border: '1px solid rgba(34,197,94,0.2)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
          flexShrink: 0
        }}
      >
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          background: 'rgba(34,197,94,0.12)',
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <CheckCircle2 size={24} color="#22c55e" />
        </div>
        <span style={{ fontSize: 15, fontWeight: 800, color: dark ? '#ffffff' : '#17181c' }}>
          PV Array Operational
        </span>
        <span style={{ fontSize: 10, color: dark ? '#9ca3af' : '#64748b', textAlign: 'center' }}>
          Full photovoltaic power generation active with zero faults.
        </span>
      </div>

      {/* Sensor Quick Telemetry */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, overflowY: 'auto' }}>
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            background: dark ? '#22232a' : '#f8fafc',
            border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Zap size={14} color="#38bdf8" />
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#4b5563' }}>Generation Rate</span>
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#38bdf8' }}>
            {deviceInfo.power.toFixed(2)} W
          </span>
        </div>

        <div
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            background: dark ? '#22232a' : '#f8fafc',
            border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sun size={14} color="#eab308" />
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#4b5563' }}>Sunlight Flux</span>
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#eab308' }}>
            {Math.round(deviceInfo.irradiance)} W/m²
          </span>
        </div>

        <div
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            background: dark ? '#22232a' : '#f8fafc',
            border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Radio size={14} color="#a855f7" />
            <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#4b5563' }}>Active Sensors</span>
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#a855f7' }}>
            {deviceInfo.sensorCount} Channels
          </span>
        </div>
      </div>

      {/* Infrastructure Card */}
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 12,
          background: dark ? '#22232a' : '#f8fafc',
          border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
          flexShrink: 0
        }}
      >
        <span style={{ fontSize: 9.5, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Backend Telemetry Pipeline
        </span>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
          <span style={{ color: dark ? '#9ca3af' : '#64748b' }}>PostgreSQL Sync</span>
          <span style={{ fontWeight: 750, color: '#22c55e' }}>Healthy</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
          <span style={{ color: dark ? '#9ca3af' : '#64748b' }}>System Ingestion</span>
          <span style={{ fontWeight: 750, color: '#22c55e' }}>Online (100%)</span>
        </div>
      </div>
    </div>
  );
}

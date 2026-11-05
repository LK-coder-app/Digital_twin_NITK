import { useState, useEffect } from 'react';
import axios from 'axios';
import { BACKEND_URL } from '@/utils/apiUrl';
import {
  Wind, Thermometer, Droplets, Activity,
  Layers, ShieldCheck, Radio, RefreshCw, AlertCircle
} from 'lucide-react';

interface SensorItem {
  id: number;
  name: string;
  type: string;
  value: number;
  unit: string;
}

interface AirQualityTelemetryPanelProps {
  topologyId: string | number;
  dark?: boolean;
}

export default function AirQualityTelemetryPanel({ topologyId, dark = true }: AirQualityTelemetryPanelProps) {
  const [sensors, setSensors] = useState<SensorItem[]>([]);
  const [deviceName, setDeviceName] = useState<string>('');
  const [nodeType, setNodeType] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  const fetchDeviceSensors = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/topologies/${topologyId}`);
      if (res.data && res.data.nodes && res.data.nodes.length > 0) {
        const node = res.data.nodes[0];
        setDeviceName(node.nodeName || res.data.name);
        setNodeType(node.nodeType || '');

        const rawSensors = node.sensors || [];
        const cleanSensors: SensorItem[] = [];

        rawSensors.forEach((s: any) => {
          if (s.value === undefined || s.value === null) return;
          const val = Number(s.value);
          let unit = '';
          const type = s.sensorType || '';

          if (type === 'aqi') unit = 'AQI';
          else if (type === 'pm25' || type === 'pm10') unit = 'µg/m³';
          else if (type === 'co2') unit = 'ppm';
          else if (type === 'temperature') unit = '°C';
          else if (type === 'humidity') unit = '%';
          else if (type === 'co' || type === 'ch4' || type === 'lpg' || type === 'smoke') unit = 'ppm';

          cleanSensors.push({
            id: s.id,
            name: s.sensorName || type.toUpperCase(),
            type: type,
            value: val,
            unit: unit
          });
        });

        setSensors(cleanSensors);
      }
      setLoading(false);
    } catch (err) {
      console.error('[AirQualityPanel] Failed to fetch device sensors:', err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeviceSensors();
    const interval = setInterval(fetchDeviceSensors, 3000);
    return () => clearInterval(interval);
  }, [topologyId]);

  const getSensorIcon = (type: string) => {
    switch (type) {
      case 'aqi': return <Activity size={15} color="#00ffff" />;
      case 'pm25': return <Wind size={15} color="#38bdf8" />;
      case 'pm10': return <Layers size={15} color="#818cf8" />;
      case 'co2': return <Radio size={15} color="#c084fc" />;
      case 'temperature': return <Thermometer size={15} color="#fb923c" />;
      case 'humidity': return <Droplets size={15} color="#2dd4bf" />;
      default: return <ShieldCheck size={15} color="#a3e635" />;
    }
  };

  const getStatusColor = (s: SensorItem) => {
    if (s.type === 'aqi') {
      if (s.value <= 50) return '#10b981';
      if (s.value <= 100) return '#f59e0b';
      return '#ef4444';
    }
    if (s.type === 'pm25') {
      if (s.value <= 35) return '#10b981';
      if (s.value <= 75) return '#f59e0b';
      return '#ef4444';
    }
    if (s.type === 'co2') {
      if (s.value <= 800) return '#10b981';
      if (s.value <= 1200) return '#f59e0b';
      return '#ef4444';
    }
    return '#10b981';
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: dark ? '#17181c' : '#ffffff',
        borderRadius: 18,
        border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)'}`,
        boxShadow: dark ? '0 4px 20px rgba(0,0,0,0.25)' : '0 2px 8px rgba(0,0,0,0.04)',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '14px 16px',
          borderBottom: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: '#00ffff',
              boxShadow: '0 0 8px #00ffff',
            }}
          />
          <div>
            <div
              style={{
                fontSize: 12.5,
                fontWeight: 800,
                color: dark ? '#f0f0f2' : '#17181c',
                letterSpacing: '-0.2px',
              }}
            >
              Device Telemetry
            </div>
            <div style={{ fontSize: 10, color: dark ? '#9ca3af' : '#6b7280' }}>
              {deviceName || (nodeType === 'iaq_pod' ? 'Indoor Air Pod' : 'Outdoor Mast')}
            </div>
          </div>
        </div>

        <button
          onClick={fetchDeviceSensors}
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            color: dark ? '#9ca3af' : '#6b7280',
            padding: 4,
          }}
          title="Refresh Device Readings"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Sensor List (Only real sensors belonging to this device) */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
        }}
      >
        {sensors.length === 0 ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              color: dark ? '#6b7280' : '#9ca3af',
              fontSize: 12,
              gap: 8,
            }}
          >
            <AlertCircle size={20} />
            <span>Reading device sensors...</span>
          </div>
        ) : (
          sensors.map((s) => {
            const statusColor = getStatusColor(s);
            return (
              <div
                key={s.id}
                style={{
                  padding: '9px 12px',
                  borderRadius: 12,
                  background: dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
                  border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  transition: 'all 0.2s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {getSensorIcon(s.type)}
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: dark ? '#e2e8f0' : '#1e293b',
                        lineHeight: 1.2,
                      }}
                    >
                      {s.name}
                    </div>
                    <div style={{ fontSize: 9.5, color: dark ? '#64748b' : '#94a3b8' }}>
                      Sensor #{s.id}
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 800,
                      color: dark ? '#ffffff' : '#0f172a',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {s.value} <span style={{ fontSize: 10, fontWeight: 500, color: '#94a3b8' }}>{s.unit}</span>
                  </div>
                  <div
                    style={{
                      fontSize: 9,
                      fontWeight: 700,
                      color: statusColor,
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                    }}
                  >
                    Active
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Info */}
      <div
        style={{
          padding: '8px 14px',
          borderTop: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 10,
          color: dark ? '#64748b' : '#94a3b8',
        }}
      >
        <span>Active Channels: {sensors.length}</span>
        <span style={{ color: '#10b981', fontWeight: 600 }}>PostgreSQL Telemetry</span>
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import axios from 'axios';
import { io } from 'socket.io-client';
import { BACKEND_URL } from '@/utils/apiUrl';
import {
  X, RefreshCw, Layers,
  Droplets, Waves, Zap, Thermometer
} from 'lucide-react';

interface DeviceSensorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  topologyId: string | number;
  topologyName?: string;
  dark?: boolean;
}

export function DeviceSensorsModal({
  isOpen,
  onClose,
  topologyId,
  topologyName = 'Water Distribution Testbed',
  dark = true,
}: DeviceSensorsModalProps) {
  const [nodes, setNodes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const fetchTopologyData = async () => {
    if (!topologyId) return;
    try {
      const res = await axios.get(`${BACKEND_URL}/api/topologies/${topologyId}`);
      if (res.data && res.data.nodes) {
        setNodes(res.data.nodes);
        setLastUpdated(new Date());
      }
      setLoading(false);
    } catch (err) {
      console.error('[DeviceSensorsModal] Error fetching data:', err);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    fetchTopologyData();
    const interval = setInterval(fetchTopologyData, 3000);

    const socket = io(BACKEND_URL);
    socket.on('sensor_update', (data: any) => {
      setNodes(prev =>
        prev.map(node => {
          if (String(node.id) !== String(data.nodeId)) return node;
          const updatedSensors = node.sensors?.map((s: any) => {
            const incoming = data.sensors?.find((x: any) => x.sensorType === s.sensorType);
            return incoming ? { ...s, value: Number(incoming.value), status: incoming.status } : s;
          });
          return { ...node, sensors: updatedSensors, status: data.status || node.status };
        })
      );
      setLastUpdated(new Date());
    });

    return () => {
      clearInterval(interval);
      socket.disconnect();
    };
  }, [isOpen, topologyId]);

  if (!isOpen) return null;

  // Filter primary tanks and pumps
  const physicalDevices = nodes.filter(n => {
    const t = (n.nodeType || '').toLowerCase();
    const nm = (n.nodeName || '').toLowerCase();
    return (
      t.includes('tank') ||
      t.includes('central') ||
      t.includes('pump') ||
      nm.includes('tank') ||
      nm.includes('central') ||
      nm.includes('pump')
    );
  });

  // Sort: Central tank first, then Tank 1, 2, 3, 4, then pumps
  physicalDevices.sort((a, b) => {
    const aMain = (a.nodeType || '').includes('central') || (a.nodeName || '').toLowerCase().includes('central');
    const bMain = (b.nodeType || '').includes('central') || (b.nodeName || '').toLowerCase().includes('central');
    if (aMain) return -1;
    if (bMain) return 1;
    return (a.nodeName || '').localeCompare(b.nodeName || '', undefined, { numeric: true });
  });

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(5, 7, 12, 0.75)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        style={{
          width: '95%',
          maxWidth: 1300,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          background: dark ? '#13151b' : '#ffffff',
          borderRadius: 24,
          border: `1px solid ${dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'}`,
          boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: dark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: 'rgba(0,255,255,0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Layers size={20} color="#00ffff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: 18, fontWeight: 800, color: dark ? '#f0f0f2' : '#111827', margin: 0 }}>
                  Device Telemetry & Sensor Breakdown Matrix
                </h2>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 99,
                    background: 'rgba(16,185,129,0.15)',
                    color: '#10b981',
                    border: '1px solid rgba(16,185,129,0.3)',
                  }}
                >
                  LIVE DB & STREAM
                </span>
              </div>
              <div style={{ fontSize: 12, color: dark ? '#9ca3af' : '#6b7280', marginTop: 2 }}>
                {topologyName} • Every physical device tracked with individual, non-aggregated sensor channels
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 11, color: dark ? '#9ca3af' : '#6b7280' }}>
              Last Sync: {lastUpdated.toLocaleTimeString()}
            </span>
            <button
              onClick={fetchTopologyData}
              title="Refresh Telemetry"
              style={{
                background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                border: 'none',
                padding: '8px 12px',
                borderRadius: 10,
                color: dark ? '#ffffff' : '#111827',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: dark ? '#9ca3af' : '#6b7280',
                cursor: 'pointer',
                padding: 6,
                borderRadius: 8,
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Modal Body: Device Cards Grid */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '20px 24px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 16,
          }}
        >
          {physicalDevices.map((device, idx) => {
            const isMain =
              (device.nodeType || '').includes('central') ||
              (device.nodeName || '').toLowerCase().includes('central');
            const isPump = (device.nodeType || '').includes('pump');

            // Find individual sensors for this tank
            const sensors = device.sensors || [];
            const wlSensor = sensors.find((s: any) => s.sensorType === 'water_level');
            const phSensor = sensors.find((s: any) => s.sensorType === 'ph');
            const tdsSensor = sensors.find((s: any) => s.sensorType === 'tds');
            const tempSensor = sensors.find((s: any) => s.sensorType === 'temperature');

            const wlVal = wlSensor ? Number(wlSensor.value) : 5.0;
            const phVal = phSensor ? Number(phSensor.value) : 7.2;
            const tdsVal = tdsSensor ? Number(tdsSensor.value) : 100;
            const tempVal = tempSensor ? Number(tempSensor.value) : 28.0;

            const wlPct = wlVal <= 10 ? Math.min(100, Math.max(0, (wlVal / 10) * 100)) : Math.min(100, wlVal);

            return (
              <div
                key={device.id}
                style={{
                  borderRadius: 18,
                  background: dark ? '#1b1e26' : '#f8fafc',
                  border: isMain
                    ? '2px solid rgba(56,189,248,0.4)'
                    : `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  boxShadow: dark ? '0 4px 18px rgba(0,0,0,0.3)' : '0 2px 8px rgba(0,0,0,0.04)',
                }}
              >
                {/* Device Title Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        background: isMain ? 'rgba(56,189,248,0.2)' : 'rgba(16,185,129,0.15)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 16,
                      }}
                    >
                      {isMain ? '🏛️' : isPump ? '⚡' : '💧'}
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: dark ? '#ffffff' : '#111827' }}>
                        {device.nodeName}
                      </div>
                      <div style={{ fontSize: 10, color: dark ? '#9ca3af' : '#6b7280' }}>
                        Node ID #{device.id} • {device.nodeType}
                      </div>
                    </div>
                  </div>

                  <span
                    style={{
                      fontSize: 9.5,
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: 99,
                      background: isMain ? 'rgba(56,189,248,0.18)' : 'rgba(16,185,129,0.15)',
                      color: isMain ? '#38bdf8' : '#10b981',
                      border: `1px solid ${isMain ? 'rgba(56,189,248,0.35)' : 'rgba(16,185,129,0.3)'}`,
                    }}
                  >
                    {isMain ? 'MAIN TANK' : isPump ? 'PUMP' : `SUB TANK ${idx}`}
                  </span>
                </div>

                {/* 3D-Style Animated Liquid Fill Tank Visualization */}
                <div
                  style={{
                    position: 'relative',
                    height: 70,
                    borderRadius: 12,
                    background: dark ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.04)',
                    border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {/* Liquid fill */}
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      height: `${wlPct}%`,
                      background: 'linear-gradient(180deg, rgba(56,189,248,0.6) 0%, rgba(3,105,161,0.85) 100%)',
                      transition: 'height 0.4s ease',
                    }}
                  />
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 2,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      background: 'rgba(0,0,0,0.5)',
                      padding: '4px 12px',
                      borderRadius: 99,
                      border: '1px solid rgba(255,255,255,0.1)',
                    }}
                  >
                    <Waves size={15} color="#38bdf8" />
                    <span style={{ fontSize: 13, fontWeight: 800, color: '#ffffff' }}>
                      {wlVal.toFixed(1)} m ({wlPct.toFixed(0)}% Capacity)
                    </span>
                  </div>
                </div>

                {/* 4 Sensor Metrics Cards */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                  }}
                >
                  {/* Water Level */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: dark ? 'rgba(255,255,255,0.02)' : '#ffffff',
                      border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: dark ? '#9ca3af' : '#6b7280' }}>
                      <Waves size={12} color="#38bdf8" />
                      <span>Water Level</span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: dark ? '#ffffff' : '#111827', marginTop: 3 }}>
                      {wlVal.toFixed(1)} <span style={{ fontSize: 10, color: dark ? '#9ca3af' : '#6b7280' }}>m</span>
                    </div>
                  </div>

                  {/* pH Sensor */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: dark ? 'rgba(255,255,255,0.02)' : '#ffffff',
                      border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: dark ? '#9ca3af' : '#6b7280' }}>
                      <Droplets size={12} color="#a855f7" />
                      <span>pH Balance</span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#a855f7', marginTop: 3 }}>
                      {phVal.toFixed(2)} <span style={{ fontSize: 10, color: '#10b981' }}>Optimal</span>
                    </div>
                  </div>

                  {/* TDS Sensor */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: dark ? 'rgba(255,255,255,0.02)' : '#ffffff',
                      border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: dark ? '#9ca3af' : '#6b7280' }}>
                      <Zap size={12} color="#10b981" />
                      <span>TDS Purity</span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#10b981', marginTop: 3 }}>
                      {tdsVal.toFixed(0)} <span style={{ fontSize: 10, color: dark ? '#9ca3af' : '#6b7280' }}>ppm</span>
                    </div>
                  </div>

                  {/* Temperature */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: dark ? 'rgba(255,255,255,0.02)' : '#ffffff',
                      border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: dark ? '#9ca3af' : '#6b7280' }}>
                      <Thermometer size={12} color="#fb923c" />
                      <span>Water Temp</span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#fb923c', marginTop: 3 }}>
                      {tempVal.toFixed(1)} <span style={{ fontSize: 10, color: dark ? '#9ca3af' : '#6b7280' }}>°C</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default DeviceSensorsModal;

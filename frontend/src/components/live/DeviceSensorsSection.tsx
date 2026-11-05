import { useState, useEffect, memo } from 'react';
import axios from 'axios';
import { io } from 'socket.io-client';
import { BACKEND_URL } from '@/utils/apiUrl';
import {
  Waves, Droplets, Thermometer, Zap, Activity,
  RefreshCw, Wind, Radio, Sparkles, Flame
} from 'lucide-react';

export interface SensorItem {
  id: number;
  name: string;
  type: string;
  value: number;
  unit: string;
  status?: string;
  lastUpdated?: string;
}

export interface DeviceNode {
  id: number | string;
  name: string;
  role: 'main_tank' | 'sub_tank' | 'pump' | 'air_pod' | 'solar' | 'other';
  rawType: string;
  status: string;
  sensors: SensorItem[];
}

interface DeviceSensorsSectionProps {
  topologyId: string | number;
  dark?: boolean;
  layout?: 'panel' | 'strip' | 'grid';
  selectedNodeId?: string | number | null;
  onSelectNode?: (nodeId: string | number) => void;
}

export const DeviceSensorsSection = memo(function DeviceSensorsSection({
  topologyId,
  dark = true,
  layout = 'panel',
  selectedNodeId,
  onSelectNode,
}: DeviceSensorsSectionProps) {
  const [devices, setDevices] = useState<DeviceNode[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Fetch initial topology device hierarchy
  const fetchTopologyDevices = async () => {
    if (!topologyId) return;
    try {
      const res = await axios.get(`${BACKEND_URL}/api/topologies/${topologyId}`);
      if (res.data && res.data.nodes) {
        const rawNodes = res.data.nodes;

        // Group into physical devices (tanks, central tanks, pumps, air stations, solar)
        const primaryNodes = rawNodes.filter((n: any) => {
          const t = (n.nodeType || '').toLowerCase();
          return (
            t.includes('tank') ||
            t.includes('central') ||
            t.includes('pump') ||
            t.includes('station') ||
            t.includes('pod') ||
            t.includes('solar') ||
            t.includes('tier')
          );
        });

        // If no primary containers found, fallback to all non-discrete nodes
        const activeNodesList = primaryNodes.length > 0 ? primaryNodes : rawNodes;

        const parsedDevices: DeviceNode[] = activeNodesList.map((node: any) => {
          const name = node.nodeName || `Device ${node.id}`;
          const type = (node.nodeType || '').toLowerCase();
          const nameLower = name.toLowerCase();

          let role: DeviceNode['role'] = 'other';
          if (type.includes('central') || nameLower.includes('central') || nameLower.includes('main')) {
            role = 'main_tank';
          } else if (type.includes('tank') || nameLower.includes('tank') || nameLower.includes('tier')) {
            role = 'sub_tank';
          } else if (type.includes('pump') || nameLower.includes('pump')) {
            role = 'pump';
          } else if (type.includes('station') || type.includes('pod') || nameLower.includes('iaq') || nameLower.includes('oaq')) {
            role = 'air_pod';
          } else if (type.includes('solar')) {
            role = 'solar';
          }

          // Gather sensors directly on this node
          const sensorList: SensorItem[] = (node.sensors || []).map((s: any) => {
            const sType = s.sensorType || '';
            let unit = '';
            if (sType === 'water_level') unit = 'm';
            else if (sType === 'ph') unit = 'pH';
            else if (sType === 'tds') unit = 'ppm';
            else if (sType === 'temperature') unit = '°C';
            else if (sType === 'flow_rate') unit = 'L/s';
            else if (sType === 'pressure') unit = 'bar';
            else if (sType === 'aqi') unit = 'AQI';
            else if (sType === 'pm25' || sType === 'pm10') unit = 'µg/m³';
            else if (sType === 'co2' || sType === 'smoke' || sType === 'co' || sType === 'ch4' || sType === 'lpg') unit = 'ppm';
            else if (sType === 'humidity') unit = '%';

            return {
              id: s.id,
              name: s.sensorName || sType.toUpperCase(),
              type: sType,
              value: Number(s.value ?? 0),
              unit,
              status: s.status || 'Normal',
            };
          });

          return {
            id: node.id,
            name,
            role,
            rawType: node.nodeType || 'tank',
            status: node.status || 'Healthy',
            sensors: sensorList,
          };
        });

        // Sort: Main Tank first, then Sub-tanks (Tank 1, Tank 2, ...), then Pumps
        parsedDevices.sort((a, b) => {
          if (a.role === 'main_tank') return -1;
          if (b.role === 'main_tank') return 1;
          if (a.role === 'sub_tank' && b.role !== 'sub_tank') return -1;
          if (b.role === 'sub_tank' && a.role !== 'sub_tank') return 1;
          return a.name.localeCompare(b.name, undefined, { numeric: true });
        });

        setDevices(parsedDevices);
      }
      setLoading(false);
    } catch (err) {
      console.error('[DeviceSensorsSection] Fetch error:', err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTopologyDevices();
    const interval = setInterval(fetchTopologyDevices, 3000);

    // Socket.io for instantaneous sensor updating
    const socket = io(BACKEND_URL);
    socket.on('sensor_update', (data: any) => {
      setDevices(prevDevices =>
        prevDevices.map(device => {
          if (String(device.id) !== String(data.nodeId)) return device;
          const updatedSensors = device.sensors.map(sensor => {
            const incoming = data.sensors?.find((x: any) => x.sensorType === sensor.type);
            if (incoming) {
              return {
                ...sensor,
                value: Number(incoming.value),
                status: incoming.status || sensor.status,
              };
            }
            return sensor;
          });
          return {
            ...device,
            status: data.status || device.status,
            sensors: updatedSensors,
          };
        })
      );
    });

    socket.on('node:status_update', (data: { id: number; status: string }) => {
      setDevices(prev =>
        prev.map(d => (String(d.id) === String(data.id) ? { ...d, status: data.status } : d))
      );
    });

    return () => {
      clearInterval(interval);
      socket.disconnect();
    };
  }, [topologyId]);

  // Color helper based on sensor type and threshold
  const getSensorPresentation = (s: SensorItem) => {
    let color = '#38bdf8';
    let label = s.name;
    let badgeText = 'Normal';
    let badgeColor = '#10b981';
    let progressPct = 50;

    if (s.type === 'water_level') {
      color = '#38bdf8';
      // If <= 10, value is meters, scale to 10m. If > 10, already %
      progressPct = s.value <= 10 ? Math.min(100, Math.max(0, (s.value / 10) * 100)) : Math.min(100, s.value);
      badgeText = progressPct < 25 ? 'Low' : progressPct > 85 ? 'High' : 'Normal';
      badgeColor = progressPct < 25 ? '#ef4444' : progressPct > 85 ? '#f59e0b' : '#38bdf8';
    } else if (s.type === 'ph') {
      color = '#a855f7';
      progressPct = Math.min(100, Math.max(0, (s.value / 14) * 100));
      if (s.value < 6.5) {
        badgeText = 'Acidic';
        badgeColor = '#ef4444';
      } else if (s.value > 8.0) {
        badgeText = 'Alkaline';
        badgeColor = '#ec4899';
      } else {
        badgeText = 'Optimal';
        badgeColor = '#10b981';
      }
    } else if (s.type === 'tds') {
      color = '#10b981';
      progressPct = Math.min(100, Math.max(0, (s.value / 300) * 100));
      badgeText = s.value < 150 ? 'Clean' : s.value < 250 ? 'Normal' : 'High TDS';
      badgeColor = s.value < 150 ? '#10b981' : s.value < 250 ? '#38bdf8' : '#f59e0b';
    } else if (s.type === 'temperature') {
      color = '#fb923c';
      progressPct = Math.min(100, Math.max(0, (s.value / 50) * 100));
      badgeText = s.value > 32 ? 'High' : s.value < 18 ? 'Cool' : 'Normal';
      badgeColor = s.value > 32 ? '#ef4444' : '#10b981';
    } else if (s.type === 'aqi') {
      color = '#06b6d4';
      progressPct = Math.min(100, Math.max(0, (s.value / 150) * 100));
      badgeText = s.value <= 50 ? 'Good' : s.value <= 100 ? 'Moderate' : 'Poor';
      badgeColor = s.value <= 50 ? '#10b981' : s.value <= 100 ? '#f59e0b' : '#ef4444';
    }

    return { color, label, badgeText, badgeColor, progressPct };
  };

  const getSensorIcon = (type: string) => {
    switch (type) {
      case 'water_level': return <Waves size={13} color="#38bdf8" />;
      case 'ph': return <Droplets size={13} color="#a855f7" />;
      case 'tds': return <Zap size={13} color="#10b981" />;
      case 'temperature': return <Thermometer size={13} color="#fb923c" />;
      case 'aqi': return <Activity size={13} color="#00ffff" />;
      case 'pm25':
      case 'pm10': return <Wind size={13} color="#818cf8" />;
      case 'co2': return <Radio size={13} color="#c084fc" />;
      case 'smoke':
      case 'lpg': return <Flame size={13} color="#f43f5e" />;
      case 'ch4': return <Sparkles size={13} color="#34d399" />;
      default: return <Activity size={13} color="#94a3b8" />;
    }
  };

  // ═════════════════════════════════════════════════════════════════════════
  // RENDER: LAYOUT = STRIP (HORIZONTAL BOTTOM STRIP)
  // ═════════════════════════════════════════════════════════════════════════
  if (layout === 'strip') {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          overflowX: 'auto',
          padding: '2px 4px',
        }}
      >
        {devices.map((device, idx) => {
          const isMain = device.role === 'main_tank';
          const isPump = device.role === 'pump';
          const isSelected = selectedNodeId && String(device.id) === String(selectedNodeId);

          return (
            <div
              key={device.id}
              onClick={() => onSelectNode && onSelectNode(device.id)}
              style={{
                flex: '1 0 190px',
                minWidth: 185,
                height: '100%',
                borderRadius: 14,
                background: isSelected
                  ? (dark ? 'rgba(0,255,255,0.08)' : 'rgba(2,132,199,0.08)')
                  : (dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)'),
                border: isSelected
                  ? '1px solid #00ffff'
                  : `1px solid ${dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'}`,
                padding: '8px 10px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {/* Header row */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span style={{ fontSize: 13 }}>
                    {isMain ? '🏛️' : isPump ? '⚡' : '💧'}
                  </span>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: isMain ? '#38bdf8' : (dark ? '#f0f0f2' : '#17181c'),
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={device.name}
                  >
                    {device.name}
                  </span>
                </div>
                <span
                  style={{
                    fontSize: 8.5,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    padding: '2px 5px',
                    borderRadius: 4,
                    background: isMain ? 'rgba(56,189,248,0.18)' : 'rgba(16,185,129,0.12)',
                    color: isMain ? '#38bdf8' : '#10b981',
                  }}
                >
                  {isMain ? 'Main' : `Sub ${idx}`}
                </span>
              </div>

              {/* Sensor Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '4px 6px',
                  marginTop: 4,
                }}
              >
                {device.sensors.slice(0, 4).map(s => {
                  const pres = getSensorPresentation(s);
                  return (
                    <div
                      key={s.id}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        background: dark ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.7)',
                        padding: '3px 6px',
                        borderRadius: 6,
                        border: `1px solid ${dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)'}`,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 8.5, fontWeight: 600, color: dark ? '#9ca3af' : '#6b7280' }}>
                          {s.type === 'water_level' ? 'Level' : s.type.toUpperCase()}
                        </span>
                        <span style={{ width: 4, height: 4, borderRadius: '50%', background: pres.color }} />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 3, marginTop: 1 }}>
                        <span style={{ fontSize: 11, fontWeight: 800, color: dark ? '#ffffff' : '#111827', fontVariantNumeric: 'tabular-nums' }}>
                          {s.value.toFixed(s.type === 'ph' ? 2 : (s.type === 'water_level' ? 1 : 0))}
                        </span>
                        <span style={{ fontSize: 8.5, color: dark ? '#6b7280' : '#9ca3af' }}>{s.unit}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════
  // RENDER: LAYOUT = PANEL (VERTICAL FEED FOR SIDEBAR/LEFT PANEL)
  // ═════════════════════════════════════════════════════════════════════════
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        overflow: 'hidden',
      }}
    >
      {/* Subheader / Search */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#6b7280' }}>
            {devices.length} Individual Devices
          </span>
          <span style={{ width: 4, height: 4, borderRadius: '50%', background: '#10b981' }} />
        </div>
        <button
          onClick={fetchTopologyDevices}
          title="Refresh sensors from DB"
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            padding: 4,
            color: dark ? '#9ca3af' : '#6b7280',
          }}
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Device List (Scrollable) */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          paddingRight: 2,
        }}
      >
        {devices.map((device, idx) => {
          const isMain = device.role === 'main_tank';
          const isPump = device.role === 'pump';
          const isSelected = selectedNodeId && String(device.id) === String(selectedNodeId);

          return (
            <div
              key={device.id}
              onClick={() => onSelectNode && onSelectNode(device.id)}
              style={{
                borderRadius: 12,
                background: isSelected
                  ? (dark ? 'rgba(0,255,255,0.06)' : 'rgba(2,132,199,0.06)')
                  : (dark ? 'rgba(255,255,255,0.025)' : '#ffffff'),
                border: isSelected
                  ? '1px solid rgba(0,255,255,0.6)'
                  : `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
                boxShadow: dark ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                padding: '9px 10px',
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
                transition: 'all 0.15s ease',
                cursor: 'pointer',
              }}
            >
              {/* Device Title & Role Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span style={{ fontSize: 13 }}>
                    {isMain ? '🏛️' : isPump ? '⚡' : '💧'}
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 800,
                        color: isMain ? '#38bdf8' : (dark ? '#f0f0f2' : '#17181c'),
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={device.name}
                    >
                      {device.name}
                    </span>
                    <span style={{ fontSize: 9, color: dark ? '#9ca3af' : '#6b7280' }}>
                      Node #{device.id} • {device.rawType}
                    </span>
                  </div>
                </div>

                <span
                  style={{
                    fontSize: 8.5,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    padding: '2px 6px',
                    borderRadius: 99,
                    background: isMain ? 'rgba(56,189,248,0.15)' : 'rgba(16,185,129,0.12)',
                    color: isMain ? '#38bdf8' : '#10b981',
                    border: `1px solid ${isMain ? 'rgba(56,189,248,0.3)' : 'rgba(16,185,129,0.3)'}`,
                    flexShrink: 0,
                  }}
                >
                  {isMain ? 'Main Tank' : (isPump ? 'Pump' : `Sub-tank ${idx}`)}
                </span>
              </div>

              {/* Individual Sensors List under this Device */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {device.sensors.length === 0 ? (
                  <span style={{ fontSize: 9.5, color: dark ? '#6b7280' : '#9ca3af', fontStyle: 'italic', padding: '2px 0' }}>
                    No direct sensors mapped
                  </span>
                ) : (
                  device.sensors.map(sensor => {
                    const pres = getSensorPresentation(sensor);
                    return (
                      <div
                        key={sensor.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '4px 6px',
                          borderRadius: 6,
                          background: dark ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.02)',
                          border: `1px solid ${dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)'}`,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {getSensorIcon(sensor.type)}
                          <span style={{ fontSize: 10, fontWeight: 600, color: dark ? '#d1d5db' : '#374151' }}>
                            {sensor.name}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {/* Mini Progress Bar for Visual Fill */}
                          <div
                            style={{
                              width: 38,
                              height: 4,
                              borderRadius: 99,
                              background: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${pres.progressPct}%`,
                                height: '100%',
                                background: pres.color,
                                borderRadius: 99,
                                transition: 'width 0.3s ease',
                              }}
                            />
                          </div>

                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 2, minWidth: 42, justifyContent: 'flex-end' }}>
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 800,
                                color: dark ? '#ffffff' : '#111827',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {sensor.value.toFixed(sensor.type === 'ph' ? 2 : (sensor.type === 'water_level' ? 1 : 0))}
                            </span>
                            <span style={{ fontSize: 8.5, color: dark ? '#9ca3af' : '#6b7280' }}>
                              {sensor.unit}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export default DeviceSensorsSection;

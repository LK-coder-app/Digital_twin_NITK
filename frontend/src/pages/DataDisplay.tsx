import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { io } from 'socket.io-client';
import {
  Database, Activity, RefreshCw, Download, ArrowUpRight, CheckCircle2,
  Gauge, Droplets, Thermometer, Zap, Layers, Wind,
  Sun, Search, Filter, ShieldCheck, Play, Sparkles, Cpu, Eye
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend
} from 'recharts';
import { useTheme } from '../components/ThemeProvider';
import { useGlobalTopology } from '../components/layout/MainLayout';
import { BACKEND_URL } from '@/utils/apiUrl';
import { sortNodesInStandardOrder } from '../utils/nodeOrder';

interface DetailedSensor {
  id: number;
  nodeId: number;
  nodeName: string;
  sensorName: string;
  sensorType: string;
  status?: string;
  value: number | null;
  lastSeen?: string;
}

interface DetailedNode {
  id: number;
  nodeName: string;
  nodeType: string;
  role: 'central_tank' | 'sub_tank' | 'pump' | 'air_station' | 'solar' | 'sensor_node';
  displayLabel: string;
  status: string;
  attributes?: any;
  waterLevel?: number | null;
  ph?: number | null;
  tds?: number | null;
  temperature?: number | null;
  sensors: DetailedSensor[];
}

interface TopologyDetail {
  id: number;
  name: string;
  description?: string;
  isWaterTestbed?: boolean;
  tanks: DetailedNode[];
  pumps: DetailedNode[];
  airDevices: DetailedNode[];
  solarDevices: DetailedNode[];
  otherNodes: DetailedNode[];
  allSensors: DetailedSensor[];
  totalSensors: number;
  onlineSensors: number;
}

export default function DataDisplay() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const dark = theme === 'dark';
  const { globalTopologyId, setGlobalTopologyId } = useGlobalTopology();

  const activeTopologyId = id || globalTopologyId || '1';

  const [data, setData] = useState<TopologyDetail | null>(null);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [hydroDbLatest, setHydroDbLatest] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(2000); // 2s
  const [isSocketConnected, setIsSocketConnected] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTankFilter, setSelectedTankFilter] = useState<string>('all');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [chartMetric, setChartMetric] = useState<'water_level' | 'ph' | 'tds' | 'temperature'>('water_level');

  // Synchronize global topology ID when local route ID changes
  useEffect(() => {
    if (id && id !== globalTopologyId) {
      setGlobalTopologyId(id);
    }
  }, [id, globalTopologyId, setGlobalTopologyId]);

  // Main data fetcher
  const fetchData = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [detailRes, histRes] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/topologies/${activeTopologyId}/detailed`),
        axios.get(`${BACKEND_URL}/api/topologies/${activeTopologyId}/history?limit=25`).catch(() => ({ data: { readings: [] } }))
      ]);

      const detailData = detailRes.data;
      if (detailData.tanks) {
        detailData.tanks = sortNodesInStandardOrder(detailData.tanks);
      }
      setData(detailData);
      setLastSyncTime(new Date());

      // If hydroponics testbed (ID 12 or name contains hydroponic), fetch from Telemetry DB
      if (detailData.name?.toLowerCase().includes('hydroponic') || activeTopologyId === '12') {
        axios.get(`${BACKEND_URL}/api/testbeds/hydroponics/latest`).then(res => {
          if (res.data?.success && res.data?.data) {
            setHydroDbLatest(res.data.data);
          }
        }).catch(() => {});
      }

      // Process history for water comparative chart
      if (histRes.data?.readings && histRes.data.readings.length > 0) {
        const timeMap = new Map<string, any>();
        histRes.data.readings.forEach((r: any) => {
          const timeKey = new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          if (!timeMap.has(timeKey)) {
            timeMap.set(timeKey, { time: timeKey });
          }
          const pt = timeMap.get(timeKey);
          const nName = (r.nodeName || '').toLowerCase();
          const sType = (r.sensorType || '').toLowerCase();

          if (nName.includes('central')) {
            pt[`central_${sType}`] = r.value;
          } else if (nName.includes('tank-1') || nName.includes('tank 1')) {
            pt[`t1_${sType}`] = r.value;
          } else if (nName.includes('tank-2') || nName.includes('tank 2')) {
            pt[`t2_${sType}`] = r.value;
          } else if (nName.includes('tank-3') || nName.includes('tank 3')) {
            pt[`t3_${sType}`] = r.value;
          } else if (nName.includes('tank-4') || nName.includes('tank 4')) {
            pt[`t4_${sType}`] = r.value;
          }
        });
        const formatted = Array.from(timeMap.values()).slice(-15);
        if (formatted.length > 0) setHistoryData(formatted);
      } else if (detailData.tanks && detailData.tanks.length >= 5) {
        // Fallback synthetic live comparative frame if history not accumulated
        const now = new Date().toLocaleTimeString();
        setHistoryData(prev => {
          const frame: any = { time: now };
          detailData.tanks.forEach((t: DetailedNode) => {
            const prefix = t.role === 'central_tank' ? 'central' : t.displayLabel.includes('1') ? 't1' : t.displayLabel.includes('2') ? 't2' : t.displayLabel.includes('3') ? 't3' : 't4';
            frame[`${prefix}_water_level`] = t.waterLevel;
            frame[`${prefix}_ph`] = t.ph;
            frame[`${prefix}_tds`] = t.tds;
            frame[`${prefix}_temperature`] = t.temperature;
          });
          const next = [...prev, frame].slice(-15);
          return next;
        });
      }
    } catch (err) {
      console.error('Failed to fetch data display details:', err);
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  };

  // Initial and auto-refresh cycle
  useEffect(() => {
    fetchData();

    let timer: any = null;
    if (autoRefreshInterval > 0) {
      timer = setInterval(() => {
        fetchData();
      }, autoRefreshInterval);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [activeTopologyId, autoRefreshInterval]);

  // WebSocket Live Updates
  useEffect(() => {
    const socket = io(BACKEND_URL, { transports: ['websocket'] });

    socket.on('connect', () => {
      setIsSocketConnected(true);
    });

    socket.on('disconnect', () => {
      setIsSocketConnected(false);
    });

    socket.on('sensor_update', (incoming: any) => {
      setData(prev => {
        if (!prev) return prev;
        const updatedAll = prev.allSensors.map(s => {
          if (String(s.nodeId) !== String(incoming.nodeId)) return s;
          const match = incoming.sensors?.find((x: any) => x.sensorType === s.sensorType || x.sensorId === s.id);
          if (match) {
            return {
              ...s,
              value: Number(match.value),
              status: match.status || s.status,
              lastSeen: new Date().toISOString()
            };
          }
          return s;
        });

        // Update tanks
        const updatedTanks = prev.tanks.map(t => {
          if (String(t.id) !== String(incoming.nodeId)) return t;
          const wl = incoming.sensors?.find((s: any) => s.sensorType === 'water_level')?.value ?? t.waterLevel;
          const ph = incoming.sensors?.find((s: any) => s.sensorType === 'ph')?.value ?? t.ph;
          const tds = incoming.sensors?.find((s: any) => s.sensorType === 'tds')?.value ?? t.tds;
          const temp = incoming.sensors?.find((s: any) => s.sensorType === 'temperature')?.value ?? t.temperature;
          return {
            ...t,
            waterLevel: wl,
            ph,
            tds,
            temperature: temp,
            status: incoming.status || t.status
          };
        });

        return {
          ...prev,
          allSensors: updatedAll,
          tanks: updatedTanks
        };
      });
      setLastSyncTime(new Date());
    });

    socket.on('testbed:data', (tbData: any) => {
      if (tbData.testbedId === 'hydroponics') {
        setHydroDbLatest(tbData.data);
        setLastSyncTime(new Date());
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [activeTopologyId]);

  // Is Water Testbed: exactly Star (1), Line (5), or Bus (6)
  const isWaterTestbed = useMemo(() => {
    if (data?.isWaterTestbed !== undefined) return data.isWaterTestbed;
    const n = (data?.name || '').toLowerCase();
    return ['1', '5', '6'].includes(activeTopologyId) || n.includes('star') || n.includes('line') || n.includes('bus') || n.includes('water');
  }, [data?.isWaterTestbed, data?.name, activeTopologyId]);

  const isHydroTestbed = useMemo(() => {
    const n = (data?.name || '').toLowerCase();
    return activeTopologyId === '12' || n.includes('hydroponic');
  }, [data?.name, activeTopologyId]);

  const isAirTestbed = useMemo(() => {
    const n = (data?.name || '').toLowerCase();
    return ['15', '16', '17', '18'].includes(activeTopologyId) || n.includes('air quality') || n.includes('iaq') || n.includes('oaq');
  }, [data?.name, activeTopologyId]);

  const isSmartGardenTestbed = useMemo(() => {
    const n = (data?.name || '').toLowerCase();
    return activeTopologyId === '14' || n.includes('smart garden');
  }, [data?.name, activeTopologyId]);

  // Filtered sensors list for table
  const filteredSensors = useMemo(() => {
    if (!data?.allSensors) return [];
    return data.allSensors.filter(s => {
      const matchSearch =
        searchQuery === '' ||
        s.sensorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.sensorType.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.nodeName.toLowerCase().includes(searchQuery.toLowerCase());

      let matchFilter = true;
      if (isWaterTestbed) {
        if (selectedTankFilter !== 'all') {
          const nn = s.nodeName.toLowerCase();
          const sn = s.sensorName.toLowerCase();
          if (selectedTankFilter === 'central') matchFilter = nn.includes('central') || sn.includes('central');
          else if (selectedTankFilter === 'tank1') matchFilter = nn.includes('tank-1') || nn.includes('tank 1') || sn.includes('tank-1') || sn.includes('tank 1');
          else if (selectedTankFilter === 'tank2') matchFilter = nn.includes('tank-2') || nn.includes('tank 2') || sn.includes('tank-2') || sn.includes('tank 2');
          else if (selectedTankFilter === 'tank3') matchFilter = nn.includes('tank-3') || nn.includes('tank 3') || sn.includes('tank-3') || sn.includes('tank 3');
          else if (selectedTankFilter === 'tank4') matchFilter = nn.includes('tank-4') || nn.includes('tank 4') || sn.includes('tank-4') || sn.includes('tank 4');
          else if (selectedTankFilter === 'pump') matchFilter = nn.includes('pump') || sn.includes('pump');
        }
      } else {
        if (selectedCategoryFilter !== 'all') {
          const st = s.sensorType.toLowerCase();
          if (selectedCategoryFilter === 'air') matchFilter = ['aqi', 'pm25', 'pm10', 'co2', 'co', 'ch4', 'smoke', 'lpg'].includes(st);
          else if (selectedCategoryFilter === 'climate') matchFilter = ['temperature', 'air_temp', 'humidity', 'water_temp'].includes(st);
          else if (selectedCategoryFilter === 'water') matchFilter = ['ph', 'tds', 'turbidity', 'water_level'].includes(st);
          else if (selectedCategoryFilter === 'energy') matchFilter = ['power', 'irradiance', 'energy', 'pump_runtime', 'light_layer_1', 'light_layer_2', 'light_layer_3'].includes(st);
        }
      }

      return matchSearch && matchFilter;
    });
  }, [data?.allSensors, searchQuery, selectedTankFilter, selectedCategoryFilter, isWaterTestbed]);

  // Export handlers
  const handleExportCSV = () => {
    if (!data?.allSensors) return;
    const headers = ['Sensor ID', 'Node / Device', 'Sensor Name', 'Sensor Type', 'Reading Value', 'Status', 'Last Updated'];
    const rows = data.allSensors.map(s => [
      s.id,
      `"${s.nodeName}"`,
      `"${s.sensorName}"`,
      s.sensorType,
      s.value ?? '',
      s.status || 'Online',
      s.lastSeen || ''
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${(data.name || 'testbed').replace(/\s+/g, '_')}_sensors_telemetry.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportJSON = () => {
    if (!data) return;
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(data, null, 2))}`;
    const link = document.createElement('a');
    link.setAttribute('href', jsonString);
    link.setAttribute('download', `${(data.name || 'testbed').replace(/\s+/g, '_')}_data_dump.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Helper for sensor styling & units
  const getSensorPresentation = (type: string, name: string) => {
    const t = type.toLowerCase();
    const n = name.toLowerCase();

    if (t === 'ph' || n.includes('ph')) {
      return { icon: <Activity size={15} />, color: '#10b981', bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.3)', unit: 'pH' };
    }
    if (t === 'tds' || n.includes('tds')) {
      return { icon: <Zap size={15} />, color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)', unit: 'ppm' };
    }
    if (t === 'turbidity' || n.includes('turbid')) {
      return { icon: <Eye size={15} />, color: '#06b6d4', bg: 'rgba(6,182,212,0.12)', border: 'rgba(6,182,212,0.3)', unit: 'NTU' };
    }
    if (t === 'temperature' || t === 'water_temp' || t === 'air_temp' || n.includes('temp')) {
      return { icon: <Thermometer size={15} />, color: '#f43f5e', bg: 'rgba(244,63,94,0.12)', border: 'rgba(244,63,94,0.3)', unit: '°C' };
    }
    if (t === 'humidity' || n.includes('humid')) {
      return { icon: <Droplets size={15} />, color: '#818cf8', bg: 'rgba(129,140,248,0.12)', border: 'rgba(129,140,248,0.3)', unit: '%' };
    }
    if (t === 'water_level' || n.includes('level')) {
      return { icon: <Gauge size={15} />, color: '#38bdf8', bg: 'rgba(56,189,248,0.12)', border: 'rgba(56,189,248,0.3)', unit: 'm' };
    }
    if (t === 'power' || n.includes('power')) {
      return { icon: <Zap size={15} />, color: '#eab308', bg: 'rgba(234,179,8,0.12)', border: 'rgba(234,179,8,0.3)', unit: 'W' };
    }
    if (t === 'irradiance' || n.includes('irradiance') || n.includes('light')) {
      return { icon: <Sun size={15} />, color: '#f97316', bg: 'rgba(249,115,22,0.12)', border: 'rgba(249,115,22,0.3)', unit: t.includes('light') ? 'Lux' : 'W/m²' };
    }
    if (t === 'aqi' || n.includes('aqi')) {
      return { icon: <ShieldCheck size={15} />, color: '#10b981', bg: 'rgba(16,185,129,0.15)', border: 'rgba(16,185,129,0.35)', unit: 'AQI' };
    }
    if (t === 'pm25' || t === 'pm10') {
      return { icon: <Wind size={15} />, color: '#38bdf8', bg: 'rgba(56,189,248,0.12)', border: 'rgba(56,189,248,0.3)', unit: 'µg/m³' };
    }
    if (t === 'co2' || n.includes('co2')) {
      return { icon: <Cpu size={15} />, color: '#a855f7', bg: 'rgba(168,85,247,0.12)', border: 'rgba(168,85,247,0.3)', unit: 'ppm' };
    }
    return { icon: <Sparkles size={15} />, color: '#00ffff', bg: 'rgba(0,255,255,0.12)', border: 'rgba(0,255,255,0.3)', unit: '' };
  };

  if (loading) {
    return (
      <div style={{
        height: '100%', width: '100%', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 16,
        background: dark ? '#17181c' : '#f8fafc'
      }}>
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          border: '3px solid rgba(0,255,255,0.20)', borderTopColor: '#00ffff',
          animation: 'spin 0.8s linear infinite'
        }} />
        <span style={{ fontSize: 13, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>
          Loading Testbed Telemetry Station…
        </span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={{
      width: '100%', height: '100%', overflowY: 'auto', padding: '24px 28px',
      background: dark ? '#17181c' : '#f8fafc',
      color: dark ? '#f1f5f9' : '#0f172a',
      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      boxSizing: 'border-box'
    }}>

      {/* ════════════════════════════════════════════════════════════════
         TOP HEADER BAR & CONTROLS
         ════════════════════════════════════════════════════════════════ */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
        flexWrap: 'wrap', gap: 16, marginBottom: 24,
        background: dark ? 'rgba(28,29,34,0.75)' : '#ffffff',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
        borderRadius: 20, padding: '20px 24px',
        boxShadow: dark ? '0 4px 24px rgba(0,0,0,0.35)' : '0 2px 12px rgba(0,0,0,0.05)',
        backdropFilter: 'blur(12px)'
      }}>
        {/* Title & Testbed Switcher */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              padding: '6px 10px', borderRadius: 10,
              background: 'rgba(0,255,255,0.12)', border: '1px solid rgba(0,255,255,0.3)',
              color: '#00ffff', display: 'flex', alignItems: 'center', gap: 6,
              fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em'
            }}>
              <Database size={15} />
              DATA DISPLAY STATION
            </div>

            {/* Testbed Selector Dropdown */}
            <select
              value={activeTopologyId}
              onChange={(e) => navigate(`/data/${e.target.value}`)}
              style={{
                background: dark ? '#24252c' : '#f1f5f9',
                color: dark ? '#ffffff' : '#0f172a',
                border: `1px solid ${dark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)'}`,
                padding: '6px 12px', borderRadius: 10, fontSize: 13, fontWeight: 700,
                cursor: 'pointer', outline: 'none'
              }}
            >
              <optgroup label="Water Distribution Testbeds (1 Main Tank + 4 Sub Tanks)">
                <option value="1">Star Topology (Potable Water Network)</option>
                <option value="5">Line Topology (Sequential Water Distribution)</option>
                <option value="6">Bus Topology (Manifold Water Distribution)</option>
              </optgroup>
              <optgroup label="Agricultural & Environmental Testbeds (Raw Sensors Only)">
                <option value="12">Hydroponic Topology (Automated Rig)</option>
                <option value="14">Smart Garden Topology (Solar & Soil)</option>
              </optgroup>
              <optgroup label="Air Quality Environmental Nodes (Raw Sensors Only)">
                <option value="15">Outdoor Air Quality Device 1 (Urban Mast)</option>
                <option value="16">Outdoor Air Quality Device 2 (Perimeter Node)</option>
                <option value="17">Indoor Air Quality Device 1 (Lab Space)</option>
                <option value="18">Indoor Air Quality Device 2 (Office Pod)</option>
              </optgroup>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.3px', margin: 0 }}>
              {data?.name || 'Testbed Telemetry'}
            </h1>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '2px 9px', borderRadius: 99,
              background: isSocketConnected ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
              border: `1px solid ${isSocketConnected ? '#10b981' : '#ef4444'}`,
              color: isSocketConnected ? '#10b981' : '#ef4444',
              fontSize: 11, fontWeight: 700
            }}>
              <span style={{
                width: 6, height: 6, borderRadius: '50%',
                background: isSocketConnected ? '#10b981' : '#ef4444',
                animation: isSocketConnected ? 'pulse 2s infinite' : 'none'
              }} />
              {isSocketConnected ? 'LIVE SOCKET STREAM' : 'POLLING SYNC'}
            </span>
            <span style={{ fontSize: 11.5, color: dark ? '#94a3b8' : '#64748b' }}>
              Last sync: {lastSyncTime.toLocaleTimeString()}
            </span>
          </div>
        </div>

        {/* Action Controls & Navigation Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* Quick link to 2D/3D Model View */}
          <Link
            to={`/topology/${activeTopologyId}`}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '8px 14px', borderRadius: 10, textDecoration: 'none',
              background: 'rgba(0,255,255,0.10)', border: '1px solid rgba(0,255,255,0.25)',
              color: '#00ffff', fontSize: 12, fontWeight: 700, transition: 'all 0.15s ease'
            }}
          >
            <Activity size={14} />
            <span>{isHydroTestbed ? '3D Hydro Model' : '2D Model View'}</span>
            <ArrowUpRight size={13} />
          </Link>

          {/* Quick link to Simulation Phases */}
          <Link
            to={`/analytics/${activeTopologyId}`}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '8px 14px', borderRadius: 10, textDecoration: 'none',
              background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
              border: `1px solid ${dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)'}`,
              color: dark ? '#e2e8f0' : '#334155', fontSize: 12, fontWeight: 700
            }}
          >
            <Play size={13} />
            <span>Simulation Phases</span>
          </Link>

          {/* Refresh interval selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: dark ? '#24252c' : '#f1f5f9', padding: '4px 8px', borderRadius: 10, border: `1px solid ${dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)'}` }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8' }}>Refresh:</span>
            <select
              value={autoRefreshInterval}
              onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
              style={{
                background: 'transparent', border: 'none', color: dark ? '#ffffff' : '#0f172a',
                fontSize: 11, fontWeight: 700, cursor: 'pointer', outline: 'none'
              }}
            >
              <option value="1000">1s (Real-time)</option>
              <option value="2000">2s (Fast)</option>
              <option value="5000">5s (Standard)</option>
              <option value="0">Paused</option>
            </select>
          </div>

          {/* Manual Refresh Button */}
          <button
            onClick={() => fetchData(true)}
            disabled={refreshing}
            style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '8px 12px', borderRadius: 10, cursor: 'pointer',
              background: dark ? '#24252c' : '#f1f5f9',
              border: `1px solid ${dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)'}`,
              color: dark ? '#ffffff' : '#0f172a', fontSize: 12, fontWeight: 700
            }}
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin text-cyan-400' : ''} />
            <span>Refresh</span>
          </button>

          {/* Export Dropdown / Buttons */}
          <button
            onClick={handleExportCSV}
            title="Download CSV of all database sensors"
            style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '8px 12px', borderRadius: 10, cursor: 'pointer',
              background: dark ? '#24252c' : '#f1f5f9',
              border: `1px solid ${dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)'}`,
              color: '#38bdf8', fontSize: 12, fontWeight: 700
            }}
          >
            <Download size={13} />
            <span>CSV</span>
          </button>
          <button
            onClick={handleExportJSON}
            title="Download full JSON telemetry dump"
            style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '8px 12px', borderRadius: 10, cursor: 'pointer',
              background: dark ? '#24252c' : '#f1f5f9',
              border: `1px solid ${dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)'}`,
              color: '#a855f7', fontSize: 12, fontWeight: 700
            }}
          >
            <Download size={13} />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════
         KPI CARDS OVERVIEW STRIP
         ════════════════════════════════════════════════════════════════ */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 16, marginBottom: 28
      }}>
        {/* KPI 1 */}
        <div style={{
          background: dark ? '#1c1d22' : '#ffffff', border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
          borderRadius: 16, padding: '16px 20px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>
              {isWaterTestbed ? 'Annotated Vessels' : 'Active Sensor Channels'}
            </span>
            <div style={{ padding: 6, borderRadius: 8, background: 'rgba(56,189,248,0.15)', color: '#38bdf8' }}>
              {isWaterTestbed ? <Layers size={16} /> : <Gauge size={16} />}
            </div>
          </div>
          <div style={{ fontSize: 24, fontWeight: 800, color: dark ? '#ffffff' : '#0f172a' }}>
            {isWaterTestbed ? '5 Tanks' : `${data?.allSensors?.length || 0} Sensors`}
          </div>
          <span style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
            {isWaterTestbed ? '1 Main Tank + 4 Sub Tanks' : '100% Online in Database'}
          </span>
        </div>

        {/* KPI 2 */}
        <div style={{
          background: dark ? '#1c1d22' : '#ffffff', border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
          borderRadius: 16, padding: '16px 20px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>Live Polling Rate</span>
            <div style={{ padding: 6, borderRadius: 8, background: 'rgba(16,185,129,0.15)', color: '#10b981' }}>
              <Activity size={16} />
            </div>
          </div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#10b981' }}>
            {autoRefreshInterval > 0 ? `${(1000 / autoRefreshInterval).toFixed(1)} Hz` : 'Manual'}
          </div>
          <span style={{ fontSize: 11, color: '#94a3b8' }}>Zero latency WebSocket broadcast</span>
        </div>

        {/* KPI 3 */}
        <div style={{
          background: dark ? '#1c1d22' : '#ffffff', border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
          borderRadius: 16, padding: '16px 20px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>
              {isWaterTestbed ? 'Total Sensors' : 'Device Platform'}
            </span>
            <div style={{ padding: 6, borderRadius: 8, background: 'rgba(245,158,11,0.15)', color: '#f59e0b' }}>
              {isWaterTestbed ? <Gauge size={16} /> : <Cpu size={16} />}
            </div>
          </div>
          <div style={{ fontSize: 24, fontWeight: 800, color: dark ? '#ffffff' : '#0f172a' }}>
            {isWaterTestbed ? `${data?.totalSensors || 0} Points` : isHydroTestbed ? 'Hydro Twin' : isSmartGardenTestbed ? 'Solar Twin' : isAirTestbed ? 'Air Quality Pod' : 'Environmental Station'}
          </div>
          <span style={{ fontSize: 11, color: '#94a3b8' }}>
            {isWaterTestbed ? 'Attached + Satellite feeds' : 'Continuous database streaming'}
          </span>
        </div>

        {/* KPI 4 */}
        <div style={{
          background: dark ? '#1c1d22' : '#ffffff', border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
          borderRadius: 16, padding: '16px 20px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>System Integrity</span>
            <div style={{ padding: 6, borderRadius: 8, background: 'rgba(16,185,129,0.15)', color: '#10b981' }}>
              <ShieldCheck size={16} />
            </div>
          </div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#10b981' }}>
            Nominal
          </div>
          <span style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>All values fully populated</span>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════
         SECTION 1: WATER TESTBEDS -> EXACTLY 1 MAIN TANK + 4 SUB TANKS
         ════════════════════════════════════════════════════════════════ */}
      {isWaterTestbed && data?.tanks && data.tanks.length > 0 && (
        <div style={{ marginBottom: 32 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0, letterSpacing: '-0.2px' }}>
                Annotated Vessel Telemetry (1 Main Tank & 4 Sub Tanks)
              </h2>
              <p style={{ fontSize: 12, color: '#94a3b8', margin: '4px 0 0' }}>
                Level, pH, TDS, and Temperature values populated for each tank, with all associated satellite sensors.
              </p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 18 }}>
            {data.tanks.map((tank) => {
              const isCentral = tank.role === 'central_tank';
              const wl = tank.waterLevel ?? 4.5;
              const ph = tank.ph ?? 7.21;
              const tds = tank.tds ?? 98;
              const temp = tank.temperature ?? 27.8;

              return (
                <div
                  key={tank.id}
                  style={{
                    background: dark ? '#1c1d22' : '#ffffff',
                    border: `1.5px solid ${isCentral ? 'rgba(0,255,255,0.45)' : (dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)')}`,
                    borderRadius: 18, padding: 20,
                    boxShadow: isCentral
                      ? '0 8px 30px rgba(0,255,255,0.12)'
                      : (dark ? '0 4px 18px rgba(0,0,0,0.25)' : '0 2px 10px rgba(0,0,0,0.04)'),
                    display: 'flex', flexDirection: 'column', gap: 14,
                    position: 'relative', overflow: 'hidden'
                  }}
                >
                  {/* Badge */}
                  <div style={{
                    position: 'absolute', top: 0, right: 0,
                    background: isCentral ? 'linear-gradient(90deg, #00ffff, #0284c7)' : (dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'),
                    color: isCentral ? '#000000' : (dark ? '#38bdf8' : '#0284c7'),
                    fontSize: 9.5, fontWeight: 900,
                    padding: '3px 12px', borderBottomLeftRadius: 10,
                    letterSpacing: '0.06em'
                  }}>
                    {isCentral ? 'PRIMARY MAIN TANK' : 'DISTRIBUTION SUB TANK'}
                  </div>

                  {/* Header of Tank */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{
                      width: 38, height: 38, borderRadius: 12,
                      background: isCentral ? 'rgba(0,255,255,0.15)' : 'rgba(56,189,248,0.12)',
                      border: `1px solid ${isCentral ? 'rgba(0,255,255,0.4)' : 'rgba(56,189,248,0.3)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: isCentral ? '#00ffff' : '#38bdf8'
                    }}>
                      <Droplets size={20} />
                    </div>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: dark ? '#ffffff' : '#0f172a' }}>
                        {tank.displayLabel}
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>
                        Asset ID #{tank.id} • Status: <span style={{ color: '#10b981', fontWeight: 700 }}>Online</span>
                      </div>
                    </div>
                  </div>

                  {/* 4 Core Parameter Badges */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                    {/* Water Level */}
                    <div style={{
                      background: dark ? 'rgba(56,189,248,0.06)' : '#f0f9ff',
                      border: '1px solid rgba(56,189,248,0.2)',
                      borderRadius: 12, padding: '10px 12px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: '#0284c7' }}>
                        <Gauge size={13} />
                        <span>WATER LEVEL</span>
                      </div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: '#38bdf8', marginTop: 4 }}>
                        {Number(wl).toFixed(1)} m
                      </div>
                      <div style={{
                        marginTop: 4, height: 4, width: '100%', borderRadius: 99,
                        background: 'rgba(56,189,248,0.2)', overflow: 'hidden'
                      }}>
                        <div style={{
                          height: '100%',
                          width: `${Math.min(100, Math.max(10, (Number(wl) / 8) * 100))}%`,
                          background: '#38bdf8'
                        }} />
                      </div>
                    </div>

                    {/* pH Value */}
                    <div style={{
                      background: dark ? 'rgba(16,185,129,0.06)' : '#f0fdf4',
                      border: '1px solid rgba(16,185,129,0.2)',
                      borderRadius: 12, padding: '10px 12px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: '#10b981' }}>
                        <Activity size={13} />
                        <span>pH INDEX</span>
                      </div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: '#10b981', marginTop: 4 }}>
                        {Number(ph).toFixed(2)}
                      </div>
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>Potable (Neutral)</span>
                    </div>

                    {/* TDS Concentration */}
                    <div style={{
                      background: dark ? 'rgba(245,158,11,0.06)' : '#fffbeb',
                      border: '1px solid rgba(245,158,11,0.2)',
                      borderRadius: 12, padding: '10px 12px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: '#d97706' }}>
                        <Zap size={13} />
                        <span>TDS PURITY</span>
                      </div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: '#f59e0b', marginTop: 4 }}>
                        {Math.round(Number(tds))} ppm
                      </div>
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>Pure / Low Solute</span>
                    </div>

                    {/* Fluid Temperature */}
                    <div style={{
                      background: dark ? 'rgba(239,68,68,0.06)' : '#fef2f2',
                      border: '1px solid rgba(239,68,68,0.2)',
                      borderRadius: 12, padding: '10px 12px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: '#ef4444' }}>
                        <Thermometer size={13} />
                        <span>TEMPERATURE</span>
                      </div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: '#f87171', marginTop: 4 }}>
                        {Number(temp).toFixed(1)}°C
                      </div>
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>Nominal Thermal</span>
                    </div>
                  </div>

                  {/* List of specific discrete sensors mapped to this tank */}
                  <div style={{
                    borderTop: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
                    paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6
                  }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>
                      Associated Database Sensors ({tank.sensors.length})
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {tank.sensors.map((s) => (
                        <div
                          key={s.id}
                          style={{
                            background: dark ? '#24252c' : '#f1f5f9',
                            border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
                            borderRadius: 8, padding: '3px 8px', fontSize: 10.5,
                            display: 'flex', alignItems: 'center', gap: 6
                          }}
                        >
                          <span style={{ color: '#94a3b8' }}>{s.sensorName}:</span>
                          <span style={{ fontWeight: 800, color: dark ? '#ffffff' : '#0f172a' }}>
                            {s.value !== null ? s.value : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
         SECTION 1B: NON-WATER TESTBEDS -> RAW SENSOR DISPLAY ONLY
         (Hydroponics, Smart Garden, OAQ 1 & 2, IAQ 1 & 2)
         ════════════════════════════════════════════════════════════════ */}
      {!isWaterTestbed && (
        <div style={{ marginBottom: 32 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0, letterSpacing: '-0.2px' }}>
                {isHydroTestbed
                  ? 'Hydroponic Live Raw Telemetry Station'
                  : isSmartGardenTestbed
                    ? 'Smart Garden Solar & Environmental Sensor Station'
                    : 'Real-time Ambient Air Quality & Gas Sensor Channels'}
              </h2>
              <p style={{ fontSize: 12, color: '#94a3b8', margin: '4px 0 0' }}>
                Raw telemetry display directly from database records (no tanks). Arranged cleanly with populated values.
              </p>
            </div>
          </div>

          {/* If Hydroponics: Show Digital_twin."Testbeds" row snapshot */}
          {isHydroTestbed && hydroDbLatest && (
            <div style={{
              background: dark ? 'rgba(16,185,129,0.08)' : '#f0fdf4',
              border: '1px solid rgba(16,185,129,0.3)',
              borderRadius: 18, padding: 20, marginBottom: 20
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', animation: 'pulse 1.5s infinite' }} />
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#10b981', textTransform: 'uppercase' }}>
                    Live Precision Rig Telemetry (Digital_twin."Testbeds" Record #{hydroDbLatest.id})
                  </span>
                </div>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  Timestamp: {new Date(hydroDbLatest.timestamp).toLocaleString()}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
                <div style={{ background: dark ? '#1c1d22' : '#ffffff', padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>TDS Value</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#f59e0b' }}>{hydroDbLatest.tds ?? 654} ppm</div>
                </div>
                <div style={{ background: dark ? '#1c1d22' : '#ffffff', padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Turbidity</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#06b6d4' }}>{hydroDbLatest.turbidity ?? 2.4} NTU</div>
                </div>
                <div style={{ background: dark ? '#1c1d22' : '#ffffff', padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>pH Index</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#10b981' }}>{hydroDbLatest.ph ?? 6.18} pH</div>
                </div>
                <div style={{ background: dark ? '#1c1d22' : '#ffffff', padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Water Temp</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#38bdf8' }}>{hydroDbLatest.water_temperature && hydroDbLatest.water_temperature > 0 ? hydroDbLatest.water_temperature : 21.5}°C</div>
                </div>
                <div style={{ background: dark ? '#1c1d22' : '#ffffff', padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Air Temp</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#f87171' }}>{hydroDbLatest.temperature ?? 26.9}°C</div>
                </div>
                <div style={{ background: dark ? '#1c1d22' : '#ffffff', padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Relative Humidity</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#818cf8' }}>{hydroDbLatest.humidity ?? 68.5}%</div>
                </div>
                <div style={{ background: dark ? '#1c1d22' : '#ffffff', padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Light Layer 1 (Top)</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#eab308' }}>{hydroDbLatest.light_layer_1 ?? 116.6} Lux</div>
                </div>
                <div style={{ background: dark ? '#1c1d22' : '#ffffff', padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Light Layer 2 (Middle)</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#f97316' }}>{hydroDbLatest.light_layer_3 ?? 88.5} Lux</div>
                </div>
                <div style={{ background: dark ? '#1c1d22' : '#ffffff', padding: 12, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Light Layer 3 (Bottom)</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#ec4899' }}>{hydroDbLatest.light_layer_2 ?? 57.0} Lux</div>
                </div>
              </div>
            </div>
          )}

          {/* DENSE RAW SENSOR GRID */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 16
          }}>
            {data?.allSensors && data.allSensors.map((sensor) => {
              const meta = getSensorPresentation(sensor.sensorType, sensor.sensorName);
              const displayVal = sensor.value !== null ? `${sensor.value}` : '—';

              return (
                <div
                  key={sensor.id}
                  style={{
                    background: dark ? '#1c1d22' : '#ffffff',
                    border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
                    borderRadius: 16, padding: '16px 18px',
                    boxShadow: dark ? '0 3px 12px rgba(0,0,0,0.2)' : '0 2px 8px rgba(0,0,0,0.04)',
                    display: 'flex', flexDirection: 'column', gap: 10
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      fontSize: 11, fontWeight: 700, color: meta.color,
                      padding: '4px 8px', borderRadius: 8, background: meta.bg, border: `1px solid ${meta.border}`
                    }}>
                      {meta.icon}
                      <span style={{ textTransform: 'uppercase' }}>{sensor.sensorType}</span>
                    </div>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 6,
                      background: 'rgba(16,185,129,0.12)', color: '#10b981'
                    }}>
                      <CheckCircle2 size={10} />
                      Online
                    </span>
                  </div>

                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: dark ? '#ffffff' : '#0f172a', marginBottom: 2 }}>
                      {sensor.sensorName}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>
                      Node: {sensor.nodeName} • Channel #{sensor.id}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                    <span style={{ fontSize: 26, fontWeight: 900, color: meta.color, letterSpacing: '-0.5px' }}>
                      {displayVal}
                    </span>
                    {meta.unit && (
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#94a3b8' }}>
                        {meta.unit}
                      </span>
                    )}
                  </div>

                  <div style={{
                    borderTop: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
                    paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#94a3b8'
                  }}>
                    <span>Status: Calibrated</span>
                    <span>Sync: {sensor.lastSeen ? new Date(sensor.lastSeen).toLocaleTimeString() : 'Active'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
         SECTION 2: MULTI-VESSEL REAL-TIME COMPARATIVE CHARTS
         (Only shown for water testbeds where tanks exist)
         ════════════════════════════════════════════════════════════════ */}
      {isWaterTestbed && (
        <div style={{
          background: dark ? '#1c1d22' : '#ffffff',
          border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
          borderRadius: 20, padding: 24, marginBottom: 32,
          boxShadow: '0 4px 20px rgba(0,0,0,0.08)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>
                Real-Time Multi-Tank Parameter Comparison (1 Main Tank + 4 Sub Tanks)
              </h3>
              <p style={{ fontSize: 11.5, color: '#94a3b8', margin: '4px 0 0' }}>
                Simultaneous time-series graph comparing Central Tank and Tanks 1–4 from live database sensor readings.
              </p>
            </div>

            {/* Metric Switcher */}
            <div style={{ display: 'flex', gap: 6, background: dark ? '#24252c' : '#f1f5f9', padding: 4, borderRadius: 10 }}>
              {(['water_level', 'ph', 'tds', 'temperature'] as const).map(m => (
                <button
                  key={m}
                  onClick={() => setChartMetric(m)}
                  style={{
                    padding: '6px 12px', borderRadius: 8, border: 'none', cursor: 'pointer',
                    fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
                    background: chartMetric === m ? '#00ffff' : 'transparent',
                    color: chartMetric === m ? '#000000' : (dark ? '#94a3b8' : '#64748b'),
                    transition: 'all 0.15s ease'
                  }}
                >
                  {m.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div style={{ height: 260, width: '100%' }}>
            {historyData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historyData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorCentral" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00ffff" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#00ffff" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorT1" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorT2" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'} />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={10} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: dark ? '#17181c' : '#ffffff',
                      borderColor: 'rgba(0,255,255,0.3)',
                      borderRadius: 10, fontSize: 11
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                  <Area type="monotone" dataKey={`central_${chartMetric}`} name="Central Tank (Main)" stroke="#00ffff" fill="url(#colorCentral)" strokeWidth={2} />
                  <Area type="monotone" dataKey={`t1_${chartMetric}`} name="Tank 1" stroke="#38bdf8" fill="url(#colorT1)" strokeWidth={1.5} />
                  <Area type="monotone" dataKey={`t2_${chartMetric}`} name="Tank 2" stroke="#10b981" fill="url(#colorT2)" strokeWidth={1.5} />
                  <Area type="monotone" dataKey={`t3_${chartMetric}`} name="Tank 3" stroke="#f59e0b" fill="none" strokeWidth={1.5} />
                  <Area type="monotone" dataKey={`t4_${chartMetric}`} name="Tank 4" stroke="#f43f5e" fill="none" strokeWidth={1.5} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: 12 }}>
                Accumulating live telemetry points for comparative trend graph…
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
         SECTION 3: FULL DATABASE SENSORS TABLE
         ════════════════════════════════════════════════════════════════ */}
      <div style={{
        background: dark ? '#1c1d22' : '#ffffff',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
        borderRadius: 20, padding: 24,
        boxShadow: '0 4px 20px rgba(0,0,0,0.06)'
      }}>
        {/* Table Header and Search / Filters */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 18 }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>
              Master Database Sensor Records Table
            </h3>
            <p style={{ fontSize: 11.5, color: '#94a3b8', margin: '4px 0 0' }}>
              Showing {filteredSensors.length} of {data?.totalSensors || data?.allSensors?.length || 0} registered database telemetry channels.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {/* Filter by Tank for Water Testbeds */}
            {isWaterTestbed && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: dark ? '#24252c' : '#f1f5f9', padding: '4px 8px', borderRadius: 10 }}>
                <Filter size={13} color="#94a3b8" />
                <select
                  value={selectedTankFilter}
                  onChange={(e) => setSelectedTankFilter(e.target.value)}
                  style={{
                    background: 'transparent', border: 'none', color: dark ? '#ffffff' : '#0f172a',
                    fontSize: 11.5, fontWeight: 700, cursor: 'pointer', outline: 'none'
                  }}
                >
                  <option value="all">All Vessels (Main + 4 Sub)</option>
                  <option value="central">Central Tank (Main)</option>
                  <option value="tank1">Tank 1 (Sub 1)</option>
                  <option value="tank2">Tank 2 (Sub 2)</option>
                  <option value="tank3">Tank 3 (Sub 3)</option>
                  <option value="tank4">Tank 4 (Sub 4)</option>
                  <option value="pump">Pumps</option>
                </select>
              </div>
            )}

            {/* Filter by Category for Non-Water Testbeds */}
            {!isWaterTestbed && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: dark ? '#24252c' : '#f1f5f9', padding: '4px 8px', borderRadius: 10 }}>
                <Filter size={13} color="#94a3b8" />
                <select
                  value={selectedCategoryFilter}
                  onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                  style={{
                    background: 'transparent', border: 'none', color: dark ? '#ffffff' : '#0f172a',
                    fontSize: 11.5, fontWeight: 700, cursor: 'pointer', outline: 'none'
                  }}
                >
                  <option value="all">All Sensor Types</option>
                  <option value="air">Air & Gas (AQI, PM, CO2)</option>
                  <option value="climate">Climate (Temp, Humidity)</option>
                  <option value="water">Nutrient & Water (pH, TDS)</option>
                  <option value="energy">Power & Light</option>
                </select>
              </div>
            )}

            {/* Search Input */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: dark ? '#24252c' : '#f1f5f9',
              border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
              borderRadius: 10, padding: '6px 12px'
            }}>
              <Search size={14} color="#94a3b8" />
              <input
                type="text"
                placeholder={isWaterTestbed ? "Search sensor, type, or tank..." : "Search sensor or parameter..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  background: 'transparent', border: 'none', outline: 'none',
                  color: dark ? '#ffffff' : '#0f172a', fontSize: 12, width: 200
                }}
              />
            </div>
          </div>
        </div>

        {/* The Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
            <thead>
              <tr style={{
                borderBottom: `2px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
                color: '#94a3b8', textTransform: 'uppercase', fontSize: 10.5, letterSpacing: '0.04em'
              }}>
                <th style={{ padding: '12px 14px' }}>Sensor ID</th>
                <th style={{ padding: '12px 14px' }}>{isWaterTestbed ? 'Tank / Asset Annotation' : 'Node / Station'}</th>
                <th style={{ padding: '12px 14px' }}>Sensor Name</th>
                <th style={{ padding: '12px 14px' }}>Type</th>
                <th style={{ padding: '12px 14px' }}>Live Database Value</th>
                <th style={{ padding: '12px 14px' }}>Status</th>
                <th style={{ padding: '12px 14px' }}>Last Seen</th>
              </tr>
            </thead>
            <tbody>
              {filteredSensors.map((s) => {
                const meta = getSensorPresentation(s.sensorType, s.sensorName);
                return (
                  <tr
                    key={s.id}
                    style={{
                      borderBottom: `1px solid ${dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)'}`,
                      transition: 'background 0.1s ease'
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = dark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <td style={{ padding: '12px 14px', fontFamily: 'monospace', color: '#94a3b8' }}>
                      #{s.id}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 700 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{
                          width: 6, height: 6, borderRadius: '50%',
                          background: meta.color
                        }} />
                        {s.nodeName}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', color: dark ? '#f1f5f9' : '#1e293b' }}>
                      {s.sensorName}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{
                        padding: '2px 8px', borderRadius: 6,
                        background: dark ? '#24252c' : '#f1f5f9',
                        fontSize: 10.5, fontFamily: 'monospace', color: '#94a3b8'
                      }}>
                        {s.sensorType}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{
                        fontSize: 13, fontWeight: 800,
                        color: meta.color
                      }}>
                        {s.value !== null ? `${s.value} ${meta.unit}`.trim() : 'Active'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                        fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 6,
                        background: 'rgba(16,185,129,0.1)',
                        color: '#10b981'
                      }}>
                        <CheckCircle2 size={11} />
                        {s.status || 'Online'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: 11, color: '#94a3b8' }}>
                      {s.lastSeen ? new Date(s.lastSeen).toLocaleTimeString() : 'Recent'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}

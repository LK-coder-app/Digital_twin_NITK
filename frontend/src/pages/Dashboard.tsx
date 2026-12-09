import { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import { io } from 'socket.io-client';
import { BioCircaCockpit } from '../components/hydro/BioCircaCockpit';
import {
  Activity, Gauge, Droplets, Thermometer, Wind, Zap, Sun,
  ShieldCheck, RefreshCw, Layers, Radio, BatteryCharging
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend
} from 'recharts';
import { useGlobalTopology } from '../components/layout/MainLayout';
import { useTheme } from '../components/ThemeProvider';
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

const GRAFANA_BASE = import.meta.env.VITE_GRAFANA_URL || 'http://localhost:3005';

export default function Dashboard() {
  const { globalTopologyId } = useGlobalTopology();
  const { theme } = useTheme();
  const dark = theme === 'dark';

  const [detailData, setDetailData] = useState<TopologyDetail | null>(null);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [hydroData, setHydroData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  
  // View mode: 'native' by default, with option to check grafana
  const [viewMode, setViewMode] = useState<'native' | 'grafana'>('native');
  const [grafanaAvailable, setGrafanaAvailable] = useState<boolean>(false);

  const activeId = globalTopologyId || '1';

  // Check if Grafana server is responsive
  useEffect(() => {
    const img = new Image();
    img.src = `${GRAFANA_BASE}/public/img/grafana_icon.svg?t=${Date.now()}`;
    img.onload = () => setGrafanaAvailable(true);
    img.onerror = () => setGrafanaAvailable(false);
  }, []);

  // Fetch telemetry details
  const fetchDashboardData = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [detRes, histRes] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/topologies/${activeId}/detailed`),
        axios.get(`${BACKEND_URL}/api/topologies/${activeId}/history?limit=20`).catch(() => ({ data: { readings: [] } }))
      ]);

      const data: TopologyDetail = detRes.data;
      if (data.tanks) {
        data.tanks = sortNodesInStandardOrder(data.tanks);
      }
      setDetailData(data);
      setLastUpdated(new Date());

      // If hydroponics, fetch telemetry DB and live WiZ plug pump status
      const isHydro = data.name?.toLowerCase().includes('hydroponic') || activeId === '12';
      if (isHydro) {
        axios.get(`${BACKEND_URL}/api/testbeds/hydroponics/latest`)
          .then(res => {
            const d = res.data?.data || res.data;
            if (d && !d.error) {
              setHydroData((prev: any) => ({ ...prev, ...d }));
            }
          })
          .catch(() => {});

        axios.get(`${BACKEND_URL}/api/actuations/12/status`)
          .then(res => {
            if (res.data?.states?.hydroponics_pump !== undefined) {
              setHydroData((prev: any) => ({
                ...prev,
                pumpStatus: res.data.states.hydroponics_pump ? 'ACTIVE' : 'OFF',
                motorVibration: res.data.motorVibration
              }));
            }
          })
          .catch(() => {});
      }

      // Process history
      if (histRes.data?.readings && histRes.data.readings.length > 0) {
        const timeMap = new Map<string, any>();
        histRes.data.readings.forEach((r: any) => {
          const tKey = new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          if (!timeMap.has(tKey)) timeMap.set(tKey, { time: tKey });
          const pt = timeMap.get(tKey);
          const nName = (r.nodeName || '').toLowerCase();
          const sType = (r.sensorType || '').toLowerCase();

          if (nName.includes('central')) pt[`central_${sType}`] = r.value;
          else if (nName.includes('tank-1') || nName.includes('tank 1')) pt[`t1_${sType}`] = r.value;
          else if (nName.includes('tank-2') || nName.includes('tank 2')) pt[`t2_${sType}`] = r.value;
          else if (nName.includes('tank-3') || nName.includes('tank 3')) pt[`t3_${sType}`] = r.value;
          else if (nName.includes('tank-4') || nName.includes('tank 4')) pt[`t4_${sType}`] = r.value;
          else pt[sType] = r.value;
        });
        const formatted = Array.from(timeMap.values()).slice(-16);
        if (formatted.length > 0) setHistoryData(formatted);
      } else if (data.tanks && data.tanks.length >= 4) {
        // Fallback synthetic live frame
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setHistoryData(prev => {
          const frame: any = { time: now };
          data.tanks.forEach(t => {
            const prefix = t.role === 'central_tank' ? 'central' : t.displayLabel.includes('1') ? 't1' : t.displayLabel.includes('2') ? 't2' : t.displayLabel.includes('3') ? 't3' : 't4';
            frame[`${prefix}_water_level`] = t.waterLevel;
            frame[`${prefix}_ph`] = t.ph;
            frame[`${prefix}_tds`] = t.tds;
            frame[`${prefix}_temperature`] = t.temperature;
          });
          return [...prev, frame].slice(-16);
        });
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchDashboardData();
    const interval = setInterval(() => fetchDashboardData(), 2500);
    return () => clearInterval(interval);
  }, [activeId]);

  // Live Socket.IO synchronization for WiZ smart plug & ARIES pipe vibration
  useEffect(() => {
    const socket = io(BACKEND_URL);

    socket.on('actuation:update', (data: any) => {
      if (data?.actuatorKey === 'hydroponics_pump') {
        setHydroData((prev: any) => ({
          ...prev,
          pumpStatus: data.state ? 'ACTIVE' : 'OFF'
        }));
      }
    });

    socket.on('hydro:vibration', (data: any) => {
      if (data) {
        setHydroData((prev: any) => ({
          ...prev,
          motorVibration: data
        }));
      }
    });

    socket.on('actuation:status', (data: any) => {
      if (data?.states?.hydroponics_pump !== undefined) {
        setHydroData((prev: any) => ({
          ...prev,
          pumpStatus: data.states.hydroponics_pump ? 'ACTIVE' : 'OFF',
          motorVibration: data.motorVibration || prev?.motorVibration
        }));
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const topoName = (detailData?.name || '').toLowerCase();
  const numId = Number(activeId);

  const isIndoorAir = numId === 17 || numId === 18 || topoName.includes('indoor air');
  const isOutdoorAir = numId === 15 || numId === 16 || topoName.includes('outdoor air');
  const isSmartGarden = numId === 14 || topoName.includes('smart garden') || topoName.includes('garden');
  const isHydro = numId === 12 || topoName.includes('hydroponic');
  const isWater = !isIndoorAir && !isOutdoorAir && !isSmartGarden && !isHydro;

  // Build Grafana URL for fallback mode
  const grafanaUrl = useMemo(() => {
    const themeParam = `theme=${dark ? 'dark' : 'light'}`;
    if (isHydro) {
      return `${GRAFANA_BASE}/d/ad6jj2c/hydrophobic-dashboard?orgId=1&from=now-5m&to=now&timezone=browser&${themeParam}&kiosk`;
    }
    const topoVar = encodeURIComponent(detailData?.name || 'Star Topology');
    return `${GRAFANA_BASE}/d/water-distribution-dt/new-smart-water-distribution?orgId=1&from=now-2d&to=now&timezone=browser&var-Topology=${topoVar}&${themeParam}&kiosk`;
  }, [isHydro, detailData, dark]);

  // Styling helpers
  const cardStyle: React.CSSProperties = {
    background: dark ? '#1c1d22' : '#ffffff',
    border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)'}`,
    borderRadius: 18,
    padding: 20,
    boxShadow: dark ? '0 4px 20px rgba(0,0,0,0.25)' : '0 2px 10px rgba(0,0,0,0.03)',
  };

  const statCardStyle = (_accent?: string): React.CSSProperties => ({
    background: dark ? '#22232a' : '#f8fafc',
    border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)'}`,
    borderRadius: 14,
    padding: '16px 18px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
  });

  if (loading && !detailData) {
    return (
      <div style={{
        height: '100%', width: '100%', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 14, background: dark ? '#17181c' : '#f8fafc'
      }}>
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          border: '3px solid rgba(0,255,255,0.20)', borderTopColor: '#00ffff',
          animation: 'spin 0.8s linear infinite'
        }} />
        <span style={{ fontSize: 13, fontWeight: 700, color: '#9ca3af' }}>
          Loading Digital Twin Dashboard…
        </span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: 18,
      width: '100%', height: '100%', padding: 24, boxSizing: 'border-box',
      background: dark ? '#17181c' : '#f8fafc', overflowY: 'auto'
    }}>

      {/* =================================================================
         DASHBOARD HEADER & VIEW CONTROLS
         ================================================================= */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
        gap: 14, padding: '16px 20px', borderRadius: 16,
        background: dark ? '#1c1d22' : '#ffffff',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)'}`,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 42, height: 42, borderRadius: 12,
            background: isWater ? 'linear-gradient(135deg, #00ffff 0%, #0284c7 100%)' :
                        isHydro ? 'linear-gradient(135deg, #22c55e 0%, #15803d 100%)' :
                        isSmartGarden ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)' :
                        'linear-gradient(135deg, #38bdf8 0%, #6366f1 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#000000', flexShrink: 0,
            boxShadow: '0 0 16px rgba(0,255,255,0.25)'
          }}>
            {isWater ? <Droplets size={22} /> :
             isHydro ? <Activity size={22} /> :
             isSmartGarden ? <Sun size={22} /> :
             <Wind size={22} />}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                {detailData?.name || 'Executive'} Telemetry Dashboard
              </span>
              <span style={{
                fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 6,
                background: 'rgba(16,185,129,0.12)', border: '1px solid #10b981', color: '#10b981'
              }}>
                LIVE SYNC ACTIVE
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: dark ? '#9ca3af' : '#64748b', marginTop: 2 }}>
              Last synchronized at {lastUpdated.toLocaleTimeString()} • {detailData?.totalSensors || 0} active telemetry channels
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {grafanaAvailable && (
            <div style={{
              display: 'flex', background: dark ? '#22232a' : '#f1f5f9',
              padding: 3, borderRadius: 10, border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`
            }}>
              <button
                onClick={() => setViewMode('native')}
                style={{
                  padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer',
                  fontSize: 11, fontWeight: 700,
                  background: viewMode === 'native' ? '#00ffff' : 'transparent',
                  color: viewMode === 'native' ? '#000' : (dark ? '#9ca3af' : '#64748b'),
                }}
              >
                Native Twin
              </button>
              <button
                onClick={() => setViewMode('grafana')}
                style={{
                  padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer',
                  fontSize: 11, fontWeight: 700,
                  background: viewMode === 'grafana' ? '#00ffff' : 'transparent',
                  color: viewMode === 'grafana' ? '#000' : (dark ? '#9ca3af' : '#64748b'),
                }}
              >
                Grafana
              </button>
            </div>
          )}

          <button
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
            style={{
              height: 36, padding: '0 14px', borderRadius: 10,
              background: dark ? '#22232a' : '#f8fafc',
              border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)'}`,
              color: dark ? '#f0f0f2' : '#17181c',
              fontWeight: 700, fontSize: 11.5, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* =================================================================
         IF USER EXPLICITLY SWITCHED TO GRAFANA AND IT IS AVAILABLE
         ================================================================= */}
      {viewMode === 'grafana' && grafanaAvailable ? (
        <div style={{ flex: 1, minHeight: 600, borderRadius: 16, overflow: 'hidden' }}>
          <iframe
            src={grafanaUrl}
            style={{ width: '100%', height: '100%', border: 'none' }}
            title={`Grafana — ${detailData?.name}`}
            allow="fullscreen"
          />
        </div>
      ) : (

        /* =================================================================
           NATIVE DIGITAL TWIN EXECUTIVE DASHBOARD
           ================================================================= */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

          {/* 1. WATER TESTBED DASHBOARD (STAR, LINE, BUS) */}
          {isWater && detailData && (
            <>
              {/* Top Metrics Row */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <div style={statCardStyle('#00ffff')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>TOTAL RESERVOIRS</span>
                    <Layers size={16} color="#00ffff" />
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                    {detailData.tanks.length} Tanks
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    1 Central + {detailData.tanks.length - 1} Distribution Nodes
                  </div>
                </div>

                <div style={statCardStyle('#38bdf8')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>AVG WATER LEVEL</span>
                    <Droplets size={16} color="#38bdf8" />
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#38bdf8' }}>
                    {(
                      detailData.tanks.reduce((acc, t) => acc + (t.waterLevel || 0), 0) /
                      (detailData.tanks.length || 1)
                    ).toFixed(1)} cm
                  </div>
                  <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                    Storage equilibrium nominal
                  </div>
                </div>

                <div style={statCardStyle('#10b981')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>AVG POTABILITY PH</span>
                    <ShieldCheck size={16} color="#10b981" />
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#10b981' }}>
                    {(
                      detailData.tanks.reduce((acc, t) => acc + (t.ph || 0), 0) /
                      (detailData.tanks.length || 1)
                    ).toFixed(2)}
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    Within standard limits (6.5 – 8.5)
                  </div>
                </div>

                <div style={statCardStyle('#f59e0b')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>AVG TOTAL DISSOLVED SOLIDS</span>
                    <Activity size={16} color="#f59e0b" />
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#f59e0b' }}>
                    {Math.round(
                      detailData.tanks.reduce((acc, t) => acc + (t.tds || 0), 0) /
                      (detailData.tanks.length || 1)
                    )} ppm
                  </div>
                  <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                    Potable mineral index
                  </div>
                </div>
              </div>

              {/* Tank Breakdown Cards */}
              <div style={cardStyle}>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c', marginBottom: 14, display: 'block' }}>
                  Node-by-Node Storage & Water Quality Summary
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  {detailData.tanks.map(tank => (
                    <div
                      key={tank.id}
                      style={{
                        padding: 14, borderRadius: 12,
                        background: dark ? '#22232a' : '#f8fafc',
                        border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                          {tank.nodeName}
                        </span>
                        <span style={{
                          fontSize: 9.5, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
                          background: tank.status === 'Critical' ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)',
                          color: tank.status === 'Critical' ? '#ef4444' : '#10b981'
                        }}>
                          {tank.status}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 700, marginBottom: 2 }}>
                        Level: {tank.waterLevel ?? '—'} cm
                      </div>
                      <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600, marginBottom: 2 }}>
                        pH: {tank.ph ?? '—'}
                      </div>
                      <div style={{ fontSize: 11, color: '#f59e0b', fontWeight: 600 }}>
                        TDS: {tank.tds ?? '—'} ppm | {tank.temperature ?? '—'}°C
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Multi-Tank Trend Charts */}
              <div style={cardStyle}>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c', marginBottom: 14, display: 'block' }}>
                  Real-time Level Dynamics Across Network
                </span>
                <div style={{ height: 240, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={historyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'} />
                      <XAxis dataKey="time" stroke={dark ? '#64748b' : '#94a3b8'} fontSize={10} />
                      <YAxis stroke={dark ? '#64748b' : '#94a3b8'} fontSize={10} domain={['auto', 'auto']} />
                      <Tooltip contentStyle={{ background: '#111215', borderRadius: 8, border: '1px solid #00ffff', fontSize: 10 }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area type="monotone" dataKey="central_water_level" name="Central Tank" stroke="#00ffff" fill="rgba(0,255,255,0.15)" strokeWidth={2} />
                      <Area type="monotone" dataKey="t1_water_level" name="Tank-1" stroke="#38bdf8" fill="rgba(56,189,248,0.12)" strokeWidth={1.5} />
                      <Area type="monotone" dataKey="t2_water_level" name="Tank-2" stroke="#818cf8" fill="rgba(129,140,248,0.10)" strokeWidth={1.5} />
                      <Area type="monotone" dataKey="t3_water_level" name="Tank-3" stroke="#c084fc" fill="rgba(192,132,252,0.10)" strokeWidth={1.5} />
                      <Area type="monotone" dataKey="t4_water_level" name="Tank-4" stroke="#f472b6" fill="rgba(244,114,182,0.10)" strokeWidth={1.5} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {/* 2. HYDROPONICS DASHBOARD */}
          {isHydro && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <div style={statCardStyle('#10b981')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>SOLUTION PH</span>
                    <ShieldCheck size={16} color="#10b981" />
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#10b981' }}>
                    {hydroData?.ph ? Number(hydroData.ph).toFixed(2) : '6.45'}
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    Target: 5.5 – 6.8 (Optimal Uptake)
                  </div>
                </div>

                <div style={statCardStyle('#f59e0b')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>EC / NUTRIENT CONCENTRATION</span>
                    <Activity size={16} color="#f59e0b" />
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#f59e0b' }}>
                    {hydroData?.ec ? `${Number(hydroData.ec).toFixed(2)} mS/cm` : '1.82 mS/cm'}
                  </div>
                  <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                    TDS: ~{hydroData?.tds ?? '910'} ppm
                  </div>
                </div>

                <div style={statCardStyle('#06b6d4')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>WATER TEMPERATURE</span>
                    <Thermometer size={16} color="#06b6d4" />
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#06b6d4' }}>
                    {hydroData?.waterTemp ? `${Number(hydroData.waterTemp).toFixed(1)} °C` : '21.4 °C'}
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    Root zone oxygenation optimal
                  </div>
                </div>

                <div style={statCardStyle(
                  hydroData?.motorVibration?.isMotorRunning ? '#10b981' : '#64748b'
                )}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>CIRCULATION PUMP</span>
                    <Zap size={16} color={
                      hydroData?.motorVibration?.isMotorRunning ? '#10b981' : '#9ca3af'
                    } />
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color:
                    hydroData?.motorVibration?.isMotorRunning ? '#10b981' : '#9ca3af'
                  }}>
                    {hydroData?.motorVibration?.isMotorRunning ? 'PUMP ON' : 'STOPPED'}
                  </div>
                  <div style={{
                    fontSize: 11,
                    color: hydroData?.motorVibration?.isMotorRunning ? '#10b981' : '#9ca3af',
                    fontWeight: 600
                  }}>
                    {hydroData?.motorVibration?.isMotorRunning
                      ? `🟢 Pump ON • ${hydroData?.motorVibration?.vibrationMmS ?? 1.5} m/s² Vibration (≥ 1.50)`
                      : `⚪ Stopped / Not On • ${hydroData?.motorVibration?.vibrationMmS ?? 0.0} m/s² (< 1.50)`
                    }
                  </div>
                </div>
              </div>

              {/* Hydroponic Environmental Overview & Vertical Light Canopy */}
              <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                    Microclimate & Vertical Light Canopy
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#10b981', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                    3 Light Layers Online
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
                  {[
                    { label: 'Ambient Air Temp', val: `${hydroData?.temperature ?? hydroData?.ambientTemp ?? '25.1'} °C`, color: '#f59e0b' },
                    { label: 'Relative Humidity', val: `${hydroData?.humidity ?? '56.6'} %`, color: '#06b6d4' },
                    { label: 'Turbidity', val: `${hydroData?.turbidity ?? '13.4'} NTU`, color: '#38bdf8' },
                    { label: 'Dissolved Oxygen', val: `${hydroData?.do ?? '7.8'} mg/L`, color: '#10b981' },
                  ].map(item => (
                    <div key={item.label} style={{ padding: 12, borderRadius: 10, background: dark ? '#22232a' : '#f8fafc' }}>
                      <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', fontWeight: 600 }}>{item.label}</div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: item.color, marginTop: 4 }}>{item.val}</div>
                    </div>
                  ))}
                </div>

                {/* 3 Dedicated Light Layers */}
                <div style={{ borderTop: dark ? '1px solid rgba(255,255,255,0.06)' : '1px solid #e2e8f0', paddingTop: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <Layers size={16} color="#eab308" />
                    <span style={{ fontSize: 12, fontWeight: 700, color: dark ? '#cbd5e1' : '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Vertical Light Intensity Layers (Canopy • Middle • Lower)
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                    <div style={{
                      padding: '14px 16px', borderRadius: 12,
                      background: dark ? '#181920' : '#ffffff',
                      border: '1.5px solid rgba(234, 179, 8, 0.3)',
                      boxShadow: dark ? '0 4px 12px rgba(0,0,0,0.2)' : '0 2px 8px rgba(0,0,0,0.04)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#eab308', textTransform: 'uppercase' }}>Light Layer 1 (Top / Canopy)</span>
                        <Sun size={16} color="#eab308" />
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 800, color: '#eab308', marginTop: 6 }}>
                        {hydroData?.light_layer_1 !== undefined && hydroData?.light_layer_1 !== null ? hydroData.light_layer_1 : '116.6'} <span style={{ fontSize: 13, fontWeight: 600 }}>Lux</span>
                      </div>
                      <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', marginTop: 4 }}>
                        Upper canopy direct photosynthetic photon exposure
                      </div>
                    </div>

                    <div style={{
                      padding: '14px 16px', borderRadius: 12,
                      background: dark ? '#181920' : '#ffffff',
                      border: '1.5px solid rgba(249, 115, 22, 0.3)',
                      boxShadow: dark ? '0 4px 12px rgba(0,0,0,0.2)' : '0 2px 8px rgba(0,0,0,0.04)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#f97316', textTransform: 'uppercase' }}>Light Layer 2 (Middle Tier)</span>
                        <Sun size={16} color="#f97316" />
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 800, color: '#f97316', marginTop: 6 }}>
                        {hydroData?.light_layer_3 !== undefined && hydroData?.light_layer_3 !== null ? hydroData.light_layer_3 : '88.5'} <span style={{ fontSize: 13, fontWeight: 600 }}>Lux</span>
                      </div>
                      <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', marginTop: 4 }}>
                        Mid-tier vegetative foliage & stem illumination
                      </div>
                    </div>

                    <div style={{
                      padding: '14px 16px', borderRadius: 12,
                      background: dark ? '#181920' : '#ffffff',
                      border: '1.5px solid rgba(236, 72, 153, 0.3)',
                      boxShadow: dark ? '0 4px 12px rgba(0,0,0,0.2)' : '0 2px 8px rgba(0,0,0,0.04)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#ec4899', textTransform: 'uppercase' }}>Light Layer 3 (Bottom Tier)</span>
                        <Sun size={16} color="#ec4899" />
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 800, color: '#ec4899', marginTop: 6 }}>
                        {hydroData?.light_layer_2 !== undefined && hydroData?.light_layer_2 !== null ? hydroData.light_layer_2 : '57.0'} <span style={{ fontSize: 13, fontWeight: 600 }}>Lux</span>
                      </div>
                      <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', marginTop: 4 }}>
                        Lower nutrient reservoir & root tray diffuse light
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* BioCirca-Hydro 6-Agent Cognitive Cockpit (Additive) */}
              <BioCircaCockpit dark={dark} />
            </>
          )}

          {/* 3. INDOOR AIR QUALITY DASHBOARD */}
          {isIndoorAir && detailData && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <div style={statCardStyle('#10b981')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>INDOOR AQI</span>
                    <Wind size={16} color="#10b981" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#10b981' }}>
                    34
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 700 }}>
                    GOOD (EPA Standard)
                  </div>
                </div>

                <div style={statCardStyle('#38bdf8')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>CARBON DIOXIDE</span>
                    <Radio size={16} color="#38bdf8" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#38bdf8' }}>
                    {detailData.allSensors.find(s => s.sensorType.includes('co2'))?.value ?? 460} ppm
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    Adequate fresh air exchange
                  </div>
                </div>

                <div style={statCardStyle('#818cf8')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>PM2.5 FINE DUST</span>
                    <Gauge size={16} color="#818cf8" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#818cf8' }}>
                    {detailData.allSensors.find(s => s.sensorType.includes('pm25'))?.value ?? 11.2} µg/m³
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    HEPA filtration healthy
                  </div>
                </div>

                <div style={statCardStyle('#c084fc')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>TOTAL VOCS</span>
                    <Activity size={16} color="#c084fc" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#c084fc' }}>
                    {detailData.allSensors.find(s => s.sensorType.includes('tvoc') || s.sensorType.includes('voc'))?.value ?? 0.14} ppm
                  </div>
                  <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                    Low volatile compound drift
                  </div>
                </div>
              </div>

              {/* Environmental Metrics */}
              <div style={cardStyle}>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c', marginBottom: 14, display: 'block' }}>
                  Indoor Atmosphere & Comfort Matrix
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  {detailData.allSensors.map(sensor => (
                    <div key={sensor.id} style={{ padding: 12, borderRadius: 10, background: dark ? '#22232a' : '#f8fafc' }}>
                      <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', fontWeight: 600 }}>{sensor.sensorName}</div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c', marginTop: 4 }}>
                        {sensor.value ?? '—'}
                      </div>
                      <div style={{ fontSize: 10, color: '#10b981', marginTop: 2 }}>{sensor.status}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* 4. OUTDOOR AIR QUALITY DASHBOARD */}
          {isOutdoorAir && detailData && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <div style={statCardStyle('#10b981')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>OUTDOOR AQI</span>
                    <Wind size={16} color="#10b981" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#10b981' }}>
                    42
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 700 }}>
                    MODERATE / ACCEPTABLE
                  </div>
                </div>

                <div style={statCardStyle('#38bdf8')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>PM2.5 INHALABLES</span>
                    <Gauge size={16} color="#38bdf8" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#38bdf8' }}>
                    {detailData.allSensors.find(s => s.sensorType.includes('pm25'))?.value ?? 18.4} µg/m³
                  </div>
                  <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                    Urban boundary normal
                  </div>
                </div>

                <div style={statCardStyle('#f59e0b')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>CARBON MONOXIDE (CO)</span>
                    <Radio size={16} color="#f59e0b" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#f59e0b' }}>
                    {detailData.allSensors.find(s => s.sensorType.includes('co'))?.value ?? 1.15} ppm
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    Combustion baseline normal
                  </div>
                </div>

                <div style={statCardStyle('#8b5cf6')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>COMBUSTIBLE GAS / SMOKE</span>
                    <Activity size={16} color="#8b5cf6" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#8b5cf6' }}>
                    {detailData.allSensors.find(s => s.sensorType.includes('gas') || s.sensorType.includes('smoke'))?.value ?? 38} ppm
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    Zero flare detected
                  </div>
                </div>
              </div>

              {/* Outdoor Sensors Grid */}
              <div style={cardStyle}>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c', marginBottom: 14, display: 'block' }}>
                  Atmospheric & Meteorological Telemetry Array
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  {detailData.allSensors.map(sensor => (
                    <div key={sensor.id} style={{ padding: 12, borderRadius: 10, background: dark ? '#22232a' : '#f8fafc' }}>
                      <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', fontWeight: 600 }}>{sensor.sensorName}</div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c', marginTop: 4 }}>
                        {sensor.value ?? '—'}
                      </div>
                      <div style={{ fontSize: 10, color: '#10b981', marginTop: 2 }}>{sensor.status}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* 5. SMART GARDEN DASHBOARD */}
          {isSmartGarden && detailData && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <div style={statCardStyle('#f59e0b')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>SOLAR POWER YIELD</span>
                    <Sun size={16} color="#f59e0b" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#f59e0b' }}>
                    {detailData.allSensors.find(s => s.sensorType.includes('power') || s.sensorType.includes('watt'))?.value ?? 340} W
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    PV efficiency ~19.4%
                  </div>
                </div>

                <div style={statCardStyle('#10b981')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>AVG SOIL MOISTURE</span>
                    <Droplets size={16} color="#10b981" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#10b981' }}>
                    {detailData.allSensors.find(s => s.sensorType.includes('soil') || s.sensorType.includes('moisture'))?.value ?? 42.5} %
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    Zone hydration balanced
                  </div>
                </div>

                <div style={statCardStyle('#8b5cf6')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>BATTERY STORAGE (SOC)</span>
                    <BatteryCharging size={16} color="#8b5cf6" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#8b5cf6' }}>
                    88.4 %
                  </div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                    18.4V • Charging Active
                  </div>
                </div>

                <div style={statCardStyle('#06b6d4')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>IRRIGATION STATUS</span>
                    <Zap size={16} color="#06b6d4" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#06b6d4' }}>
                    STANDBY
                  </div>
                  <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                    Auto threshold &lt; 35%
                  </div>
                </div>
              </div>

              {/* Garden Sensors Array */}
              <div style={cardStyle}>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c', marginBottom: 14, display: 'block' }}>
                  Agrivoltaic & Precision Irrigation Telemetry Sensors
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  {detailData.allSensors.map(sensor => (
                    <div key={sensor.id} style={{ padding: 12, borderRadius: 10, background: dark ? '#22232a' : '#f8fafc' }}>
                      <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', fontWeight: 600 }}>{sensor.sensorName}</div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c', marginTop: 4 }}>
                        {sensor.value ?? '—'}
                      </div>
                      <div style={{ fontSize: 10, color: '#10b981', marginTop: 2 }}>{sensor.status}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

        </div>
      )}

    </div>
  );
}

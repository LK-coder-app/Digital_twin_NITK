import { useState, useEffect } from 'react';
import { useParams, Navigate } from 'react-router-dom';
import axios from 'axios';
import { io } from 'socket.io-client';
import {
  Power, Droplets, Zap, ShieldAlert, RotateCcw,
  Sliders, Server, CheckCircle2, AlertTriangle, Loader2, Wifi, WifiOff,
  Activity, Waves, Gauge
} from 'lucide-react';
import { useTheme } from '../components/ThemeProvider';
import { useGlobalTopology } from '../components/layout/MainLayout';
import { getBackendUrl } from '../utils/apiUrl';

const BACKEND_URL = getBackendUrl();

interface ActuatorState {
  [key: string]: boolean;
}

interface ActuatorMeta {
  buttonName: string;
  subtext: string;
  type: 'pump' | 'valve' | 'hydro';
  tbDevice: string;
  tbMethod: string;
}

export default function Actuations() {
  const { id } = useParams();
  const { globalTopologyId, topologies } = useGlobalTopology();
  const activeTopologyId = id || globalTopologyId;
  const { theme } = useTheme();
  const dark = theme === 'dark';

  const [currentTopology, setCurrentTopology] = useState<any>(null);
  const [actuatorStates, setActuatorStates] = useState<ActuatorState>({
    'inlet_pump_1': false,
    'inlet_pump_2': false,
    'tank_1_inlet_valve': false,
    'tank_2_inlet_valve': false,
    'tank_3_inlet_valve': false,
    'tank_4_inlet_valve': false,
    'tank_1_outlet_pump': false,
    'tank_2_outlet_pump': false,
    'tank_3_outlet_pump': false,
    'tank_4_outlet_pump': false,
    'hydroponics_pump': false,
  });

  const [deviceStatusList, setDeviceStatusList] = useState<any[]>([]);
  const [allDevicesConnected, setAllDevicesConnected] = useState<boolean>(false);
  const [pendingKeys, setPendingKeys] = useState<{ [key: string]: boolean }>({});
  const [batchPending, setBatchPending] = useState<boolean>(false);
  const [emergencyPending, setEmergencyPending] = useState<boolean>(false);
  const [motorVibration, setMotorVibration] = useState<any>({
    isMotorRunning: false,
    vibrationMmS: 0.0,
    vibrationIntensity: 'NONE',
    heavyThreshold: 3.5,
    powerState: false,
    board: 'VEGA RISC-V ARIES IoT v2 (Pipe Mounted)',
    sensor: 'Onboard Accelerometer / Vibration Sensor',
    placement: 'Motor Water Circulation Pipe',
    health: 'STOPPED',
    message: 'Power supply OFF • Motor idle with no pipe vibration (0.0 mm/s)',
    lastUpdated: new Date().toLocaleTimeString()
  });

  const [logs, setLogs] = useState<string[]>([
    `[${new Date().toLocaleTimeString()}] Actuation controller initialized. Connected to ThingsBoard Gateway (192.168.0.21:8080).`,
  ]);

  // Load topology details
  useEffect(() => {
    if (!activeTopologyId) return;

    if (topologies && topologies.length > 0) {
      const found = topologies.find((t: any) => t.id.toString() === activeTopologyId.toString());
      if (found) {
        setCurrentTopology(found);
        return;
      }
    }

    axios.get(`${BACKEND_URL}/api/topologies/${activeTopologyId}`)
      .then(res => setCurrentTopology(res.data))
      .catch(err => console.error('Failed to load topology for actuations:', err));
  }, [activeTopologyId, topologies]);

  // Fetch current live actuator states and hardware connection status
  const fetchStatus = () => {
    if (!activeTopologyId) return;

    axios.get(`${BACKEND_URL}/api/actuations/${activeTopologyId}/status`)
      .then(res => {
        if (res.data?.states) {
          setActuatorStates(prev => ({ ...prev, ...res.data.states }));
        }
        if (res.data?.motorVibration) {
          setMotorVibration(res.data.motorVibration);
        }
        if (res.data?.devices) {
          setDeviceStatusList(res.data.devices);
          setAllDevicesConnected(Boolean(res.data.allDevicesConnected));
          
          if (!res.data.allDevicesConnected) {
            setLogs(curr => [
              `[${new Date().toLocaleTimeString()}] ⚠️ Notice: Hardware microcontrollers are currently disconnected from ThingsBoard. Actuation signals will be stored in server attributes.`,
              ...curr
            ].slice(0, 40));
          }
        }
      })
      .catch(err => {
        console.warn('Could not sync initial actuation states:', err.message);
      });
  };

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 8000);
    return () => clearInterval(interval);
  }, [activeTopologyId]);

  // Real-time synchronization via Socket.IO
  useEffect(() => {
    const socket = io(BACKEND_URL);

    socket.on('actuation:update', (data: {
      topologyId: number;
      actuatorKey: string;
      state: boolean;
      targetName: string;
      hardwareConnected?: boolean;
      timestamp: string;
    }) => {
      if (data && data.topologyId.toString() === activeTopologyId?.toString()) {
        setActuatorStates(prev => ({ ...prev, [data.actuatorKey]: data.state }));
      }
    });

    socket.on('hydro:vibration', (data: any) => {
      if (data) {
        setMotorVibration(data);
      }
    });

    socket.on('actuation:status', (data: any) => {
      if (data && data.motorVibration) {
        setMotorVibration(data.motorVibration);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [activeTopologyId]);

  const numId = Number(activeTopologyId);
  const topoName = (currentTopology?.name || '').toLowerCase();

  const isStar = numId === 1 || topoName.includes('star');
  const isLine = numId === 5 || topoName.includes('line');
  const isBus = numId === 6 || topoName.includes('bus');
  const isHydro = numId === 12 || topoName.includes('hydroponic');
  const isWater = isStar || isLine || isBus || (!isHydro && !topoName.includes('air') && !topoName.includes('garden') && !['14', '15', '16', '17', '18'].includes(activeTopologyId?.toString() || ''));
  const hasActuations = isWater || isHydro;

  // Immediately redirect to Star actuations if a non-actuated testbed was requested
  if (currentTopology && !hasActuations) {
    return <Navigate to="/actuations/1" replace />;
  }

  // Actuator Metadata Resolution based on active topology
  const getActuatorMeta = (key: string): ActuatorMeta => {
    if (isHydro) {
      return {
        buttonName: 'Hydroponics Pump',
        subtext: 'Nutrient Circulation Pump • Smart Switch (192.168.0.53)',
        type: 'hydro',
        tbDevice: 'Smart Switch (192.168.0.53)',
        tbMethod: 'UDP 38899'
      };
    }

    if (key === 'inlet_pump_1') {
      const devName = isLine ? 'WF-test1 (WF_solenoid)' : isStar ? 'WF_Test2 (WF_Solenoid_1)' : 'WF_test3 (WF_Solenoid_2)';
      return {
        buttonName: 'Inlet Pump 1',
        subtext: 'Primary Inflow Motor • High Pressure',
        type: 'pump',
        tbDevice: devName,
        tbMethod: 'setPump'
      };
    }

    if (key === 'inlet_pump_2') {
      return {
        buttonName: 'Inlet Pump 2',
        subtext: 'Secondary Auxiliary Feed Motor • Star Inflow',
        type: 'pump',
        tbDevice: 'WF_Test2 (WF_Solenoid_1)',
        tbMethod: 'setPump2'
      };
    }

    if (key.includes('inlet_valve')) {
      const valveNum = key.match(/\d+/)?.[0] || '1';
      const devName = isLine ? 'WF-test1 (WF_solenoid)' : isStar ? 'WF_Test2 (WF_Solenoid_1)' : 'WF_test3 (WF_Solenoid_2)';
      const method = isLine && valveNum === '1' ? 'setValue' : `setValue${valveNum}`;
      return {
        buttonName: `Tank-${valveNum} Inlet Valve`,
        subtext: `Solenoid Actuator • Sub-Tank ${valveNum} Inflow`,
        type: 'valve',
        tbDevice: devName,
        tbMethod: method
      };
    }

    if (key.includes('outlet_pump')) {
      const pumpNum = key.match(/\d+/)?.[0] || '1';
      const devName = isLine ? 'WF_Outlet1 (Outlet1)' : isStar ? 'WF_Outlet2 (Outlet2)' : 'WF_Outlet3 (Outlet3)';
      return {
        buttonName: `Tank-${pumpNum} Outlet Pump`,
        subtext: `Discharge Pump Motor • Sub-Tank ${pumpNum} Outflow`,
        type: 'pump',
        tbDevice: devName,
        tbMethod: `setPump${pumpNum}`
      };
    }

    return {
      buttonName: key,
      subtext: 'Actuator',
      type: 'pump',
      tbDevice: 'ThingsBoard Device',
      tbMethod: 'RPC'
    };
  };

  // Toggle Actuator with live ThingsBoard RPC API dispatch
  const toggleActuator = async (key: string, name: string) => {
    if (pendingKeys[key]) return;

    const targetState = !actuatorStates[key];
    const meta = getActuatorMeta(key);

    // Optimistically update UI immediately so user sees instant feedback
    setActuatorStates(prev => ({ ...prev, [key]: targetState }));
    setPendingKeys(prev => ({ ...prev, [key]: true }));

    const time = new Date().toLocaleTimeString();
    setLogs(curr => [
      `[${time}] ⏳ Dispatched "${name}" -> ${targetState ? 'ON' : 'OFF'} to ThingsBoard (${meta.tbDevice} • RPC: ${meta.tbMethod})...`,
      ...curr
    ].slice(0, 40));

    try {
      const res = await axios.post(`${BACKEND_URL}/api/actuations/control`, {
        topologyId: Number(activeTopologyId),
        actuatorKey: key,
        state: targetState
      });

      const latency = res.data?.latencyMs || 0;
      const isHwConnected = res.data?.hardwareConnected;
      const hwNote = isHwConnected ? 'Hardware Active' : 'Saved to Server Attributes (HW Offline)';

      setLogs(curr => [
        `[${new Date().toLocaleTimeString()}] ✅ ${name} -> ${targetState ? 'ON / ENERGIZED' : 'OFF / STOPPED'} [${meta.tbDevice} • ${meta.tbMethod} • ${latency}ms • ${hwNote}]`,
        ...curr
      ].slice(0, 40));
    } catch (err: any) {
      console.error('Actuation failed:', err);
      // Revert state on actual failure
      setActuatorStates(prev => ({ ...prev, [key]: !targetState }));
      setLogs(curr => [
        `[${new Date().toLocaleTimeString()}] ❌ Failed to actuate "${name}": ${err.response?.data?.error || err.message}`,
        ...curr
      ].slice(0, 40));
    } finally {
      setPendingKeys(prev => ({ ...prev, [key]: false }));
    }
  };

  // Batch toggle
  const setGroupState = async (keys: string[], targetState: boolean, groupLabel: string) => {
    if (batchPending) return;
    setBatchPending(true);

    // Optimistically update all
    setActuatorStates(prev => {
      const next = { ...prev };
      keys.forEach(k => { next[k] = targetState; });
      return next;
    });

    const time = new Date().toLocaleTimeString();
    setLogs(curr => [
      `[${time}] ⏳ Batch Action: ${groupLabel} -> ${targetState ? 'ALL ON' : 'ALL OFF'} in ThingsBoard...`,
      ...curr
    ].slice(0, 40));

    try {
      const res = await axios.post(`${BACKEND_URL}/api/actuations/batch`, {
        topologyId: Number(activeTopologyId),
        actuatorKeys: keys,
        state: targetState
      });

      setLogs(curr => [
        `[${new Date().toLocaleTimeString()}] ✅ Batch Complete: ${groupLabel} set to ${targetState ? 'ALL ON' : 'ALL OFF'} (${res.data?.results?.length || keys.length} actuators updated in ThingsBoard)`,
        ...curr
      ].slice(0, 40));
    } catch (err: any) {
      console.error('Batch actuation error:', err);
      setLogs(curr => [
        `[${new Date().toLocaleTimeString()}] ❌ Batch actuation error: ${err.response?.data?.error || err.message}`,
        ...curr
      ].slice(0, 40));
    } finally {
      setBatchPending(false);
    }
  };

  // Emergency Stop with live ThingsBoard dispatch
  const emergencyStop = async () => {
    if (emergencyPending) return;
    setEmergencyPending(true);

    setActuatorStates({
      'inlet_pump_1': false,
      'inlet_pump_2': false,
      'tank_1_inlet_valve': false,
      'tank_2_inlet_valve': false,
      'tank_3_inlet_valve': false,
      'tank_4_inlet_valve': false,
      'tank_1_outlet_pump': false,
      'tank_2_outlet_pump': false,
      'tank_3_outlet_pump': false,
      'tank_4_outlet_pump': false,
      'hydroponics_pump': false,
    });

    const time = new Date().toLocaleTimeString();
    setLogs(curr => [
      `[${time}] ⚠️ EMERGENCY ALL STOP: Sending shutdown signal to all ThingsBoard devices...`,
      ...curr
    ].slice(0, 40));

    try {
      await axios.post(`${BACKEND_URL}/api/actuations/emergency-stop`, {
        topologyId: Number(activeTopologyId)
      });

      setLogs(curr => [
        `[${new Date().toLocaleTimeString()}] 🛑 EMERGENCY STOP CONFIRMED: All pumps, valves, and switches forced OFF in ThingsBoard!`,
        ...curr
      ].slice(0, 40));
    } catch (err: any) {
      console.error('Emergency stop error:', err);
      setLogs(curr => [
        `[${new Date().toLocaleTimeString()}] ❌ Emergency stop dispatch notice: ${err.message}`,
        ...curr
      ].slice(0, 40));
    } finally {
      setEmergencyPending(false);
    }
  };

  // Common card style
  const cardStyle: React.CSSProperties = {
    background: dark ? '#1c1d22' : '#ffffff',
    border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)'}`,
    borderRadius: 18,
    padding: 22,
    boxShadow: dark ? '0 4px 20px rgba(0,0,0,0.30)' : '0 2px 10px rgba(0,0,0,0.03)',
  };

  // Reusable Actuator Button Card
  const renderActuatorButton = (key: string) => {
    const meta = getActuatorMeta(key);
    const isOn = Boolean(actuatorStates[key]);
    const isPending = Boolean(pendingKeys[key]);

    const isHydro = key === 'hydroponics_pump';
    const isMotorVibrating = isHydro ? Boolean(motorVibration?.isMotorRunning) : isOn;
    const isHydroFault = isHydro && isOn && !isMotorVibrating;

    const activeColor = isHydroFault ? '#ef4444' : (meta.type === 'pump' ? '#00ffff' : meta.type === 'valve' ? '#10b981' : '#22c55e');
    const activeBg = isHydroFault
      ? (dark ? 'rgba(239,68,68,0.15)' : 'rgba(239,68,68,0.18)')
      : (meta.type === 'pump'
        ? (dark ? 'rgba(0,255,255,0.12)' : 'rgba(0,255,255,0.18)')
        : meta.type === 'valve'
          ? (dark ? 'rgba(16,185,129,0.12)' : 'rgba(16,185,129,0.18)')
          : (dark ? 'rgba(34,197,94,0.12)' : 'rgba(34,197,94,0.18)'));

    return (
      <div
        key={key}
        style={{
          background: dark ? '#22232a' : '#f8fafc',
          border: `1.5px solid ${isHydroFault ? '#ef4444' : (isOn ? activeColor : (dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)'))}`,
          borderRadius: 14,
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 12,
          position: 'relative',
          overflow: 'hidden',
          transition: 'all 0.18s ease',
          boxShadow: isHydroFault ? '0 0 16px rgba(239,68,68,0.25)' : (isOn ? `0 0 16px ${isOn ? (dark ? 'rgba(0,255,255,0.15)' : 'rgba(0,255,255,0.25)') : 'none'}` : 'none'),
        }}
      >
        {/* Glow corner when active */}
        {isOn && (
          <div style={{
            position: 'absolute', top: -20, right: -20, width: 60, height: 60, borderRadius: '50%',
            background: activeColor, opacity: 0.15, filter: 'blur(12px)', pointerEvents: 'none'
          }} />
        )}

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: isOn ? activeBg : (dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)'),
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: isHydroFault ? '#ef4444' : (isOn ? activeColor : (dark ? '#9ca3af' : '#6b7280')),
              border: `1px solid ${isHydroFault ? '#ef4444' : (isOn ? activeColor : (dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'))}`,
              transition: 'all 0.18s ease'
            }}>
              {meta.type === 'valve' ? <Droplets size={18} /> : (isHydro && isHydroFault ? <AlertTriangle size={18} color="#ef4444" /> : <Power size={18} />)}
            </div>
            <div>
              <div style={{
                fontSize: 14, fontWeight: 800,
                color: dark ? '#f0f0f2' : '#17181c',
                letterSpacing: '-0.2px'
              }}>
                {meta.buttonName}
              </div>
              <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', marginTop: 1 }}>
                {meta.subtext}
              </div>
            </div>
          </div>

          {/* Status Indicator LED */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '3px 8px', borderRadius: 6,
            background: isHydroFault
              ? (dark ? 'rgba(239,68,68,0.2)' : 'rgba(239,68,68,0.15)')
              : (isOn ? (dark ? 'rgba(16,185,129,0.15)' : 'rgba(16,185,129,0.15)') : (dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)')),
            border: `1px solid ${isHydroFault ? '#ef4444' : (isOn ? '#10b981' : (dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'))}`,
          }}>
            <span style={{
              width: 6, height: 6, borderRadius: '50%',
              background: isHydroFault ? '#ef4444' : (isOn ? '#10b981' : (dark ? '#6b7280' : '#9ca3af')),
              boxShadow: isHydroFault ? '0 0 8px #ef4444' : (isOn ? '0 0 8px #10b981' : 'none')
            }} />
            <span style={{
              fontSize: 10, fontWeight: 800,
              color: isHydroFault ? '#ef4444' : (isOn ? '#10b981' : (dark ? '#9ca3af' : '#6b7280')),
              textTransform: 'uppercase'
            }}>
              {isHydro
                ? (isOn ? (isMotorVibrating ? 'MOTOR RUNNING' : 'MALFUNCTION (NO VIBRATION)') : 'STOPPED')
                : (isOn ? (meta.type === 'valve' ? 'OPEN' : 'RUNNING') : (meta.type === 'valve' ? 'CLOSED' : 'STOPPED'))}
            </span>
          </div>
        </div>

        {/* Device Target Badge */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          fontSize: 10, padding: '4px 8px', borderRadius: 6,
          background: dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)',
          border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}`,
          color: dark ? '#94a3b8' : '#64748b'
        }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {meta.type === 'hydro' ? <Wifi size={10} color="#10b981" /> : <Server size={10} color="#00ffff" />}
            <span style={{ fontWeight: 700, color: meta.type === 'hydro' ? '#10b981' : undefined }}>{meta.tbDevice}</span>
          </span>
          <span style={{ fontFamily: 'monospace', fontWeight: 700, color: meta.type === 'hydro' ? '#10b981' : '#38bdf8' }}>
            {meta.type === 'hydro' ? 'Smart Switch IP (192.168.0.53)' : `RPC: ${meta.tbMethod}()`}
          </span>
        </div>

        {/* Big Switch Push Button */}
        <button
          onClick={() => toggleActuator(key, meta.buttonName)}
          disabled={isPending}
          style={{
            width: '100%', height: 42, borderRadius: 10,
            border: `1px solid ${isHydroFault ? '#ef4444' : (isOn ? activeColor : (dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)'))}`,
            background: isPending
              ? (dark ? '#2b2c34' : '#e2e8f0')
              : isHydroFault
                ? 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)'
                : isOn
                  ? (meta.type === 'pump' ? 'linear-gradient(135deg, #00ffff 0%, #0284c7 100%)' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)')
                  : (dark ? '#1c1d22' : '#ffffff'),
            color: isPending ? '#94a3b8' : (isOn ? '#ffffff' : (dark ? '#f0f0f2' : '#17181c')),
            fontWeight: 800, fontSize: 13,
            cursor: isPending ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            boxShadow: isOn && !isPending ? `0 4px 14px ${isHydroFault ? 'rgba(239,68,68,0.30)' : (meta.type === 'pump' ? 'rgba(0,255,255,0.30)' : 'rgba(16,185,129,0.30)')}` : 'none',
            transition: 'all 0.15s ease',
            opacity: isPending ? 0.7 : 1
          }}
          onMouseDown={e => { if (!isPending) (e.currentTarget as HTMLElement).style.transform = 'scale(0.98)'; }}
          onMouseUp={e => { if (!isPending) (e.currentTarget as HTMLElement).style.transform = 'scale(1)'; }}
          onMouseLeave={e => { if (!isPending) (e.currentTarget as HTMLElement).style.transform = 'scale(1)'; }}
        >
          {isPending ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>TRANSMITTING...</span>
            </>
          ) : (
            <>
              <Power size={15} strokeWidth={2.5} />
              <span>
                {isHydro
                  ? (isOn
                      ? (isMotorVibrating ? 'MOTOR RUNNING • CLICK TO STOP' : '⚠️ SWITCH ON • MOTOR OFF (CLICK TO STOP)')
                      : 'SWITCH POWER ON'
                    )
                  : (isOn ? `STOP ${meta.buttonName.toUpperCase()}` : `START ${meta.buttonName.toUpperCase()}`)}
              </span>
            </>
          )}
        </button>
      </div>
    );
  };

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: 20,
      width: '100%', height: '100%',
      padding: 24, boxSizing: 'border-box',
      background: dark ? '#17181c' : '#f8fafc',
      overflowY: 'auto'
    }}>

      {/* =================================================================
         TOP HEADER BAR
         ================================================================= */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
        gap: 16, padding: '16px 20px', borderRadius: 16,
        background: dark ? '#1c1d22' : '#ffffff',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)'}`,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 42, height: 42, borderRadius: 12,
            background: 'linear-gradient(135deg, #00ffff 0%, #0088ff 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#000000', flexShrink: 0,
            boxShadow: '0 0 16px rgba(0,255,255,0.35)'
          }}>
            <Sliders size={22} strokeWidth={2.4} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                {isHydro ? 'Hydroponics Pump Smart Switch Control' : 'Hardware Actuation & ThingsBoard Control'}
              </span>
              <span style={{
                fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 6,
                background: allDevicesConnected ? 'rgba(16,185,129,0.12)' : 'rgba(234,179,8,0.12)',
                border: `1px solid ${allDevicesConnected ? '#10b981' : '#eab308'}`,
                color: allDevicesConnected ? '#10b981' : '#eab308',
                display: 'flex', alignItems: 'center', gap: 4
              }}>
                {allDevicesConnected ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
                {isHydro 
                  ? (allDevicesConnected ? 'SMART SWITCH ONLINE (192.168.0.53)' : 'SMART SWITCH READY')
                  : (allDevicesConnected ? 'THINGSBOARD HARDWARE ONLINE' : 'THINGSBOARD ATTRIBUTES SYNCED')}
              </span>
            </div>
            <div style={{ fontSize: 12, color: dark ? '#9ca3af' : '#64748b', marginTop: 2 }}>
              {isHydro ? 'Smart Switch Direct IP Actuation • 192.168.0.53 (Port 38899)' : `${currentTopology?.name || 'Active Testbed'} • Direct RPC & attribute dispatch to physical testbed relays`}
            </div>
          </div>
        </div>

        {/* Global Emergency Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={emergencyStop}
            disabled={emergencyPending}
            style={{
              height: 38, padding: '0 16px', borderRadius: 10,
              background: '#ef4444', border: 'none', color: '#ffffff',
              fontWeight: 800, fontSize: 12, cursor: emergencyPending ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
              boxShadow: '0 4px 14px rgba(239,68,68,0.35)',
              transition: 'all 0.15s ease',
              opacity: emergencyPending ? 0.7 : 1
            }}
          >
            {emergencyPending ? <Loader2 size={16} className="animate-spin" /> : <ShieldAlert size={16} />}
            <span>EMERGENCY ALL STOP</span>
          </button>
        </div>
      </div>

      {/* Hardware Controller Diagnostic Status Box */}
      {!allDevicesConnected && (
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 8,
          padding: '12px 18px', borderRadius: 14,
          background: dark ? 'rgba(234,179,8,0.08)' : 'rgba(234,179,8,0.10)',
          border: '1.5px solid rgba(234,179,8,0.35)',
          color: dark ? '#fef08a' : '#854d0e',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 13 }}>
            <AlertTriangle size={18} color="#eab308" />
            <span>Physical Testbed Controller Status: Disconnected from ThingsBoard</span>
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.5, opacity: 0.9 }}>
            The physical microcontrollers (<strong>Arduino Nano 33 IoT</strong>) are not currently connected to the ThingsBoard MQTT broker at <strong>192.168.0.21:1883</strong> (last recorded connection was Nov 4).
            <br />
            <strong>All button commands clicked here are being recorded directly into ThingsBoard server device attributes.</strong> Once you power ON the physical Arduino boards in the lab and connect them to Wi-Fi, they will immediately read these states and actuate the physical pumps and valves.
          </div>
          {deviceStatusList.length > 0 && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
              {deviceStatusList.map((d, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '4px 10px', borderRadius: 6,
                  background: dark ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.7)',
                  fontSize: 11, fontFamily: 'monospace'
                }}>
                  {d.connected ? <Wifi size={12} color="#10b981" /> : <WifiOff size={12} color="#ef4444" />}
                  <span style={{ fontWeight: 700 }}>{d.name} ({d.boardType || 'Arduino'}):</span>
                  <span style={{ color: d.connected ? '#10b981' : '#ef4444' }}>
                    {d.connected ? 'ONLINE' : `OFFLINE (Last seen: ${d.lastDisconnectTime || 'Nov 4'})`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Connection Banner */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
        padding: '10px 16px', borderRadius: 12,
        background: isHydro 
          ? (dark ? 'rgba(16,185,129,0.06)' : 'rgba(16,185,129,0.08)')
          : (dark ? 'rgba(0,255,255,0.06)' : 'rgba(2,132,199,0.06)'),
        border: `1px solid ${isHydro ? (dark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.3)') : (dark ? 'rgba(0,255,255,0.18)' : 'rgba(2,132,199,0.18)')}`,
        color: isHydro ? (dark ? '#6ee7b7' : '#047857') : (dark ? '#93c5fd' : '#0369a1'),
        fontSize: 12, fontWeight: 600
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isHydro ? <Wifi size={16} color="#10b981" /> : <Server size={16} color="#00ffff" />}
          <span>
            {isHydro ? (
              <>Target Hardware: <strong>Smart Switch (IP: 192.168.0.53)</strong> • Local Port 38899 Direct Control</>
            ) : (
              <>Target Server: <strong>http://192.168.0.21:8080</strong> (ThingsBoard Enterprise IoT) • Mapped to {isLine ? 'Outlet1 & WF_solenoid' : isStar ? 'Outlet2 & WF_Solenoid_1' : 'Outlet3 & WF_Solenoid_2'}</>
            )}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#10b981', fontWeight: 700 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px #10b981' }} />
          <span>{isHydro ? 'Smart Switch Direct IP Channel Active' : 'ThingsBoard REST & Attribute Channel Active'}</span>
        </div>
      </div>

      {/* =================================================================
         MAIN ACTUATIONS CONTENT
         ================================================================= */}
      {isWater ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          
          {/* SECTION 1: INLET PUMPS */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                  {isStar ? 'Inlet Pumps (Star Topology — 2 Channels)' : 'Inlet Pump (1 Channel)'}
                </span>
                <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                  Primary high-pressure inflow feed motors mapped to {isStar ? 'WF_Solenoid_1 (WF_Test2)' : isLine ? 'WF_solenoid (WF-test1)' : 'WF_Solenoid_2 (WF_test3)'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setGroupState(isStar ? ['inlet_pump_1', 'inlet_pump_2'] : ['inlet_pump_1'], true, 'Inlet Pumps')}
                  disabled={batchPending}
                  style={{
                    padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                    background: 'rgba(0,255,255,0.12)', border: '1px solid #00ffff', color: '#00ffff', cursor: 'pointer'
                  }}
                >
                  Start All Inlets
                </button>
                <button
                  onClick={() => setGroupState(isStar ? ['inlet_pump_1', 'inlet_pump_2'] : ['inlet_pump_1'], false, 'Inlet Pumps')}
                  disabled={batchPending}
                  style={{
                    padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                    background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                    border: '1px solid rgba(255,255,255,0.08)', color: dark ? '#9ca3af' : '#4b5563', cursor: 'pointer'
                  }}
                >
                  Stop Inlets
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isStar ? 'repeat(auto-fit, minmax(280px, 1fr))' : 'minmax(280px, 380px)', gap: 14 }}>
              {renderActuatorButton('inlet_pump_1')}
              {isStar && renderActuatorButton('inlet_pump_2')}
            </div>
          </div>

          {/* SECTION 2: FOUR INLET VALVES (TANK-1, TANK-2, TANK-3, TANK-4) */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                  Tank Inlet Solenoid Valves (4 Channels)
                </span>
                <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                  Electromechanical isolation valves controlling inflow into sub-tanks via {isLine ? 'WF_solenoid' : isStar ? 'WF_Solenoid_1' : 'WF_Solenoid_2'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setGroupState(['tank_1_inlet_valve', 'tank_2_inlet_valve', 'tank_3_inlet_valve', 'tank_4_inlet_valve'], true, 'Inlet Valves')}
                  disabled={batchPending}
                  style={{
                    padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                    background: 'rgba(16,185,129,0.12)', border: '1px solid #10b981', color: '#10b981', cursor: 'pointer'
                  }}
                >
                  Open All Valves
                </button>
                <button
                  onClick={() => setGroupState(['tank_1_inlet_valve', 'tank_2_inlet_valve', 'tank_3_inlet_valve', 'tank_4_inlet_valve'], false, 'Inlet Valves')}
                  disabled={batchPending}
                  style={{
                    padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                    background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                    border: '1px solid rgba(255,255,255,0.08)', color: dark ? '#9ca3af' : '#4b5563', cursor: 'pointer'
                  }}
                >
                  Close All Valves
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
              {renderActuatorButton('tank_1_inlet_valve')}
              {renderActuatorButton('tank_2_inlet_valve')}
              {renderActuatorButton('tank_3_inlet_valve')}
              {renderActuatorButton('tank_4_inlet_valve')}
            </div>
          </div>

          {/* SECTION 3: FOUR OUTLET PUMP SWITCHES (TANK-1, TANK-2, TANK-3, TANK-4) */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                  Tank Outlet Pump Switches (4 Channels)
                </span>
                <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                  Dedicated drainage and discharge pumps mapped to {isLine ? 'Outlet1 (WF_Outlet1)' : isStar ? 'Outlet2 (WF_Outlet2)' : 'Outlet3 (WF_Outlet3)'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setGroupState(['tank_1_outlet_pump', 'tank_2_outlet_pump', 'tank_3_outlet_pump', 'tank_4_outlet_pump'], true, 'Outlet Pumps')}
                  disabled={batchPending}
                  style={{
                    padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                    background: 'rgba(0,255,255,0.12)', border: '1px solid #00ffff', color: '#00ffff', cursor: 'pointer'
                  }}
                >
                  Start All Outlets
                </button>
                <button
                  onClick={() => setGroupState(['tank_1_outlet_pump', 'tank_2_outlet_pump', 'tank_3_outlet_pump', 'tank_4_outlet_pump'], false, 'Outlet Pumps')}
                  disabled={batchPending}
                  style={{
                    padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                    background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                    border: '1px solid rgba(255,255,255,0.08)', color: dark ? '#9ca3af' : '#4b5563', cursor: 'pointer'
                  }}
                >
                  Stop Outlets
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
              {renderActuatorButton('tank_1_outlet_pump')}
              {renderActuatorButton('tank_2_outlet_pump')}
              {renderActuatorButton('tank_3_outlet_pump')}
              {renderActuatorButton('tank_4_outlet_pump')}
            </div>
          </div>

        </div>
      ) : (
        /* =================================================================
           HYDROPONICS ACTUATION SECTION (SMART SWITCH 192.168.0.53)
           ================================================================= */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                  Hydroponics Circulation & Nutrient Delivery (Smart Switch)
                </span>
                <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                  Direct local control to Smart Switch at 192.168.0.53 (Port 38899)
                </div>
              </div>
            </div>

            <div style={{ maxWidth: 460, marginBottom: 20 }}>
              {renderActuatorButton('hydroponics_pump')}
            </div>

            {/* =================================================================
               ARIES IoT v2 • PIPE VIBRATION & MOTOR RUNNING VERIFICATION
               ================================================================= */}
            <div style={{
              padding: '16px 20px',
              borderRadius: 12,
              background: dark ? 'rgba(15, 23, 42, 0.65)' : 'rgba(248, 250, 252, 0.95)',
              border: `1px solid ${
                motorVibration?.health === 'RUNNING' ? 'rgba(16, 185, 129, 0.4)' :
                motorVibration?.health === 'FAULT_NO_VIBRATION' ? 'rgba(239, 68, 68, 0.5)' :
                dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)'
              }`,
              boxShadow: motorVibration?.health === 'RUNNING' ? '0 0 20px rgba(16, 185, 129, 0.12)' : 'none',
              transition: 'all 0.3s ease'
            }}>
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: 8,
                    background: motorVibration?.health === 'RUNNING' ? 'rgba(16, 185, 129, 0.18)' :
                                motorVibration?.health === 'FAULT_NO_VIBRATION' ? 'rgba(239, 68, 68, 0.18)' :
                                dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: `1px solid ${
                      motorVibration?.health === 'RUNNING' ? '#10b981' :
                      motorVibration?.health === 'FAULT_NO_VIBRATION' ? '#ef4444' :
                      'transparent'
                    }`
                  }}>
                    <Activity size={18} color={
                      motorVibration?.health === 'RUNNING' ? '#10b981' :
                      motorVibration?.health === 'FAULT_NO_VIBRATION' ? '#ef4444' :
                      (dark ? '#9ca3af' : '#64748b')
                    } />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                        ARIES IoT v2 • Motor Pipe Vibration Verification
                      </span>
                      <span style={{
                        fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 4,
                        background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.3)'
                      }}>
                        Pipe-Mounted Sensor
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', marginTop: 1 }}>
                      Identifies physical motor rotation & flow via pipe mechanical vibration even if power supply is ON
                    </div>
                  </div>
                </div>

                {/* Live Diagnostic Status Badge */}
                <div style={{
                  padding: '6px 12px',
                  borderRadius: 20,
                  fontSize: 11,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: motorVibration?.health === 'RUNNING' ? 'rgba(16, 185, 129, 0.2)' :
                              motorVibration?.health === 'FAULT_NO_VIBRATION' ? 'rgba(239, 68, 68, 0.2)' :
                              dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                  color: motorVibration?.health === 'RUNNING' ? '#10b981' :
                         motorVibration?.health === 'FAULT_NO_VIBRATION' ? '#ef4444' :
                         (dark ? '#9ca3af' : '#64748b'),
                  border: `1px solid ${
                    motorVibration?.health === 'RUNNING' ? '#10b981' :
                    motorVibration?.health === 'FAULT_NO_VIBRATION' ? '#ef4444' :
                    dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)'
                  }`
                }}>
                  <div style={{
                    width: 7, height: 7, borderRadius: '50%',
                    background: motorVibration?.health === 'RUNNING' ? '#10b981' :
                                motorVibration?.health === 'FAULT_NO_VIBRATION' ? '#ef4444' :
                                '#6b7280',
                    boxShadow: motorVibration?.health === 'RUNNING' ? '0 0 8px #10b981' : 'none'
                  }} />
                  {motorVibration?.health === 'RUNNING' ? 'MOTOR IS RUNNING (Heavy Vibrations)' :
                   motorVibration?.health === 'FAULT_NO_VIBRATION' ? 'FAULT: POWER ON BUT MOTOR NOT RUNNING' :
                   'MOTOR STOPPED'}
                </div>
              </div>

              {/* Telemetry Metric Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14 }}>
                {/* 1. Electrical Power Supply */}
                <div style={{
                  padding: '10px 14px', borderRadius: 8,
                  background: dark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.02)',
                  border: `1px solid ${dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)'}`
                }}>
                  <div style={{ fontSize: 10, color: dark ? '#9ca3af' : '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    1. Power Supply Switch
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Zap size={14} color={actuatorStates['hydroponics_pump'] ? '#10b981' : '#6b7280'} />
                    <span style={{
                      fontSize: 14, fontWeight: 800,
                      color: actuatorStates['hydroponics_pump'] ? '#10b981' : (dark ? '#9ca3af' : '#64748b')
                    }}>
                      {actuatorStates['hydroponics_pump'] ? 'POWER ON' : 'POWER OFF'}
                    </span>
                  </div>
                  <div style={{ fontSize: 10, color: dark ? '#6b7280' : '#94a3b8', marginTop: 2 }}>
                    WiZ Plug • 192.168.0.53
                  </div>
                </div>

                {/* 2. Physical Vibration Level */}
                <div style={{
                  padding: '10px 14px', borderRadius: 8,
                  background: dark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.02)',
                  border: `1px solid ${dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)'}`
                }}>
                  <div style={{ fontSize: 10, color: dark ? '#9ca3af' : '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    2. Pipe Vibration Sensor
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Waves size={14} color={motorVibration?.isMotorRunning ? '#00ffff' : '#6b7280'} />
                    <span style={{ fontSize: 14, fontWeight: 800, color: motorVibration?.isMotorRunning ? '#00ffff' : (dark ? '#9ca3af' : '#64748b') }}>
                      {motorVibration?.vibrationMmS ?? 0.0} <span style={{ fontSize: 10, fontWeight: 600 }}>m/s&sup2;</span>
                    </span>
                  </div>
                  <div style={{ fontSize: 10, color: dark ? '#6b7280' : '#94a3b8', marginTop: 2 }}>
                    Intensity: <strong style={{ color: motorVibration?.isMotorRunning ? '#10b981' : '#9ca3af' }}>{motorVibration?.vibrationIntensity || 'NONE'}</strong> (Threshold: &ge; 1.50 m/s&sup2;)
                  </div>
                </div>

                {/* 3. Physical Flow / Rotation Verdict */}
                <div style={{
                  padding: '10px 14px', borderRadius: 8,
                  background: dark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.02)',
                  border: `1px solid ${dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)'}`
                }}>
                  <div style={{ fontSize: 10, color: dark ? '#9ca3af' : '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                    3. Physical Motor State
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Gauge size={14} color={motorVibration?.isMotorRunning ? '#10b981' : motorVibration?.health === 'FAULT_NO_VIBRATION' ? '#ef4444' : '#6b7280'} />
                    <span style={{
                      fontSize: 14, fontWeight: 800,
                      color: motorVibration?.isMotorRunning ? '#10b981' : motorVibration?.health === 'FAULT_NO_VIBRATION' ? '#ef4444' : (dark ? '#9ca3af' : '#64748b')
                    }}>
                      {motorVibration?.isMotorRunning ? 'PUMP ON' : 'STOPPED'}
                    </span>
                  </div>
                  <div style={{ fontSize: 10, color: dark ? '#6b7280' : '#94a3b8', marginTop: 2 }}>
                    Verified by Pipe Mounting
                  </div>
                </div>
              </div>

              {/* Dynamic Vibration Waveform Bar Visualizer */}
              <div style={{
                padding: '10px 14px', borderRadius: 8,
                background: dark ? 'rgba(0, 0, 0, 0.25)' : 'rgba(0, 0, 0, 0.03)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b', textTransform: 'uppercase' }}>
                    Real-Time Pipe Vibration Waveform:
                  </span>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 20 }}>
                    {[12, 18, 24, 15, 22, 28, 19, 26, 14, 20].map((h, idx) => {
                      const activeH = motorVibration?.isMotorRunning ? Math.min(20, Math.max(4, (h * (motorVibration?.vibrationMmS || 8)) / 10)) : 3;
                      return (
                        <div
                          key={idx}
                          style={{
                            width: 3,
                            height: activeH,
                            borderRadius: 1.5,
                            background: motorVibration?.isMotorRunning ? '#10b981' : (dark ? '#374151' : '#cbd5e1'),
                            transition: 'height 0.25s ease'
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Diagnostics Explanatory Message */}
                <div style={{ fontSize: 10, color: dark ? '#9ca3af' : '#64748b', textAlign: 'right' }}>
                  {motorVibration?.message || 'Ready for actuation.'}
                </div>
              </div>

              {/* Status Alert Banners */}
              {motorVibration?.health === 'FAULT_NO_VIBRATION' && (
                <div style={{
                  marginTop: 12, padding: '12px 16px', borderRadius: 8,
                  background: 'rgba(239, 68, 68, 0.15)', border: '1px solid #ef4444',
                  display: 'flex', alignItems: 'center', gap: 10
                }}>
                  <AlertTriangle size={20} color="#ef4444" style={{ flexShrink: 0 }} />
                  <div style={{ fontSize: 12, color: dark ? '#fca5a5' : '#b91c1c', lineHeight: 1.4 }}>
                    <strong>CRITICAL MALFUNCTION DETECTED:</strong> WiZ Smart Switch (192.168.0.53) power relay is <strong>ON</strong>, but pipe mechanical vibration is <strong>LOW/ZERO ({motorVibration?.vibrationMmS ?? 0.1} mm/s &lt; 3.5 mm/s threshold)</strong>. Motor is NOT circulating nutrient water! Check motor power connection, impeller blockage, or airlock failure.
                  </div>
                </div>
              )}

              {motorVibration?.health === 'RUNNING' && (
                <div style={{
                  marginTop: 12, padding: '12px 16px', borderRadius: 8,
                  background: 'rgba(16, 185, 129, 0.15)', border: '1px solid #10b981',
                  display: 'flex', alignItems: 'center', gap: 10
                }}>
                  <CheckCircle2 size={20} color="#10b981" style={{ flexShrink: 0 }} />
                  <div style={{ fontSize: 12, color: dark ? '#6ee7b7' : '#047857', lineHeight: 1.4 }}>
                    <strong>MOTOR CONFIRMED ACTIVE:</strong> Continuous heavy mechanical vibrations (<strong>{motorVibration?.vibrationMmS} mm/s RMS</strong>) verified by ARIES IoT v2 pipe sensor. Hydroponics circulation is running normally.
                  </div>
                </div>
              )}

              {/* Physical Vibration Sensor Verification & Simulation Controls */}
              <div style={{
                marginTop: 14, paddingTop: 14,
                borderTop: `1px solid ${dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)'}`,
                display: 'flex', flexDirection: 'column', gap: 10
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: dark ? '#9ca3af' : '#64748b' }}>
                    PHYSICAL MOTOR COUPLING / SENSOR OVERRIDE (Test Pipe Vibration Scenarios):
                  </span>
                  <span style={{ fontSize: 10, color: '#3b82f6', fontWeight: 700 }}>
                    Heavy Vibration Threshold: &gt; 3.5 mm/s
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <button
                    onClick={() => {
                      axios.post(`${BACKEND_URL}/api/actuations/12/vibration/coupling`, { coupled: true })
                        .then(res => { if (res.data?.data) setMotorVibration(res.data.data); })
                        .catch(() => {});
                    }}
                    style={{
                      padding: '6px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                      background: motorVibration?.isMotorRunning ? 'rgba(16, 185, 129, 0.25)' : (dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)'),
                      border: `1px solid ${motorVibration?.isMotorRunning ? '#10b981' : (dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)')}`,
                      color: motorVibration?.isMotorRunning ? '#10b981' : (dark ? '#9ca3af' : '#64748b'),
                      cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
                    🟢 Set Motor Spinning (8.2 mm/s Heavy Vibration)
                  </button>

                  <button
                    onClick={() => {
                      axios.post(`${BACKEND_URL}/api/actuations/12/vibration/coupling`, { coupled: false })
                        .then(res => { if (res.data?.data) setMotorVibration(res.data.data); })
                        .catch(() => {});
                    }}
                    style={{
                      padding: '6px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                      background: motorVibration?.health === 'FAULT_NO_VIBRATION' ? 'rgba(239, 68, 68, 0.25)' : (dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)'),
                      border: `1px solid ${motorVibration?.health === 'FAULT_NO_VIBRATION' ? '#ef4444' : (dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)')}`,
                      color: motorVibration?.health === 'FAULT_NO_VIBRATION' ? '#ef4444' : (dark ? '#9ca3af' : '#64748b'),
                      cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ef4444' }} />
                    🔴 Set Motor Stalled / Unplugged (0.1 mm/s No Vibration)
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
                    <span style={{ fontSize: 10, color: dark ? '#9ca3af' : '#64748b', fontWeight: 600 }}>Adjust Vibration:</span>
                    <input
                      type="range"
                      min="0"
                      max="12"
                      step="0.1"
                      value={motorVibration?.vibrationMmS ?? 0}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        axios.post(`${BACKEND_URL}/api/actuations/12/vibration`, { vibration: val })
                          .then(res => { if (res.data?.data) setMotorVibration(res.data.data); })
                          .catch(() => {});
                      }}
                      style={{ width: 90, cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: 11, fontWeight: 800, color: motorVibration?.isMotorRunning ? '#10b981' : '#ef4444', minWidth: 55 }}>
                      {motorVibration?.vibrationMmS ?? 0.0} mm/s
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
         ACTUATION EVENT STREAM LOG
         ================================================================= */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Zap size={16} color="#00ffff" />
            <span style={{ fontSize: 13, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
              Live ThingsBoard Command Dispatch Log
            </span>
          </div>
          <button
            onClick={() => setLogs([`[${new Date().toLocaleTimeString()}] Log cleared.`])}
            style={{
              padding: '3px 8px', borderRadius: 6,
              background: 'transparent', border: `1px solid ${dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'}`,
              color: dark ? '#9ca3af' : '#64748b', fontSize: 10, fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 4
            }}
          >
            <RotateCcw size={11} /> Clear Log
          </button>
        </div>

        <div style={{
          maxHeight: 180, overflowY: 'auto',
          background: dark ? '#111215' : '#f8fafc',
          borderRadius: 12, padding: 12,
          fontFamily: 'monospace', fontSize: 11,
          border: `1px solid ${dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)'}`,
          display: 'flex', flexDirection: 'column', gap: 6
        }}>
          {logs.map((log, idx) => (
            <div key={idx} style={{
              color: log.includes('EMERGENCY') || log.includes('❌') ? '#ef4444' : log.includes('ON / ENERGIZED') || log.includes('✅') ? '#10b981' : log.includes('⏳') ? '#38bdf8' : log.includes('⚠️') ? '#eab308' : (dark ? '#94a3b8' : '#475569')
            }}>
              {log}
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}

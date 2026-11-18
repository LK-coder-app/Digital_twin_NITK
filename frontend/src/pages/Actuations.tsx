import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import {
  Power, Droplets, Zap, ShieldAlert, RotateCcw,
  Sliders, Info, ArrowRight
} from 'lucide-react';
import { useTheme } from '../components/ThemeProvider';
import { useGlobalTopology } from '../components/layout/MainLayout';
import { getBackendUrl } from '../utils/apiUrl';

const BACKEND_URL = getBackendUrl();

interface ActuatorState {
  [key: string]: boolean;
}

export default function Actuations() {
  const { id } = useParams();
  const { globalTopologyId, topologies } = useGlobalTopology();
  const activeTopologyId = id || globalTopologyId;
  const { theme } = useTheme();
  const dark = theme === 'dark';

  const [currentTopology, setCurrentTopology] = useState<any>(null);
  const [actuatorStates, setActuatorStates] = useState<ActuatorState>({
    // Star / Line / Bus Inlet Pumps
    'inlet_pump_1': false,
    'inlet_pump_2': false,
    // Inlet Valves for Tank 1-4
    'tank_1_inlet_valve': false,
    'tank_2_inlet_valve': false,
    'tank_3_inlet_valve': false,
    'tank_4_inlet_valve': false,
    // Outlet Pumps for Tank 1-4
    'tank_1_outlet_pump': false,
    'tank_2_outlet_pump': false,
    'tank_3_outlet_pump': false,
    'tank_4_outlet_pump': false,
    // Hydroponics
    'hydroponics_pump': false,
  });

  const [logs, setLogs] = useState<string[]>([
    `[${new Date().toLocaleTimeString()}] Actuation controller initialized. Ready for command signals.`,
  ]);

  // Load topology details
  useEffect(() => {
    if (!activeTopologyId) return;

    // Check context first
    if (topologies && topologies.length > 0) {
      const found = topologies.find((t: any) => t.id.toString() === activeTopologyId.toString());
      if (found) {
        setCurrentTopology(found);
        return;
      }
    }

    // Fallback API fetch
    axios.get(`${BACKEND_URL}/api/topologies/${activeTopologyId}`)
      .then(res => setCurrentTopology(res.data))
      .catch(err => console.error('Failed to load topology for actuations:', err));
  }, [activeTopologyId, topologies]);

  const numId = Number(activeTopologyId);
  const topoName = (currentTopology?.name || '').toLowerCase();

  const isStar = numId === 1 || topoName.includes('star');
  const isLine = numId === 5 || topoName.includes('line');
  const isBus = numId === 6 || topoName.includes('bus');
  const isHydro = numId === 12 || topoName.includes('hydroponic');
  const isWater = isStar || isLine || isBus || (!isHydro && !topoName.includes('air') && !topoName.includes('garden'));

  const toggleActuator = (key: string, name: string) => {
    setActuatorStates(prev => {
      const nextVal = !prev[key];
      const time = new Date().toLocaleTimeString();
      const statusText = nextVal ? 'ON / ENERGIZED' : 'OFF / DE-ENERGIZED';
      setLogs(curr => [`[${time}] Actuation: "${name}" switched -> ${statusText}`, ...curr].slice(0, 40));
      return { ...prev, [key]: nextVal };
    });
  };

  const setGroupState = (keys: string[], targetState: boolean, groupLabel: string) => {
    setActuatorStates(prev => {
      const updated = { ...prev };
      keys.forEach(k => { updated[k] = targetState; });
      const time = new Date().toLocaleTimeString();
      setLogs(curr => [
        `[${time}] Batch Action: ${groupLabel} set to ${targetState ? 'ALL ON' : 'ALL OFF'}`,
        ...curr
      ].slice(0, 40));
      return updated;
    });
  };

  const emergencyStop = () => {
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
    setLogs(curr => [`[${time}] ⚠️ EMERGENCY STOP: All pumps, valves, and switches forced to OFF!`, ...curr].slice(0, 40));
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
  const renderActuatorButton = (
    key: string,
    buttonName: string,
    subtext: string,
    type: 'pump' | 'valve' | 'hydro'
  ) => {
    const isOn = Boolean(actuatorStates[key]);

    const activeColor = type === 'pump' ? '#00ffff' : type === 'valve' ? '#10b981' : '#22c55e';
    const activeBg = type === 'pump'
      ? (dark ? 'rgba(0,255,255,0.12)' : 'rgba(0,255,255,0.18)')
      : type === 'valve'
        ? (dark ? 'rgba(16,185,129,0.12)' : 'rgba(16,185,129,0.18)')
        : (dark ? 'rgba(34,197,94,0.12)' : 'rgba(34,197,94,0.18)');

    return (
      <div
        key={key}
        style={{
          background: dark ? '#22232a' : '#f8fafc',
          border: `1.5px solid ${isOn ? activeColor : (dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)')}`,
          borderRadius: 14,
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 12,
          position: 'relative',
          overflow: 'hidden',
          transition: 'all 0.18s ease',
          boxShadow: isOn ? `0 0 16px ${isOn ? (dark ? 'rgba(0,255,255,0.15)' : 'rgba(0,255,255,0.25)') : 'none'}` : 'none',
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
              color: isOn ? activeColor : (dark ? '#9ca3af' : '#6b7280'),
              border: `1px solid ${isOn ? activeColor : (dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)')}`,
              transition: 'all 0.18s ease'
            }}>
              {type === 'valve' ? <Droplets size={18} /> : <Power size={18} />}
            </div>
            <div>
              <div style={{
                fontSize: 14, fontWeight: 800,
                color: dark ? '#f0f0f2' : '#17181c',
                letterSpacing: '-0.2px'
              }}>
                {buttonName}
              </div>
              <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b', marginTop: 1 }}>
                {subtext}
              </div>
            </div>
          </div>

          {/* Status Indicator LED */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '3px 8px', borderRadius: 6,
            background: isOn ? (dark ? 'rgba(16,185,129,0.15)' : 'rgba(16,185,129,0.15)') : (dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)'),
            border: `1px solid ${isOn ? '#10b981' : (dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)')}`,
          }}>
            <span style={{
              width: 6, height: 6, borderRadius: '50%',
              background: isOn ? '#10b981' : (dark ? '#6b7280' : '#9ca3af'),
              boxShadow: isOn ? '0 0 8px #10b981' : 'none'
            }} />
            <span style={{
              fontSize: 10, fontWeight: 800,
              color: isOn ? '#10b981' : (dark ? '#9ca3af' : '#6b7280'),
              textTransform: 'uppercase'
            }}>
              {isOn ? (type === 'valve' ? 'OPEN' : 'RUNNING') : (type === 'valve' ? 'CLOSED' : 'STOPPED')}
            </span>
          </div>
        </div>

        {/* Big Switch Push Button */}
        <button
          onClick={() => toggleActuator(key, buttonName)}
          style={{
            width: '100%', height: 42, borderRadius: 10,
            border: `1px solid ${isOn ? activeColor : (dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)')}`,
            background: isOn
              ? (type === 'pump' ? 'linear-gradient(135deg, #00ffff 0%, #0284c7 100%)' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)')
              : (dark ? '#1c1d22' : '#ffffff'),
            color: isOn ? '#000000' : (dark ? '#f0f0f2' : '#17181c'),
            fontWeight: 800, fontSize: 13,
            cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            boxShadow: isOn ? `0 4px 14px ${type === 'pump' ? 'rgba(0,255,255,0.30)' : 'rgba(16,185,129,0.30)'}` : 'none',
            transition: 'all 0.15s ease',
          }}
          onMouseDown={e => { (e.currentTarget as HTMLElement).style.transform = 'scale(0.98)'; }}
          onMouseUp={e => { (e.currentTarget as HTMLElement).style.transform = 'scale(1)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'scale(1)'; }}
        >
          <Power size={15} strokeWidth={2.5} />
          <span>{isOn ? `STOP ${buttonName.toUpperCase()}` : `START ${buttonName.toUpperCase()}`}</span>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                Hardware Actuation & Control Panel
              </span>
              <span style={{
                fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 6,
                background: 'rgba(0,255,255,0.12)', border: '1px solid #00ffff', color: '#00ffff'
              }}>
                MANUAL CONTROL READY
              </span>
            </div>
            <div style={{ fontSize: 12, color: dark ? '#9ca3af' : '#64748b', marginTop: 2 }}>
              {currentTopology?.name || 'Active Testbed'} • Actuation commands & physical relay control interface
            </div>
          </div>
        </div>

        {/* Global Emergency Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={emergencyStop}
            style={{
              height: 38, padding: '0 16px', borderRadius: 10,
              background: '#ef4444', border: 'none', color: '#ffffff',
              fontWeight: 800, fontSize: 12, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
              boxShadow: '0 4px 14px rgba(239,68,68,0.35)',
              transition: 'all 0.15s ease'
            }}
          >
            <ShieldAlert size={16} />
            <span>EMERGENCY ALL STOP</span>
          </button>
        </div>
      </div>

      {/* Information note on future wiring */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '10px 16px', borderRadius: 12,
        background: dark ? 'rgba(0,255,255,0.06)' : 'rgba(2,132,199,0.06)',
        border: `1px solid ${dark ? 'rgba(0,255,255,0.18)' : 'rgba(2,132,199,0.18)'}`,
        color: dark ? '#93c5fd' : '#0369a1',
        fontSize: 12, fontWeight: 600
      }}>
        <Info size={16} flex-shrink="0" />
        <span>
          Actuation interface buttons are fully initialized with interactive state toggling. Hardware PLC / MQTT broker connections will be mapped in the subsequent phase.
        </span>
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
                  Primary high-pressure inflow feed motors
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setGroupState(isStar ? ['inlet_pump_1', 'inlet_pump_2'] : ['inlet_pump_1'], true, 'Inlet Pumps')}
                  style={{
                    padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                    background: 'rgba(0,255,255,0.12)', border: '1px solid #00ffff', color: '#00ffff', cursor: 'pointer'
                  }}
                >
                  Start All Inlets
                </button>
                <button
                  onClick={() => setGroupState(isStar ? ['inlet_pump_1', 'inlet_pump_2'] : ['inlet_pump_1'], false, 'Inlet Pumps')}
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
              {renderActuatorButton('inlet_pump_1', 'Inlet Pump 1', 'Main Feed Submersible Motor • 230V', 'pump')}
              {isStar && renderActuatorButton('inlet_pump_2', 'Inlet Pump 2', 'Secondary Auxiliary Feed Motor • 230V', 'pump')}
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
                  Electromechanical isolation valves controlling inflow into sub-tanks
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setGroupState(['tank_1_inlet_valve', 'tank_2_inlet_valve', 'tank_3_inlet_valve', 'tank_4_inlet_valve'], true, 'Inlet Valves')}
                  style={{
                    padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                    background: 'rgba(16,185,129,0.12)', border: '1px solid #10b981', color: '#10b981', cursor: 'pointer'
                  }}
                >
                  Open All Valves
                </button>
                <button
                  onClick={() => setGroupState(['tank_1_inlet_valve', 'tank_2_inlet_valve', 'tank_3_inlet_valve', 'tank_4_inlet_valve'], false, 'Inlet Valves')}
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
              {renderActuatorButton('tank_1_inlet_valve', 'Tank-1 Inlet Valve', 'Solenoid Actuator • Sub-Tank 1 Inlet', 'valve')}
              {renderActuatorButton('tank_2_inlet_valve', 'Tank-2 Inlet Valve', 'Solenoid Actuator • Sub-Tank 2 Inlet', 'valve')}
              {renderActuatorButton('tank_3_inlet_valve', 'Tank-3 Inlet Valve', 'Solenoid Actuator • Sub-Tank 3 Inlet', 'valve')}
              {renderActuatorButton('tank_4_inlet_valve', 'Tank-4 Inlet Valve', 'Solenoid Actuator • Sub-Tank 4 Inlet', 'valve')}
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
                  Dedicated drainage and discharge pumps for sub-tanks
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setGroupState(['tank_1_outlet_pump', 'tank_2_outlet_pump', 'tank_3_outlet_pump', 'tank_4_outlet_pump'], true, 'Outlet Pumps')}
                  style={{
                    padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                    background: 'rgba(0,255,255,0.12)', border: '1px solid #00ffff', color: '#00ffff', cursor: 'pointer'
                  }}
                >
                  Start All Outlets
                </button>
                <button
                  onClick={() => setGroupState(['tank_1_outlet_pump', 'tank_2_outlet_pump', 'tank_3_outlet_pump', 'tank_4_outlet_pump'], false, 'Outlet Pumps')}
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
              {renderActuatorButton('tank_1_outlet_pump', 'Tank-1 Outlet Pump', 'Discharge Pump Motor • Sub-Tank 1 Outlet', 'pump')}
              {renderActuatorButton('tank_2_outlet_pump', 'Tank-2 Outlet Pump', 'Discharge Pump Motor • Sub-Tank 2 Outlet', 'pump')}
              {renderActuatorButton('tank_3_outlet_pump', 'Tank-3 Outlet Pump', 'Discharge Pump Motor • Sub-Tank 3 Outlet', 'pump')}
              {renderActuatorButton('tank_4_outlet_pump', 'Tank-4 Outlet Pump', 'Discharge Pump Motor • Sub-Tank 4 Outlet', 'pump')}
            </div>
          </div>

        </div>
      ) : isHydro ? (
        /* =================================================================
           HYDROPONICS ACTUATION SECTION (1 PUMP SWITCH)
           ================================================================= */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <span style={{ fontSize: 14, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
                  Hydroponics Circulation & Nutrient Delivery (1 Channel)
                </span>
                <div style={{ fontSize: 11, color: dark ? '#9ca3af' : '#64748b' }}>
                  Single primary pump controlling nutrient circulation across hydroponic channels
                </div>
              </div>
            </div>

            <div style={{ maxWidth: 420 }}>
              {renderActuatorButton('hydroponics_pump', 'Start Pump', 'Submersible Hydroponic Nutrient Pump • 24V DC', 'hydro')}
            </div>
          </div>
        </div>
      ) : (
        /* =================================================================
           OTHER TESTBEDS (AIR QUALITY / PASSIVE SENSORS)
           ================================================================= */
        <div style={{
          ...cardStyle, display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', padding: '40px 20px', textAlign: 'center', gap: 14
        }}>
          <div style={{
            width: 54, height: 54, borderRadius: 16,
            background: dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: dark ? '#9ca3af' : '#64748b'
          }}>
            <Sliders size={26} />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: dark ? '#f0f0f2' : '#17181c' }}>
              No Direct Physical Actuators for {currentTopology?.name || 'this testbed'}
            </div>
            <div style={{ fontSize: 12.5, color: dark ? '#9ca3af' : '#64748b', maxWidth: 460, marginTop: 4 }}>
              This environment operates as a passive telemetry monitoring station. Select a Water Distribution testbed (Star, Line, Bus) or Hydroponics to inspect and command physical pump and valve actuators.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Link
              to="/actuations/1"
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 14px', borderRadius: 10,
                background: 'rgba(0,255,255,0.12)', border: '1px solid #00ffff',
                color: '#00ffff', textDecoration: 'none', fontSize: 12, fontWeight: 700
              }}
            >
              Star Topology Actuations <ArrowRight size={14} />
            </Link>
            <Link
              to="/actuations/5"
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 14px', borderRadius: 10,
                background: dark ? '#22232a' : '#f1f5f9', border: `1px solid ${dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'}`,
                color: dark ? '#f0f0f2' : '#17181c', textDecoration: 'none', fontSize: 12, fontWeight: 700
              }}
            >
              Line Topology Actuations <ArrowRight size={14} />
            </Link>
            <Link
              to="/actuations/6"
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 14px', borderRadius: 10,
                background: dark ? '#22232a' : '#f1f5f9', border: `1px solid ${dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'}`,
                color: dark ? '#f0f0f2' : '#17181c', textDecoration: 'none', fontSize: 12, fontWeight: 700
              }}
            >
              Bus Topology Actuations <ArrowRight size={14} />
            </Link>
            <Link
              to="/actuations/12"
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 14px', borderRadius: 10,
                background: 'rgba(16,185,129,0.12)', border: '1px solid #10b981',
                color: '#10b981', textDecoration: 'none', fontSize: 12, fontWeight: 700
              }}
            >
              Hydroponics Actuations <ArrowRight size={14} />
            </Link>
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
              Live Actuator Command Dispatch Log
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
              color: log.includes('EMERGENCY') ? '#ef4444' : log.includes('ON / ENERGIZED') ? '#10b981' : (dark ? '#94a3b8' : '#475569')
            }}>
              {log}
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}

import { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams } from 'react-router-dom';
import { useGlobalTopology } from '../components/layout/MainLayout';
import HydroponicsSimulation from './hydro/Analytics';
import IndoorAirQualitySimulation from './air-quality/IndoorAirQualitySimulation';
import OutdoorAirQualitySimulation from './air-quality/OutdoorAirQualitySimulation';
import SmartGardenSimulation from './smart-garden/SmartGardenSimulation';
import WaterDistributionLiveAnalytics from './WaterDistributionLiveAnalytics';
import { BACKEND_URL } from '@/utils/apiUrl';

type TestbedType = 'hydro' | 'indoor_air' | 'outdoor_air' | 'smart_garden' | 'water';

function detectTestbedType(topo: any, id: string | number | null): TestbedType {
  const numId = Number(id);
  if (numId === 12) return 'hydro';
  if (numId === 14) return 'smart_garden';
  if (numId === 15 || numId === 16) return 'outdoor_air';
  if (numId === 17 || numId === 18) return 'indoor_air';

  const name = (topo?.name || '').toLowerCase();
  if (name.includes('hydroponic')) return 'hydro';
  if (name.includes('indoor')) return 'indoor_air';
  if (name.includes('outdoor')) return 'outdoor_air';
  if (name.includes('garden')) return 'smart_garden';

  return 'water';
}

export default function Analytics() {
  const { id } = useParams();
  const { globalTopologyId, topologies } = useGlobalTopology();
  const activeTopologyId = id || globalTopologyId;
  const [testbedType, setTestbedType] = useState<TestbedType | null>(null);

  useEffect(() => {
    if (!activeTopologyId) {
      setTestbedType('water');
      return;
    }

    // 1. Try to check preloaded topologies context synchronously
    if (topologies && topologies.length > 0) {
      const currentTopo = topologies.find((t: any) => t.id.toString() === activeTopologyId.toString());
      if (currentTopo) {
        setTestbedType(detectTestbedType(currentTopo, activeTopologyId));
        return;
      }
    }

    // 2. Fallback to API if context hasn't loaded yet
    let cancelled = false;
    axios.get(`${BACKEND_URL}/api/topologies/${activeTopologyId}`)
      .then(res => {
        if (!cancelled) {
          setTestbedType(detectTestbedType(res.data, activeTopologyId));
        }
      })
      .catch(err => {
        console.error(err);
        if (!cancelled) setTestbedType('water');
      });
    return () => { cancelled = true; };
  }, [activeTopologyId, topologies]);

  if (testbedType === null) {
    return (
      <div className="h-full flex items-center justify-center bg-background">
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          border: '3px solid rgba(0,255,255,0.20)',
          borderTopColor: '#00ffff',
          animation: 'spin 0.8s linear infinite',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // Hydroponics testbed — left completely untouched
  if (testbedType === 'hydro') {
    return <HydroponicsSimulation />;
  }

  // Indoor Air Quality testbed
  if (testbedType === 'indoor_air') {
    return <IndoorAirQualitySimulation globalTopologyId={activeTopologyId} />;
  }

  // Outdoor Air Quality testbed
  if (testbedType === 'outdoor_air') {
    return <OutdoorAirQualitySimulation globalTopologyId={activeTopologyId} />;
  }

  // Smart Garden testbed
  if (testbedType === 'smart_garden') {
    return <SmartGardenSimulation globalTopologyId={activeTopologyId} />;
  }

  // Water Distribution testbed (Star, Line, Bus)
  return <WaterDistributionLiveAnalytics globalTopologyId={activeTopologyId} />;
}

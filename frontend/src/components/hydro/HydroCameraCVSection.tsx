import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Camera, RefreshCw, Maximize2, Sparkles, Cpu, Play, Square,
  ShieldAlert, Activity, ChevronRight, ExternalLink, Radio,
  GitMerge, Check, Sliders, X, Leaf
} from 'lucide-react';
import { getBackendUrl } from '../../utils/apiUrl';

const BACKEND_URL = getBackendUrl();
const RASP_CAM1_DIRECT_URL = 'http://192.168.0.30:8086';
const RASP_CAM2_DIRECT_URL = 'http://192.168.0.30:8085';

// All 120 Canonical Plant IDs (3 Layers x 5 Tubes x 8 Holes)
const ALL_PLANT_IDS: string[] = [];
for (let l = 1; l <= 3; l++) {
  for (let t = 1; t <= 5; t++) {
    for (let h = 1; h <= 8; h++) {
      ALL_PLANT_IDS.push(`P_L${l}_T${t}_${String(h).padStart(2, '0')}`);
    }
  }
}

export interface CameraSpec {
  cam_id: string;
  name: string;
  layer_number: number;
  tube_number: number;
  role: string;
  angle: string;
  is_hardware: boolean;
  ip_address: string;
  port: number;
  status: 'online' | 'simulated' | 'offline';
  stream_url: string;
  fps: number;
  resolution: string;
  canopy_coverage_pct: number;
  avg_health: number;
  chlorosis_detected: boolean;
  necrosis_detected: boolean;
  pipes_detected?: number;
  total_holes_detected?: number;
  empty_holes_detected?: number;
  plants_detected?: number;
  detected_slots?: Array<{
    slot_number: number;
    plant_id?: string;
    status: 'planted' | 'empty';
    plant_assigned?: boolean;
    note?: string;
    health_score?: number;
    confidence?: number;
    box?: [number, number, number, number];
  }>;
}

interface HydroCameraCVSectionProps {
  onSelectPlantIn3D?: (plantId: string) => void;
  selectedCamId?: string;
}

export const HydroCameraCVSection: React.FC<HydroCameraCVSectionProps> = ({
  onSelectPlantIn3D,
  selectedCamId: initialCamId
}) => {
  const [cameras, setCameras] = useState<CameraSpec[]>([]);
  const [activeCamId, setActiveCamId] = useState<string>(initialCamId || 'cam_L1_A');
  const [selectedLayer, setSelectedLayer] = useState<number | 'all'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'focus'>('grid');
  const [showCvOverlay, setShowCvOverlay] = useState<boolean>(true);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [liveStreamActive, setLiveStreamActive] = useState<boolean>(true);
  const [streamError, setStreamError] = useState<boolean>(false);
  const [liveTick, setLiveTick] = useState<number>(0);
  const [summary, setSummary] = useState<any>(null);

  // Multi-Camera Mapping State
  const [allMappings, setAllMappings] = useState<Record<string, Record<number, string>>>({});
  const [overlappingPlants, setOverlappingPlants] = useState<Array<{ plant_id: string; cameras: string[] }>>([]);
  const [showMappingModal, setShowMappingModal] = useState<boolean>(false);
  const [selectedMappingCamId, setSelectedMappingCamId] = useState<string>(activeCamId);
  const [activeSlotMapping, setActiveSlotMapping] = useState<Record<number, string>>({});
  const [isSavingMapping, setIsSavingMapping] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Multi-Crop AI Phenotyping Modal State
  const [showCropAiModal, setShowCropAiModal] = useState<boolean>(false);
  const [selectedAiCrop, setSelectedAiCrop] = useState<'coriander' | 'lettuce' | 'basil' | 'spinach' | 'tomato'>('coriander');
  const [selectedDiagnoseCamId, setSelectedDiagnoseCamId] = useState<string>('cam_L1_A');
  const [aiPhenotypeData, setAiPhenotypeData] = useState<any>(null);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);

  const handleRunCropPhenotyping = async (crop?: string, camId?: string) => {
    setIsAiLoading(true);
    try {
      const targetCrop = crop || selectedAiCrop;
      const targetCam = camId || selectedDiagnoseCamId;
      const res = await axios.post(`${BACKEND_URL}/api/hydro/cv/diagnose`, {
        crop: targetCrop,
        camera_id: targetCam
      });
      setAiPhenotypeData(res.data);
    } catch (err) {
      console.error('Failed to run crop phenotyping:', err);
    } finally {
      setIsAiLoading(false);
    }
  };

  // Fetch cameras, summary, and slot mappings
  const fetchCameraData = async () => {
    try {
      const [camsRes, summaryRes, mappingsRes] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/hydro/cameras`),
        axios.get(`${BACKEND_URL}/api/hydro/cv/summary`),
        axios.get(`${BACKEND_URL}/api/hydro/cameras/mappings`)
      ]);
      setCameras(camsRes.data);
      setSummary(summaryRes.data);
      if (mappingsRes.data) {
        setAllMappings(mappingsRes.data.mappings || {});
        setOverlappingPlants(mappingsRes.data.overlapping_plants || []);
      }
    } catch (err) {
      console.error('Failed to fetch camera feeds:', err);
    }
  };

  useEffect(() => {
    fetchCameraData();
    const interval = setInterval(fetchCameraData, 4000);
    return () => clearInterval(interval);
  }, []);

  // Sync activeSlotMapping when mapping modal camera changes
  useEffect(() => {
    if (allMappings[selectedMappingCamId]) {
      setActiveSlotMapping({ ...allMappings[selectedMappingCamId] });
    } else {
      const cam = cameras.find((c) => c.cam_id === selectedMappingCamId);
      const initial: Record<number, string> = {};
      cam?.detected_slots?.forEach((s) => {
        if (s.plant_id) initial[s.slot_number] = s.plant_id;
      });
      setActiveSlotMapping(initial);
    }
  }, [selectedMappingCamId, allMappings, cameras]);

  // Periodic frame refresher (auto-increments every 1.5s)
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTick((t) => t + 1);
    }, 1500);
    return () => clearInterval(timer);
  }, []);

  const handleTriggerScan = async () => {
    setIsScanning(true);
    try {
      await axios.post(`${BACKEND_URL}/api/hydro/cv/scan`);
      await fetchCameraData();
      setLiveTick((t) => t + 1);
    } catch (err) {
      console.error('Scan failed:', err);
    } finally {
      setIsScanning(false);
    }
  };

  const handleSaveMapping = async (camId: string) => {
    setIsSavingMapping(true);
    try {
      await axios.post(`${BACKEND_URL}/api/hydro/cameras/${camId}/mapping`, {
        mapping: activeSlotMapping
      });
      setSaveSuccessMsg(`Plant ID mapping synced for ${camId}! Dual-camera deduplication & fusion active.`);
      setTimeout(() => setSaveSuccessMsg(null), 4000);
      await fetchCameraData();
    } catch (err: any) {
      console.error('Failed to save mapping:', err);
      alert('Failed to save mapping: ' + (err.response?.data?.error || err.message));
    } finally {
      setIsSavingMapping(false);
    }
  };

  const filteredCameras = selectedLayer === 'all'
    ? cameras
    : cameras.filter((c) => c.layer_number === selectedLayer);

  const activeCam = cameras.find((c) => c.cam_id === activeCamId) || cameras[0] || {
    cam_id: 'cam_L1_A',
    name: 'Layer 1 — Cam A (West Nursery)',
    layer_number: 1,
    tube_number: 1,
    role: 'Seedling & Foliar Expansion Tracking',
    angle: 'Overhead 90° Nadir',
    is_hardware: true,
    ip_address: '192.168.0.44',
    port: 8085,
    status: 'online',
    stream_url: '/api/hydro/cameras/cam_L1_A/stream',
    fps: 15,
    resolution: '1280x720',
    canopy_coverage_pct: 38.4,
    avg_health: 96.2,
    chlorosis_detected: false,
    necrosis_detected: false
  };

  // Check if a plant ID is observed by multiple cameras
  const getOverlappingCameras = (pid?: string, currentCam?: string): string[] => {
    if (!pid) return [];
    const cams: string[] = [];
    Object.entries(allMappings).forEach(([cid, slotMap]) => {
      if (cid !== currentCam && Object.values(slotMap).includes(pid)) {
        cams.push(cid);
      }
    });
    return cams;
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#0b1015] text-slate-100 overflow-hidden font-sans select-none">
      {/* ── Top Surveillance Bar ── */}
      <div className="px-5 py-2.5 bg-[#101722] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400">
            <Camera size={18} className="animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold tracking-wide uppercase text-white">
                Foliar Phenotyping Computer Vision Surveillance
              </h2>
              <span className="px-2 py-0.5 text-[9px] font-bold rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <Radio size={10} className="animate-ping" />
                4 Cameras Online
              </span>
              {summary && summary.dual_camera_plants_count > 0 && (
                <span className="px-2 py-0.5 text-[9px] font-bold rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                  <GitMerge size={10} />
                  {summary.dual_camera_plants_count} Dual-Cam Fused (Deduplicated)
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
              <span className="font-semibold text-emerald-300">RPi 5 Node @ 192.168.0.44:8085</span>
              <span>•</span>
              <span>Dynamic FOV Slot Detection &amp; ExG Foliar Phenotyping</span>
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Layer Filter Pills */}
          <div className="flex bg-slate-900/90 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
            <button
              onClick={() => setSelectedLayer('all')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                selectedLayer === 'all' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              All Layers (4)
            </button>
            <button
              onClick={() => setSelectedLayer(1)}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                selectedLayer === 1 ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              L1 Nursery
            </button>
            <button
              onClick={() => setSelectedLayer(2)}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                selectedLayer === 2 ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              L2 Veg
            </button>
          </div>

          {/* Plant ID Calibration Button */}
          <button
            onClick={() => {
              setSelectedMappingCamId(activeCamId);
              setShowMappingModal(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-950/80 hover:bg-cyan-900/80 border border-cyan-500/40 text-cyan-300 text-xs font-bold transition-all cursor-pointer shadow-sm"
            title="Configure Plant IDs for detected slots in camera view"
          >
            <GitMerge size={13} className="text-cyan-400" />
            <span>FOV Plant ID Mapping</span>
          </button>

          {/* CV Overlay Toggle */}
          <button
            onClick={() => setShowCvOverlay(!showCvOverlay)}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
              showCvOverlay
                ? 'bg-cyan-950/80 border-cyan-500/40 text-cyan-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles size={12} />
            CV HUD: {showCvOverlay ? 'ON' : 'OFF'}
          </button>

          {/* Multi-Crop AI Phenotyping Modal Trigger */}
          <button
            onClick={() => {
              setShowCropAiModal(true);
              handleRunCropPhenotyping(selectedAiCrop);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-950/40 transition-all cursor-pointer"
          >
            <Sparkles size={12} />
            Multi-Crop AI Diagnostics
          </button>

          {/* Trigger Scan Button */}
          <button
            onClick={handleTriggerScan}
            disabled={isScanning}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-md shadow-emerald-950/40 transition-all disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={12} className={isScanning ? 'animate-spin' : ''} />
            {isScanning ? 'Inferencing...' : 'Run CV Scan'}
          </button>
        </div>
      </div>

      {/* ── Real-Time Diagnostic Alert Banner ── */}
      {summary && (summary.chlorosis_alerts > 0 || summary.necrosis_alerts > 0) && (
        <div className="bg-amber-950/40 border-b border-amber-600/30 px-5 py-2 flex items-center justify-between gap-4 text-xs shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="p-1 rounded-md bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <ShieldAlert size={14} />
            </span>
            <span className="font-semibold text-amber-200">
              Clinical CV Phenotype Detections:
            </span>
            {summary.chlorosis_alerts > 0 && (
              <span
                onClick={() => onSelectPlantIn3D?.('P_L2_T1_02')}
                className="px-2 py-0.5 rounded bg-yellow-500/20 text-yellow-300 font-bold border border-yellow-500/30 cursor-pointer hover:bg-yellow-500/30 transition-colors"
                title="Click to view in 3D"
              >
                ⚠️ Layer 2 (Tube 1): Chlorosis Detected (P_L2_T1_02 @ 22.4% foliar yellowing)
              </span>
            )}
            {summary.necrosis_alerts > 0 && (
              <span
                onClick={() => onSelectPlantIn3D?.('P_L3_T2_03')}
                className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30 cursor-pointer hover:bg-rose-500/30 transition-colors"
                title="Click to view in 3D"
              >
                🚨 Layer 3 (Tube 2): Tipburn Necrosis Detected (P_L3_T2_03 @ 14.8% tissue death)
              </span>
            )}
          </div>
          <button
            onClick={() => onSelectPlantIn3D?.('P_L2_T1_02')}
            className="flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-bold cursor-pointer transition-colors whitespace-nowrap"
          >
            Locate in 3D Canopy Field <ChevronRight size={14} />
          </button>
        </div>
      )}

      {/* ── Separate Rasp Camera Feed Selector Bar ── */}
      <div className="bg-slate-900/70 border-b border-slate-800/80 px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Separate Feeds:
          </span>
          <button
            onClick={() => setViewMode('grid')}
            className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-cyan-600 text-white shadow'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            All Cameras Grid
          </button>
          {cameras.map((cam, idx) => (
            <button
              key={cam.cam_id}
              onClick={() => {
                setActiveCamId(cam.cam_id);
                setViewMode('focus');
              }}
              className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'focus' && activeCamId === cam.cam_id
                  ? 'bg-emerald-600 text-white shadow'
                  : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 border border-slate-700/70'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${cam.status === 'online' ? 'bg-emerald-300 animate-pulse' : 'bg-cyan-400'}`} />
              <span>Rasp Camera {idx + 1} Feed</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'cam_L1_A', label: 'Rasp Cam 1 Stream' },
            { id: 'cam_L1_B', label: 'Rasp Cam 2 Stream' },
            { id: 'cam_L2_A', label: 'Rasp Cam 3 Stream' },
            { id: 'cam_L2_B', label: 'Rasp Cam 4 Stream' },
          ].map((s) => (
            <a
              key={s.id}
              href={`${BACKEND_URL}/api/hydro/cameras/${s.id}/stream`}
              target="_blank"
              rel="noreferrer"
              className="group relative px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:from-emerald-400 hover:via-teal-400 hover:to-cyan-400 text-slate-950 text-xs font-extrabold tracking-wide flex items-center gap-1.5 border border-emerald-200/40 shadow-[0_0_12px_rgba(20,184,166,0.35)] hover:shadow-[0_0_18px_rgba(34,211,238,0.55)] transition-all duration-200 hover:-translate-y-0.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse" />
              <ExternalLink size={12} className="transition-transform group-hover:scale-110" />
              <span>{s.label}</span>
            </a>
          ))}
        </div>
      </div>

      {/* ── Main Camera Matrix / Feeds ── */}
      <div className="flex-1 p-4 overflow-y-auto">
        {viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
            {filteredCameras.map((cam) => {
              const isRpiHardware = cam.is_hardware;
              const hasAlert = cam.chlorosis_detected || cam.necrosis_detected;

              // Check if camera has dual-camera slots
              const camSlots = cam.detected_slots || [];
              const hasOverlap = camSlots.some((s) => {
                const overlaps = getOverlappingCameras(s.plant_id, cam.cam_id);
                return overlaps.length > 0;
              });

              return (
                <div
                  key={cam.cam_id}
                  onClick={() => {
                    setActiveCamId(cam.cam_id);
                    setViewMode('focus');
                  }}
                  className={`group relative rounded-2xl overflow-hidden border bg-[#111923] cursor-pointer transition-all duration-200 hover:shadow-xl hover:border-cyan-500/50 ${
                    hasAlert ? 'border-amber-500/50 shadow-amber-950/20' : 'border-slate-800'
                  }`}
                >
                  {/* Camera Header Tag */}
                  <div className="p-3 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          cam.status === 'online' ? 'bg-emerald-400 animate-pulse' : 'bg-cyan-400'
                        }`}
                      />
                      <span className="font-bold text-slate-200 tracking-wide">{cam.name}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {hasOverlap && (
                        <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-0.5">
                          <GitMerge size={9} /> Dual-Cam
                        </span>
                      )}
                      {isRpiHardware ? (
                        <span className="px-2 py-0.5 text-[9px] font-extrabold uppercase rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                          <Cpu size={10} /> RPi 5 Live
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[9px] font-bold uppercase rounded bg-slate-800 text-slate-400">
                          Simulated
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Video Screen / Feed */}
                  <div className="relative aspect-video w-full bg-black/60 flex items-center justify-center overflow-hidden">
                    <img
                      src={`${BACKEND_URL}/api/hydro/cameras/${cam.cam_id}/snapshot?k=${liveTick}&overlay=${showCvOverlay}`}
                      alt={cam.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      loading="lazy"
                    />

                    {/* HUD Status Badge in corner */}
                    <div className="absolute bottom-2 left-2 px-2.5 py-1 bg-black/85 backdrop-blur-md rounded-lg text-[10px] font-mono border border-white/10 flex items-center gap-2">
                      <span className="text-cyan-400 font-bold">{cam.cam_id}</span>
                      <span className="text-slate-400">|</span>
                      <span>Health: <strong className="text-emerald-300">{cam.avg_health}%</strong></span>
                    </div>

                    {/* Condition badge */}
                    {cam.chlorosis_detected && (
                      <div className="absolute top-2 right-2 px-2 py-0.5 bg-yellow-500/90 text-black font-extrabold text-[10px] rounded shadow">
                        CHLOROSIS
                      </div>
                    )}
                    {cam.necrosis_detected && (
                      <div className="absolute top-2 right-2 px-2 py-0.5 bg-rose-500/90 text-white font-extrabold text-[10px] rounded shadow animate-pulse">
                        NECROSIS
                      </div>
                    )}

                    {/* Hover expand button */}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <button className="px-3 py-1.5 rounded-full bg-cyan-600 text-white text-xs font-bold shadow-lg flex items-center gap-1">
                        <Maximize2 size={13} /> View Full Feed &amp; Calibration
                      </button>
                    </div>
                  </div>

                  {/* Camera Quick Stats Footer */}
                  <div className="p-3 bg-slate-900/60 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                      <span>FOV: {cam.angle}</span>
                    </span>
                    <span className="font-semibold text-slate-300">
                      {cam.plants_detected ?? 0} Plants • {cam.empty_holes_detected ?? 0} Holes • {cam.resolution}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* ── Focus View for Active Camera ── */
          <div className="w-full h-full flex flex-col lg:flex-row gap-4">
            {/* Big Video Stream Window */}
            <div className="flex-1 bg-black rounded-2xl overflow-hidden border border-slate-800 relative flex flex-col">
              <div className="p-3 bg-[#111923] border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setViewMode('grid')}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
                  >
                    ← Back to 4-Cam Grid
                  </button>
                  <span className="font-bold text-white text-sm">{activeCam.name}</span>
                  {activeCam.cam_id === 'cam_L1_A' ? (
                    <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                      <Cpu size={11} /> Rasp Camera 1 • Basil Saplings CV
                    </span>
                  ) : activeCam.cam_id === 'cam_L1_B' ? (
                    <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                      <Cpu size={11} /> Rasp Camera 2 • Slot Surveillance
                    </span>
                  ) : null}
                </div>

                {/* Quick Multi-Camera Toggle */}
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
                  {[
                    { id: 'cam_L1_A', label: '1. Rasp Cam 1' },
                    { id: 'cam_L1_B', label: '2. Rasp Cam 2' },
                    { id: 'cam_L2_A', label: '3. Rasp Cam 3' },
                    { id: 'cam_L2_B', label: '4. Rasp Cam 4' },
                  ].map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setActiveCamId(c.id)}
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        activeCam.cam_id === c.id
                          ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-slate-950 shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSelectedMappingCamId(activeCam.cam_id);
                      setShowMappingModal(true);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
                  >
                    <Sliders size={12} /> Calibrate Plant IDs
                  </button>

                  <button
                    onClick={() => setLiveStreamActive(!liveStreamActive)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      liveStreamActive ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {liveStreamActive ? <Play size={12} /> : <Square size={12} />}
                    {liveStreamActive ? 'Live Active' : 'Paused'}
                  </button>

                  {(activeCam.cam_id === 'cam_L1_A' || activeCam.cam_id === 'cam_L1_B' || activeCam.cam_id === 'cam_L2_A' || activeCam.cam_id === 'cam_L2_B') && (
                    <a
                      href={
                        activeCam.cam_id === 'cam_L1_A'
                          ? `${RASP_CAM1_DIRECT_URL}/stream`
                          : activeCam.cam_id === 'cam_L1_B'
                          ? `${RASP_CAM2_DIRECT_URL}/frame/cam_L1_A`
                          : activeCam.cam_id === 'cam_L2_A'
                          ? 'http://192.168.0.30:8087/stream'
                          : 'http://192.168.0.30:8088/stream'
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:from-emerald-400 hover:via-teal-400 hover:to-cyan-400 text-slate-950 text-xs font-extrabold shadow-[0_0_10px_rgba(20,184,166,0.35)] transition-all"
                      title={`Open direct ${activeCam.name} stream in new window`}
                    >
                      <ExternalLink size={12} /> Direct Stream
                    </a>
                  )}
                </div>
              </div>

              {/* Video Player Display */}
              <div className="flex-1 relative bg-[#090d12] flex items-center justify-center min-h-[360px] overflow-hidden">
                {liveStreamActive ? (
                  <>
                    <img
                      key={`${activeCam.cam_id}-${liveTick}`}
                      src={`${BACKEND_URL}/api/hydro/cameras/${activeCam.cam_id}/snapshot?k=${liveTick}&overlay=${showCvOverlay}`}
                      alt={activeCam.name}
                      onError={() => setStreamError(true)}
                      onLoad={() => setStreamError(false)}
                      className="max-h-full max-w-full object-contain"
                    />

                    {/* HUD Watermark */}
                    <div className="absolute top-3 left-3 px-3 py-1.5 bg-black/80 backdrop-blur-md rounded-xl text-xs font-mono border border-white/10 flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                      <span className="text-white font-bold">{activeCam.cam_id}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-emerald-300">{activeCam.resolution}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-cyan-300">{activeCam.fps} FPS</span>
                    </div>

                    {/* Clean Raw Feed Badge */}
                    <div className="absolute top-3 right-3 px-3 py-1.5 bg-black/85 backdrop-blur-md rounded-xl text-xs font-mono border border-white/10 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span className="text-emerald-300 font-bold text-[11px]">Clean Camera View (Unannotated)</span>
                    </div>

                    {streamError && (
                      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 bg-rose-950/90 border border-rose-500 rounded-xl text-xs text-rose-200 flex items-center gap-2">
                        <ShieldAlert size={14} className="text-rose-400" />
                        <span>Stream reconnecting to {activeCam.ip_address}:{activeCam.port}...</span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-slate-500 font-mono text-sm flex items-center gap-2">
                    <Square size={16} /> Stream Paused by Operator
                  </div>
                )}
              </div>
            </div>

            {/* Sidebar with CV Metrics and Dynamic Slot Calibration */}
            <div className="w-full lg:w-96 flex flex-col gap-3 shrink-0 overflow-y-auto max-h-full">
              {/* Dynamic FOV Detected Slots & Plant ID Mapping */}
              <div className="p-4 bg-[#111923] rounded-2xl border border-slate-800">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <GitMerge size={14} className="text-cyan-400" />
                    <span>Dynamic FOV Slot Detections</span>
                  </h3>
                  <button
                    onClick={() => {
                      setSelectedMappingCamId(activeCam.cam_id);
                      setShowMappingModal(true);
                    }}
                    className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                  >
                    Edit All →
                  </button>
                </div>

                <p className="text-[11px] text-slate-400 mb-3">
                  The camera dynamically captures discrete slots in its view. Assign Plant IDs below — duplicate IDs across cameras fuse into a single plant with zero duplicate counting:
                </p>

                <div className="space-y-2">
                  {(activeCam.detected_slots && activeCam.detected_slots.length > 0) ? (
                    activeCam.detected_slots.map((slot) => {
                      const overlaps = getOverlappingCameras(slot.plant_id, activeCam.cam_id);
                      const isDual = overlaps.length > 0;
                      const slotIdStr = `SLOT_${String(slot.slot_number).padStart(2, '0')}`;
                      const isPlanted = slot.status === 'planted';

                      return (
                        <div
                          key={slot.slot_number}
                          className={`p-3 rounded-xl border flex flex-col gap-2 transition-all ${
                            isPlanted
                              ? 'bg-emerald-950/20 border-emerald-500/40 shadow-sm'
                              : 'bg-slate-900/80 border-slate-800'
                          }`}
                        >
                          {/* Slot ID & Status Header */}
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold font-mono text-white flex items-center gap-2">
                              <span className={`w-2.5 h-2.5 rounded-full ${isPlanted ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700 text-[11px]">
                                {slotIdStr}
                              </span>
                              <span>Slot #{slot.slot_number}</span>
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isPlanted
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              {isPlanted ? `🌱 Plant Installed (${((slot.confidence ?? 0.8) * 100).toFixed(0)}%)` : '🕳️ Empty Slot'}
                            </span>
                          </div>

                          {/* Conversion & Plant ID Row */}
                          <div className="flex items-center justify-between text-xs pt-0.5">
                            <span className="text-slate-400 text-[11px]">
                              {isPlanted ? 'Converted Plant ID:' : 'Signal Status:'}
                            </span>
                            {isPlanted ? (
                              <span
                                onClick={() => slot.plant_id && onSelectPlantIn3D?.(slot.plant_id)}
                                className="font-mono font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded cursor-pointer hover:bg-emerald-900/60 transition-colors flex items-center gap-1"
                                title="Click to view plant in 3D"
                              >
                                <Leaf size={11} className="text-emerald-400" />
                                {slot.plant_id || 'P_L1_T1_' + String(slot.slot_number).padStart(2, '0')}
                              </span>
                            ) : (
                              <span className="font-semibold text-amber-300/80 italic text-[11px]">
                                Awaiting plant installation
                              </span>
                            )}
                          </div>

                          {/* Quick Interactive Actions */}
                          <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-800/60">
                            {isPlanted ? (
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  try {
                                    await axios.post(`${BACKEND_URL}/api/hydro/slots/${slotIdStr}/empty`);
                                    fetchCameraData();
                                  } catch (err) {
                                    console.error(err);
                                  }
                                }}
                                className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[10px] font-bold transition-all cursor-pointer"
                              >
                                🧺 Harvest / Empty Slot
                              </button>
                            ) : (
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  try {
                                    await axios.post(`${BACKEND_URL}/api/hydro/slots/${slotIdStr}/plant`);
                                    fetchCameraData();
                                  } catch (err) {
                                    console.error(err);
                                  }
                                }}
                                className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1"
                              >
                                🌱 Place Plant Here
                              </button>
                            )}
                          </div>

                          {isDual && (
                            <div className="text-[10px] text-cyan-300 bg-cyan-950/60 px-2 py-1 rounded mt-0.5 flex items-center gap-1">
                              <GitMerge size={10} className="shrink-0" />
                              <span>Dual-Cam Synced with <strong>{overlaps.join(', ')}</strong></span>
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-xs text-slate-500 italic p-3 text-center bg-slate-900 rounded-xl">
                      No discrete slots detected in current FOV.
                    </div>
                  )}
                </div>
              </div>

              {/* Hardware & Stream Info */}
              <div className="p-4 bg-[#111923] rounded-2xl border border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center justify-between">
                  <span>Hardware &amp; Stream Info</span>
                  {activeCam.is_hardware && <Cpu size={14} className="text-emerald-400" />}
                </h3>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-400">Camera ID:</span>
                    <span className="font-mono font-bold text-cyan-400">{activeCam.cam_id}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-400">Physical Rig Rig:</span>
                    <span className="font-bold text-white">Layer {activeCam.layer_number} • Tube {activeCam.tube_number}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-400">Sensor Device:</span>
                    <span className="font-bold text-slate-200">
                      {activeCam.is_hardware ? 'Raspberry Pi 5 + Logitech B525' : 'Simulated Sensor'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-400">Network Address:</span>
                    <span className="font-mono text-slate-300">{activeCam.ip_address}:{activeCam.port}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Viewing Angle:</span>
                    <span className="font-bold text-slate-300">{activeCam.angle}</span>
                  </div>
                </div>
              </div>

              {/* Edge CV Telemetry Metrics */}
              <div className="p-4 bg-[#111923] rounded-2xl border border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center justify-between">
                  <span>Edge CV Foliar Indices</span>
                  <Activity size={14} className="text-emerald-400" />
                </h3>

                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div className="p-2.5 bg-slate-900/80 rounded-xl border border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold uppercase">Canopy Cover</div>
                    <div className="text-base font-bold text-emerald-400">{activeCam.canopy_coverage_pct}%</div>
                  </div>
                  <div className="p-2.5 bg-slate-900/80 rounded-xl border border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold uppercase">Health Index</div>
                    <div className="text-base font-bold text-cyan-400">{activeCam.avg_health}%</div>
                  </div>
                </div>

                <div className="p-2.5 bg-slate-900/80 rounded-xl border border-slate-800 space-y-1.5 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">ExG Foliar Mask:</span>
                    <span className="font-mono text-emerald-400">2G - R - B &gt; 25</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Chlorosis Hue:</span>
                    <span className="font-mono text-yellow-400">18° – 35° (HSV)</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Necrosis Range:</span>
                    <span className="font-mono text-rose-400">5° – 17° or V &lt; 30</span>
                  </div>
                </div>

                <div className="pt-3">
                  <button
                    onClick={() => {
                      const firstPlant = activeCam.detected_slots?.[0]?.plant_id || `P_L${activeCam.layer_number}_T${activeCam.tube_number}_01`;
                      onSelectPlantIn3D?.(firstPlant);
                    }}
                    className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 font-bold text-xs text-white shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    Locate Detected Plants in 3D Twin →
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Interactive Modal: FOV Slot & Plant ID Calibration ── */}
      {showMappingModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0f1722] border border-slate-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-400">
                  <GitMerge size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-white">Camera FOV &amp; Plant ID Calibration</h3>
                    {overlappingPlants.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono text-[10px] font-bold">
                        {overlappingPlants.length} Fused
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Assign canonical Plant IDs to detected slots. Identical IDs across cameras automatically fuse without duplication.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowMappingModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Camera Switcher Tabs */}
            <div className="px-5 py-2.5 bg-slate-900/40 border-b border-slate-800/80 flex items-center gap-2 overflow-x-auto">
              {cameras.map((c) => (
                <button
                  key={c.cam_id}
                  onClick={() => setSelectedMappingCamId(c.cam_id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    selectedMappingCamId === c.cam_id
                      ? 'bg-cyan-600 text-white shadow-md'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {c.cam_id} ({c.name.split('—')[1]?.trim() || c.name})
                </button>
              ))}
            </div>

            {/* Modal Body / Slot List */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {saveSuccessMsg && (
                <div className="p-3 bg-emerald-950/60 border border-emerald-500/50 rounded-xl text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
                  <Check size={16} className="text-emerald-400 shrink-0" />
                  <span>{saveSuccessMsg}</span>
                </div>
              )}

              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800 text-xs text-slate-300 flex items-start gap-2.5">
                <Sparkles size={16} className="text-cyan-400 mt-0.5 shrink-0" />
                <div>
                  <strong className="text-white">Multi-Camera Occlusion-Free Fusion:</strong>
                  <p className="text-slate-400 mt-0.5 leading-relaxed">
                    Camera <span className="text-cyan-300 font-mono font-bold">{selectedMappingCamId}</span> does not need to cover all 8 holes on all 5 pipes. It dynamically calculates phenotyping metrics (ExG, Chlorosis, Necrosis, Biomass) on whatever holes are in view. When two cameras share the same Plant ID, the Digital Twin unifies them into a single plant with blended observations.
                  </p>
                </div>
              </div>

              {/* Slot rows */}
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Detected Slots in {selectedMappingCamId} FOV:
                </div>

                {(() => {
                  const targetCam = cameras.find((c) => c.cam_id === selectedMappingCamId);
                  const slots = targetCam?.detected_slots || [
                    { slot_number: 1, plant_id: 'P_L1_T1_01', status: 'planted' },
                    { slot_number: 2, plant_id: 'P_L1_T1_02', status: 'planted' },
                    { slot_number: 3, plant_id: 'P_L1_T1_03', status: 'empty' },
                    { slot_number: 4, plant_id: 'P_L1_T1_04', status: 'planted' }
                  ];

                  return slots.map((s) => {
                    const currentPid = activeSlotMapping[s.slot_number] || s.plant_id || 'P_L1_T1_01';
                    const overlappingCams = getOverlappingCameras(currentPid, selectedMappingCamId);
                    const isDualCam = overlappingCams.length > 0;

                    return (
                      <div
                        key={s.slot_number}
                        className={`p-3.5 rounded-2xl border transition-all ${
                          isDualCam
                            ? 'bg-cyan-950/20 border-cyan-500/40'
                            : 'bg-slate-900/60 border-slate-800'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-mono font-bold text-white text-xs">
                              #{s.slot_number}
                            </span>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-white text-xs">
                                  Detected Slot {s.slot_number}
                                </span>
                                <span
                                  className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                    s.status === 'planted'
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                                  }`}
                                >
                                  {s.status === 'planted' ? '🌱 Living Foliage' : '🕳️ Empty Net Pot'}
                                </span>
                              </div>
                              {s.box && (
                                <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                                  Box: [{s.box.join(', ')}]
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Dropdown Selector */}
                          <div className="flex items-center gap-2">
                            <label className="text-[11px] text-slate-400 whitespace-nowrap">Assigned ID:</label>
                            <select
                              value={currentPid}
                              onChange={(e) => {
                                const newPid = e.target.value;
                                setActiveSlotMapping((prev) => ({
                                  ...prev,
                                  [s.slot_number]: newPid
                                }));
                              }}
                              className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-xs font-bold focus:outline-none focus:border-cyan-500 cursor-pointer"
                            >
                              {ALL_PLANT_IDS.map((pid) => (
                                <option key={pid} value={pid}>
                                  {pid}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Overlap Indicator Pill */}
                        {isDualCam && (
                          <div className="mt-2.5 pt-2 border-t border-cyan-500/20 flex items-center gap-2 text-xs text-cyan-300">
                            <GitMerge size={12} className="text-cyan-400 shrink-0" />
                            <span>
                              ⚡ <strong>Dual-Camera Overlap:</strong> Also monitored by <span className="font-bold underline">{overlappingCams.join(', ')}</span>. Foliar data will be fused and deduplicated in the Digital Twin.
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400 font-mono">
                Camera: <strong className="text-cyan-400">{selectedMappingCamId}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowMappingModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleSaveMapping(selectedMappingCamId)}
                  disabled={isSavingMapping}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white text-xs font-bold shadow-md shadow-cyan-950/50 transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Check size={14} />
                  {isSavingMapping ? 'Saving & Syncing...' : 'Save & Sync Mapping'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Multi-Crop AI Phenotyping & Disease Diagnostics Modal ── */}
      {showCropAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
          <div className="bg-[#0b0f19] border border-violet-500/40 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl shadow-violet-950/50 overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-[#111827] to-[#1e1b4b] border-b border-violet-500/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-violet-600/20 text-violet-300 border border-violet-500/30">
                  <Sparkles size={20} className="animate-pulse" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    Multi-Crop Computer Vision &amp; Foliar Disease Phenotyper
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 font-mono">
                      YOLOv8-Nano Multi-Crop
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Crop-specific phenotyping for Coriander, Lettuce, Basil, Spinach &amp; Tomato: ExG foliar area, chlorosis/necrosis %, age detection &amp; disease diagnosis.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCropAiModal(false)}
                className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Camera Source & Crop Selector Bar */}
            <div className="px-5 py-3 bg-[#0d1322] border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Camera Feed:
                </span>
                <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
                  <button
                    onClick={() => {
                      setSelectedDiagnoseCamId('cam_L1_A');
                      handleRunCropPhenotyping(selectedAiCrop, 'cam_L1_A');
                    }}
                    className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      selectedDiagnoseCamId === 'cam_L1_A'
                        ? 'bg-cyan-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    1. Rasp Camera 1 (Basil Saplings)
                  </button>
                  <button
                    onClick={() => {
                      setSelectedDiagnoseCamId('cam_L1_B');
                      handleRunCropPhenotyping(selectedAiCrop, 'cam_L1_B');
                    }}
                    className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      selectedDiagnoseCamId === 'cam_L1_B'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    2. Rasp Camera 2 (Slots)
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Crop:
                </span>
                <div className="flex gap-1.5 flex-wrap">
                  {[
                    { id: 'coriander', label: '🌿 Coriander', sci: 'Coriandrum sativum' },
                    { id: 'lettuce', label: '🥬 Lettuce', sci: 'Lactuca sativa' },
                    { id: 'basil', label: '🌱 Basil', sci: 'Ocimum basilicum' },
                    { id: 'spinach', label: '🍃 Spinach', sci: 'Spinacia oleracea' },
                    { id: 'tomato', label: '🍅 Tomato', sci: 'Solanum lycopersicum' }
                  ].map((crop) => (
                    <button
                      key={crop.id}
                      onClick={() => {
                        setSelectedAiCrop(crop.id as any);
                        handleRunCropPhenotyping(crop.id, selectedDiagnoseCamId);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        selectedAiCrop === crop.id
                          ? 'bg-violet-600 text-white shadow-lg shadow-violet-950/60 border border-violet-400'
                          : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 border border-slate-700'
                      }`}
                    >
                      {crop.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => handleRunCropPhenotyping(selectedAiCrop, selectedDiagnoseCamId)}
                disabled={isAiLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={12} className={isAiLoading ? 'animate-spin' : ''} />
                {isAiLoading ? 'Analyzing...' : 'Re-run Model'}
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {isAiLoading ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3">
                  <RefreshCw size={32} className="animate-spin text-violet-400" />
                  <p className="text-sm font-semibold text-slate-300">
                    Running YOLOv8 fine-tuned inference &amp; ExG colorimetric foliar analysis on {selectedDiagnoseCamId === 'cam_L1_A' ? 'Rasp Camera 1' : 'Rasp Camera 2'} for {selectedAiCrop}...
                  </p>
                  <p className="text-xs text-slate-500 font-mono">
                    Ingesting active camera live frame, segmenting canopy, quantifying chlorosis/necrosis hues and pathological markers
                  </p>
                </div>
              ) : aiPhenotypeData ? (
                <>
                  {/* Camera Source Indicator Banner */}
                  <div className="p-3 bg-violet-950/40 border border-violet-500/30 rounded-xl flex items-center justify-between flex-wrap gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Camera size={14} className="text-violet-400" />
                      <span className="text-slate-400">Analyzed Camera Source:</span>
                      <span className="font-bold text-white">
                        {aiPhenotypeData.camera_name || (selectedDiagnoseCamId === 'cam_L1_A' ? 'Rasp Camera 1 (Basil Saplings)' : 'Rasp Camera 2 (Slot Surveillance)')}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold">
                      Live Hardware Frame Analyzed via YOLOv8
                    </span>
                  </div>

                  {/* Top Stats Overview */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Health Score</div>
                      <div className={`text-2xl font-black mt-1 ${
                        aiPhenotypeData.foliar_health?.health_score >= 80 ? 'text-emerald-400' :
                        aiPhenotypeData.foliar_health?.health_score >= 60 ? 'text-yellow-400' : 'text-red-400'
                      }`}>
                        {aiPhenotypeData.foliar_health?.health_score}%
                      </div>
                      <span className="text-[10px] text-slate-500 uppercase font-semibold">
                        Status: {aiPhenotypeData.foliar_health?.stress_state}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Foliar Chlorosis</div>
                      <div className="text-2xl font-black text-amber-400 mt-1">
                        {aiPhenotypeData.foliar_health?.chlorosis_pct}%
                      </div>
                      <span className="text-[10px] text-slate-500 font-semibold">
                        Yellowing Canopy Ratio
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Foliar Necrosis</div>
                      <div className="text-2xl font-black text-rose-400 mt-1">
                        {aiPhenotypeData.foliar_health?.necrosis_pct}%
                      </div>
                      <span className="text-[10px] text-slate-500 font-semibold">
                        Dead Tissue / Tipburn
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Biological Age</div>
                      <div className="text-2xl font-black text-cyan-400 mt-1">
                        {aiPhenotypeData.phenology?.estimated_age_days} <span className="text-xs font-normal text-slate-400">days</span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-semibold">
                        Cycle: {aiPhenotypeData.phenology?.max_crop_cycle_days}d max
                      </span>
                    </div>
                  </div>

                  {/* Phenological Stage & Biomass Card */}
                  <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-4 flex-wrap">
                    <div>
                      <div className="text-xs font-bold text-violet-400 uppercase tracking-wider flex items-center gap-2">
                        <Leaf size={14} />
                        Phenological Growth Stage: {aiPhenotypeData.phenology?.phenological_stage}
                      </div>
                      <p className="text-sm font-semibold text-slate-200 mt-1">
                        {aiPhenotypeData.phenology?.stage_description}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Botanical Species: <span className="italic text-slate-300">{aiPhenotypeData.phenology?.scientific_name}</span> ({aiPhenotypeData.phenology?.common_name})
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-400">Estimated Fresh Biomass</div>
                      <div className="text-xl font-black text-emerald-400 mt-0.5">
                        {aiPhenotypeData.phenology?.estimated_biomass_g} g
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {aiPhenotypeData.foliar_health?.canopy_pixels} foliar pixels ({aiPhenotypeData.foliar_health?.canopy_coverage_pct}% FOV)
                      </div>
                    </div>
                  </div>

                  

                  {/* Pipe Channel & Planting Hole Detection Topology Card */}
                  {aiPhenotypeData.pipes_detected !== undefined && (
                    <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                          <GitMerge size={14} className="text-cyan-400" />
                          <span>Hydroponic Pipe Channel &amp; Net Pot Hole Detection</span>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-950/80 text-cyan-300 border border-cyan-500/30 font-mono">
                          {aiPhenotypeData.pipes_detected} Pipe Channel(s) Detected
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
                          <div className="text-[10px] text-slate-400 uppercase font-bold">Pipes Detected</div>
                          <div className="text-lg font-black text-white">{aiPhenotypeData.pipes_detected}</div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
                          <div className="text-[10px] text-slate-400 uppercase font-bold">Total Holes</div>
                          <div className="text-lg font-black text-cyan-300">{aiPhenotypeData.total_holes_detected || 0}</div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
                          <div className="text-[10px] text-slate-400 uppercase font-bold">Planted Holes</div>
                          <div className="text-lg font-black text-emerald-400">{aiPhenotypeData.planted_holes_detected || 0}</div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
                          <div className="text-[10px] text-slate-400 uppercase font-bold">Empty Holes</div>
                          <div className="text-lg font-black text-amber-400">{aiPhenotypeData.empty_holes_detected || 0}</div>
                        </div>
                      </div>

                      {aiPhenotypeData.holes && aiPhenotypeData.holes.length > 0 && (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {aiPhenotypeData.holes.map((h: any, idx: number) => (
                            <div
                              key={idx}
                              className={`p-2 rounded-lg border text-xs flex items-center justify-between ${
                                h.status === 'empty'
                                  ? 'bg-amber-950/20 border-amber-500/30 text-amber-200'
                                  : 'bg-emerald-950/20 border-emerald-500/30 text-emerald-200'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className={`w-2 h-2 rounded-full ${h.status === 'empty' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                                <span className="font-mono font-bold text-white">Pipe #{h.pipe_id} • Slot #{h.slot_number}</span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-[11px] font-semibold">{h.note}</span>
                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                  h.status === 'empty'
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                }`}>
                                  {h.status === 'empty' ? '🕳️ NO PLANT ASSIGNED' : '🌱 PLANTED'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Primary Pathological Diagnosis & Remedy */}
                  {aiPhenotypeData.primary_diagnosis && (
                    <div className={`p-5 rounded-2xl border ${
                      aiPhenotypeData.primary_diagnosis.severity === 'critical' ? 'bg-red-950/40 border-red-500/40' :
                      aiPhenotypeData.primary_diagnosis.severity === 'high' ? 'bg-amber-950/40 border-amber-500/40' :
                      aiPhenotypeData.primary_diagnosis.severity === 'moderate' ? 'bg-yellow-950/30 border-yellow-500/40' :
                      'bg-emerald-950/30 border-emerald-500/40'
                    }`}>
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase ${
                            aiPhenotypeData.primary_diagnosis.severity === 'critical' ? 'bg-red-500 text-white' :
                            aiPhenotypeData.primary_diagnosis.severity === 'high' ? 'bg-amber-500 text-black' :
                            aiPhenotypeData.primary_diagnosis.severity === 'moderate' ? 'bg-yellow-500 text-black' :
                            'bg-emerald-500 text-black'
                          }`}>
                            {aiPhenotypeData.primary_diagnosis.severity}
                          </span>
                          <h4 className="text-base font-bold text-white">
                            {aiPhenotypeData.primary_diagnosis.disease}
                          </h4>
                        </div>
                        <span className="text-xs font-mono font-bold text-slate-400">
                          Confidence: {(aiPhenotypeData.primary_diagnosis.confidence * 100).toFixed(0)}%
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                          <span className="font-bold text-slate-400 uppercase tracking-wider block mb-1">Etiology &amp; Root Cause:</span>
                          <p className="text-slate-300">{aiPhenotypeData.primary_diagnosis.etiology}</p>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                          <span className="font-bold text-emerald-400 uppercase tracking-wider block mb-1">Recommended Agronomic Action:</span>
                          <p className="text-emerald-200">{aiPhenotypeData.primary_diagnosis.action}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* YOLOv8 Detections Breakdown */}
                  {aiPhenotypeData.detections && aiPhenotypeData.detections.length > 0 && (
                    <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800">
                      <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2.5 flex items-center justify-between">
                        <span>YOLOv8 Detected Instances ({aiPhenotypeData.detections.length})</span>
                        <span className="text-[10px] text-slate-500">Fine-tuned on 22 Hydroponic Classes</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {aiPhenotypeData.detections.map((det: any, idx: number) => (
                          <span
                            key={idx}
                            className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 border ${
                              det.label.includes('chlorosis') ? 'bg-yellow-950/60 text-yellow-300 border-yellow-600/40' :
                              det.label.includes('necrosis') || det.label.includes('rot') ? 'bg-red-950/60 text-red-300 border-red-600/40' :
                              det.label.includes('mildew') || det.label.includes('spot') ? 'bg-purple-950/60 text-purple-300 border-purple-600/40' :
                              det.label.includes('fruit') ? 'bg-orange-950/60 text-orange-300 border-orange-600/40' :
                              'bg-emerald-950/60 text-emerald-300 border-emerald-600/40'
                            }`}
                          >
                            <span>{det.label}</span>
                            <span className="text-[10px] opacity-75">({(det.conf * 100).toFixed(0)}%)</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400 font-mono">
                Model: <strong className="text-violet-400">YOLOv8n-multicrop-hydro</strong> (Torch/ONNX)
              </span>
              <button
                onClick={() => setShowCropAiModal(false)}
                className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

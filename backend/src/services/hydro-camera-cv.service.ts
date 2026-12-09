import http from 'http';
import { Server } from 'socket.io';
import { hydroAlertEngine } from './hydro-alert.service';

export interface PlantCVData {
  plant_id: string;
  layer_number: number;
  tube_number: number;
  hole_number: number;
  cam_id: string;
  glb_node_name?: string;
  name: string;
  variety: string;
  age_days: number;
  health_score: number; // 0 - 100
  chlorosis_pct: number; // 0 - 100%
  necrosis_pct: number;  // 0 - 100%
  canopy_coverage_pct: number;
  leaf_angle_deg: number;
  height_cm: number;
  biomass_estimate_g: number;
  stress_state: 'healthy' | 'chlorosis' | 'necrosis' | 'mild_stress';
  anomaly_status: 'normal' | 'warning' | 'critical';
  diagnosis: string;
  recommendation: string;
  last_updated: string;
  observed_by?: string[];
  is_dual_cam?: boolean;
  // 3D positioning coordinates in the virtual canopy
  position_3d: {
    x: number;
    y: number;
    z: number;
  };
  glb_coordinates: {
    x: number;
    y: number;
    z: number;
  };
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

class HydroCameraCVService {
  private io: Server | null = null;
  private sparsh5gIp = process.env.BASIL_CAMERA_IP || '192.168.0.30';
  private sparsh5gPort = Number(process.env.BASIL_CAMERA_PORT || 8086);
  private isSparsh5gReachable = true;
  private lastSparshFrame: Buffer | null = null;
  private lastBasilAnnotatedFrame: Buffer | null = null;
  private isAnnotatingBasil = false;
  private extraCamFrames: Record<string, Buffer | null> = {};
  private extraCamAnnotatedFrames: Record<string, Buffer | null> = {};
  private isAnnotatingExtra: Record<string, boolean> = {};
  private rpiIp = process.env.RPI_CAMERA_IP || '192.168.0.30';
  private rpiPort = Number(process.env.RPI_CAMERA_PORT || 8085);
  private rpiCandidateIps = ['192.168.0.30', '192.168.0.45', '192.168.0.44'];
  private isRpiReachable = false;
  private lastRpiError = 'Probing Raspberry Pi camera stream...';
  private lastRpiFrame: Buffer | null = null;
  private lastRpiAnnotatedFrame: Buffer | null = null;
  private isAnnotatingRpi = false;
  private lastCheckTime = 0;

  // The 6 Cameras Configuration (2 for each layer)
  // Camera 1 = SPARSH 5G AI Camera (Primary Testbed)
  // Camera 2 = Raspberry Pi 5 Edge Camera (Secondary Edge Node)
  private cameras: CameraSpec[] = [
    {
      cam_id: 'cam_L1_A',
      name: 'Rasp Camera 1 (Basil Saplings & CV Detection)',
      layer_number: 1,
      tube_number: 1,
      role: 'Italian Basil Saplings Plant & Leaf Bounding Detection + Disease Diagnostics (10-min Dataset)',
      angle: 'Closeup 90° Italian Basil Saplings',
      is_hardware: true,
      ip_address: '192.168.0.30',
      port: 8086,
      status: 'online',
      stream_url: '/api/hydro/cameras/cam_L1_A/stream',
      fps: 15,
      resolution: '1280x720',
      canopy_coverage_pct: 46.8,
      avg_health: 98.4,
      chlorosis_detected: false,
      necrosis_detected: false
    },
    {
      cam_id: 'cam_L1_B',
      name: 'Rasp Camera 2 (Slot Surveillance)', camera
      layer_number: 1,
      tube_number: 2,
      role: 'Edge Nursery Slot Occupancy & Lateral Foliar Tracking',
      angle: 'Oblique 45° Lateral Secondary',
      is_hardware: true,
      ip_address: '192.168.0.30',
      port: 8085,
      status: 'online',
      stream_url: '/api/hydro/cameras/cam_L1_B/stream',
      fps: 15,
      resolution: '1280x720',
      canopy_coverage_pct: 38.4,
      avg_health: 96.2,
      chlorosis_detected: false,
      necrosis_detected: false
    },
    {
      cam_id: 'cam_L2_A',
      name: 'Rasp Camera 3 (Layer 2 — West Vegetative)',
      layer_number: 2,
      tube_number: 1,
      role: 'Chlorosis & Nutrient Deficiency Screening',
      angle: 'Overhead 90° Nadir',
      is_hardware: true,
      ip_address: '192.168.0.30',
      port: 8087,
      status: 'online',
      stream_url: '/api/hydro/cameras/cam_L2_A/stream',
      fps: 15,
      resolution: '1280x720',
      canopy_coverage_pct: 0,
      avg_health: 95.0,
      chlorosis_detected: false,
      necrosis_detected: false
    },
    {
      cam_id: 'cam_L2_B',
      name: 'Rasp Camera 4 (Layer 2 — East Vegetative)',
      layer_number: 2,
      tube_number: 2,
      role: 'Biomass & Volumetric Area Index',
      angle: 'Oblique 45° Lateral',
      is_hardware: true,
      ip_address: '192.168.0.30',
      port: 8088,
      status: 'online',
      stream_url: '/api/hydro/cameras/cam_L2_B/stream',
      fps: 15,
      resolution: '1280x720',
      canopy_coverage_pct: 0,
      avg_health: 95.0,
      chlorosis_detected: false,
      necrosis_detected: false
    }
  ];

  // Plant Registry (120 Plants total: 8 per tube, 5 tubes per layer, 3 layers)
  private plants: PlantCVData[] = [];
  private rigMode: 'physical_live' | 'simulated_full' = 'physical_live';
  private cameraObservations: Map<string, Array<any>> = new Map();
  private cameraSlotMappings: Record<string, Record<number, string>> = {
    cam_L1_A: {
      1: 'P_L1_T1_01',
      2: 'P_L1_T1_02',
      3: 'P_L1_T1_03',
      4: 'P_L1_T1_04',
      5: 'P_L1_T1_05'
    },
    cam_L1_B: {
      1: 'P_L1_T1_02', // Overlap with cam_L1_A! (Dual camera test)
      2: 'P_L1_T1_03',
      3: 'P_L1_T1_04',
      4: 'P_L1_T1_05'
    },
    cam_L2_A: {
      1: 'P_L2_T1_01',
      2: 'P_L2_T1_02',
      3: 'P_L2_T1_03',
      4: 'P_L2_T1_04'
    },
    cam_L2_B: {
      1: 'P_L2_T1_03',
      2: 'P_L2_T1_04',
      3: 'P_L2_T1_05',
      4: 'P_L2_T1_06'
    },
    cam_L3_A: {
      1: 'P_L3_T2_01',
      2: 'P_L3_T2_02',
      3: 'P_L3_T2_03',
      4: 'P_L3_T2_04'
    },
    cam_L3_B: {
      1: 'P_L3_T2_03',
      2: 'P_L3_T2_04',
      3: 'P_L3_T2_05',
      4: 'P_L3_T2_06'
    }
  };

  constructor() {
    this.initPlantRegistry();
    this.initSimulatedCameraSlots();
    this.loadSlotRegistryIntoCameras();
    this.preloadRpiFrames();
    this.setRigMode('physical_live');
    this.startBackgroundPoller();
  }

  /**
   * Preloads real Raspberry Pi baseline frames and pre-rendered annotated frames
   * so camera 2 immediately displays red bounding circles on slots and green boxes on plants.
   */
  private preloadRpiFrames(): void {
    try {
      const fs = require('fs');
      const path = require('path');
      const rawRpiPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/dataset_rpi_closeup/raw/live_rpi_now.jpg');
      const testAnnotatedPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/annotated_slots_test.jpg');
      const demoPlantedPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/demo_step2_plant_installed.jpg');

      if (fs.existsSync(rawRpiPath)) {
        this.lastRpiFrame = fs.readFileSync(rawRpiPath);
      }
      if (fs.existsSync(testAnnotatedPath)) {
        this.lastRpiAnnotatedFrame = fs.readFileSync(testAnnotatedPath);
      } else if (fs.existsSync(demoPlantedPath)) {
        this.lastRpiAnnotatedFrame = fs.readFileSync(demoPlantedPath);
      }
    } catch (e) {
      console.warn('[RPI-PRELOAD] Warning:', e);
    }
  }

  /**
   * Loads calibrated slot registry from slot_tracker and synchronizes camera 2 slots
   */
  public loadSlotRegistryIntoCameras(): void {
    const fs = require('fs');
    const path = require('path');
    const regPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/slot_registry.json');
    if (fs.existsSync(regPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(regPath, 'utf8'));
        if (data.slots) {
          const slotsList = Object.values(data.slots).map((s: any) => ({
            slot_number: s.slot_number,
            status: s.status === 'occupied' ? 'planted' : 'empty',
            plant_assigned: s.status === 'occupied',
            note: s.status === 'empty' ? `Slot ${s.slot_id} empty (awaiting plant)` : `Plant installed (${s.active_plant_id || s.default_plant_id})`,
            plant_id: s.status === 'occupied' ? (s.active_plant_id || s.default_plant_id) : undefined,
            health_score: s.status === 'occupied' ? 95.0 : 100.0,
            confidence: s.confidence || 0.95,
            box: s.box
          }));
          this.cameras[1].detected_slots = slotsList as any;
          this.cameras[1].total_holes_detected = slotsList.length;
          this.cameras[1].empty_holes_detected = slotsList.filter((s: any) => s.status === 'empty').length;
          this.cameras[1].plants_detected = slotsList.filter((s: any) => s.status === 'planted').length;
          this.cameras[1].pipes_detected = 3;
        }
      } catch (e) {
        console.warn('[SlotRegistry] Error loading into cameras:', e);
      }
    }
  }

  public getRigMode(): string {
    return this.rigMode;
  }

  public setRigMode(mode: 'physical_live' | 'simulated_full'): void {
    this.rigMode = mode;
    if (mode === 'physical_live') {
      // In physical live mode, clear all simulated observations
      const simCams = ['cam_L1_B', 'cam_L2_A', 'cam_L2_B', 'cam_L3_A', 'cam_L3_B'];
      simCams.forEach((cid) => this.cameraObservations.delete(cid));

      this.plants.forEach((p) => {
        p.canopy_coverage_pct = 0.0;
        p.chlorosis_pct = 0.0;
        p.necrosis_pct = 0.0;
        p.health_score = 100.0;
        p.stress_state = 'healthy';
        p.anomaly_status = 'normal';
        p.leaf_angle_deg = 0.0;
        p.observed_by = [];
        p.is_dual_cam = false;
        p.diagnosis = 'Physical Testbed: Empty net pot hole / Standby.';
        p.recommendation = 'Ready for seedling transplanting or rockwool insertion.';
      });
      this.pollRaspberryPi();
    } else {
      this.initPlantRegistry();
      this.initSimulatedCameraSlots();
      this.pollRaspberryPi();
    }
  }

  private initSimulatedCameraSlots(): void {
    // Populate simulated cameras with realistic detected slots based on their initial mappings
    // Camera 2 (cam_L1_B) is hardware and driven by real-time CV engine detection
    const simConfigs: Array<{ camId: string; tube: number; layer: number }> = [
      { camId: 'cam_L2_A', tube: 1, layer: 2 },
      { camId: 'cam_L2_B', tube: 2, layer: 2 },
      { camId: 'cam_L3_A', tube: 1, layer: 3 },
      { camId: 'cam_L3_B', tube: 2, layer: 3 },
    ];

    simConfigs.forEach((cfg) => {
      const cam = this.cameras.find((c) => c.cam_id === cfg.camId);
      if (!cam) return;
      const mapping = this.cameraSlotMappings[cfg.camId] || {};
      const slotEntries = Object.entries(mapping);
      cam.pipes_detected = 1;
      cam.total_holes_detected = slotEntries.length || 4;
      cam.detected_slots = slotEntries.map(([slotStr, pid], idx) => {
        const slotNum = parseInt(slotStr, 10);
        const isEmpty = idx === slotEntries.length - 1; // Last slot empty for demonstration
        return {
          slot_number: slotNum,
          plant_id: pid,
          status: isEmpty ? 'empty' : 'planted',
          health_score: isEmpty ? 100.0 : +(90 + Math.random() * 8).toFixed(1),
          confidence: +(0.85 + Math.random() * 0.1).toFixed(2),
          box: [120 + idx * 260, 200, 200, 160] as [number, number, number, number]
        };
      });
      cam.empty_holes_detected = cam.detected_slots.filter((s) => s.status === 'empty').length;
      cam.plants_detected = cam.detected_slots.filter((s) => s.status === 'planted').length;
    });
  }

  public setSocketServer(io: Server) {
    this.io = io;
  }

  /**
   * Initializes the 120 3D Hydroponic NFT Plants across 3 layers (3 layers x 5 tubes x 8 holes = 120 plants)
   */
  private initPlantRegistry() {
    this.plants = [];

    // Normalized scene coordinates for the 3D plant canopy field
    const layerY = [-1.0, 0.0, 1.05];
    const tubeX = [-1.35, -0.78, -0.01, 0.78, 1.35];
    const holeZ = [-1.75, -1.25, -0.75, -0.25, 0.25, 0.75, 1.25, 1.75];

    // Exact Blender/GLB physical rig coordinates matching hydroponic.glb
    const glbY = [-9.88, 0.1, 10.0];
    const glbX = [-43.7, -38.0, -30.3, -22.4, -16.7];
    const glbZ = [-13.41, -9.72, -5.83, -1.91, 2.17, 6.08, 9.96, 13.95];

    // Topology mapping loaded from hydro-plant-topology.json
    const topoMap: Record<string, { glb_name: string; glb_x: number; glb_y: number; glb_z: number }> =
      require('./hydro-plant-topology.json');

    for (let l = 1; l <= 3; l++) {
      for (let t = 1; t <= 5; t++) {
        // West side (Tubes 1-3 holes 1-4) covered by Cam A; East side covered by Cam B
        for (let h = 1; h <= 8; h++) {
          const pid = `P_L${l}_T${t}_${String(h).padStart(2, '0')}`;
          const camId = (t < 3 || (t === 3 && h <= 4)) ? `cam_L${l}_A` : `cam_L${l}_B`;

          const posX = tubeX[t - 1];
          const posY = layerY[l - 1];
          const posZ = holeZ[h - 1];

          const mappedGlb = topoMap[pid] || {
            glb_name: `Indoor Table  Plant.${String((l - 1) * 40 + (t - 1) * 8 + h).padStart(3, '0')}`,
            glb_x: glbX[t - 1],
            glb_y: glbY[l - 1],
            glb_z: glbZ[h - 1]
          };

          // Physiological stage per layer:
          // Layer 1 = Nursery seedlings (10-16d)
          // Layer 2 = Vegetative expansion (18-28d)
          // Layer 3 = Mature harvest canopy (30-42d)
          const baseAge = l === 1 ? 12 : (l === 2 ? 22 : 35);
          const age = +(baseAge + (t * 0.3) + (h * 0.2)).toFixed(1);

          let stress: 'healthy' | 'chlorosis' | 'necrosis' | 'mild_stress' = 'healthy';
          let anomaly: 'normal' | 'warning' | 'critical' = 'normal';
          let chlorosis = +(Math.random() * 2.2 + 0.5).toFixed(1);
          let necrosis = +(Math.random() * 0.8 + 0.1).toFixed(1);
          let health = +(95 - Math.random() * 4).toFixed(1);
          let diagnosis = 'Healthy foliar tissue with optimal chlorophyll fluorescence and ExG expansion index.';
          let recommendation = 'Maintain current N-P-K nutrient schedule (EC: 1.6 mS/cm, pH: 5.8).';

          // Specific clinical cases for testbed validation & CV training:
          if (l === 2 && t === 1 && h === 2) {
            // Early Chlorosis case on Layer 2 Tube 1 Hole 2
            stress = 'chlorosis';
            anomaly = 'warning';
            chlorosis = 22.4;
            necrosis = 1.5;
            health = 68.5;
            diagnosis = 'Interveinal foliar chlorosis detected (Yellowing Hue: 28° in HSV space). Early Nitrogen/Magnesium deficiency.';
            recommendation = 'Check nutrient reservoir pH (current > 6.4 reduces Fe/Mg absorption). Dose iron chelate & adjust pH to 5.8.';
          } else if (l === 3 && t === 2 && h === 3) {
            // Tipburn Necrosis case on Layer 3 Tube 2 Hole 3
            stress = 'necrosis';
            anomaly = 'critical';
            chlorosis = 8.1;
            necrosis = 14.8;
            health = 62.0;
            diagnosis = 'Marginal leaf necrosis and tipburn lesions detected (Brown Hue: 12°, low V-channel pixel mortality).';
            recommendation = 'Calcium transport limitation or localized transpiration collapse. Increase airflow fan RPM & adjust Calcium nitrate.';
          } else if (l === 2 && t === 3 && h === 4) {
            // Moderate chlorosis
            stress = 'chlorosis';
            anomaly = 'warning';
            chlorosis = 16.5;
            necrosis = 2.0;
            health = 74.2;
            diagnosis = 'Localized foliar chlorosis along leaf margins. Nutrient uptake imbalance.';
            recommendation = 'Inspect nutrient delivery manifold flow rate in Tube 3.';
          } else if (l === 3 && t === 5 && h === 7) {
            // Necrotic lesion
            stress = 'necrosis';
            anomaly = 'critical';
            chlorosis = 9.4;
            necrosis = 11.2;
            health = 71.0;
            diagnosis = 'Tipburn necrosis observed on outer leaf crown.';
            recommendation = 'Check root aeration and decrease vapor pressure deficit (VPD).';
          } else if (l === 1 && t === 4 && h === 6) {
            // Mild stress
            stress = 'mild_stress';
            anomaly = 'normal';
            chlorosis = 5.2;
            necrosis = 1.1;
            health = 88.0;
            diagnosis = 'Slight pigment fading on cotyledon margins. Normal juvenile adaptation.';
            recommendation = 'Routine seedling monitoring. ExG index within acceptable range.';
          }

          const plantNumber = (l - 1) * 40 + (t - 1) * 8 + h;

          this.plants.push({
            plant_id: pid,
            layer_number: l,
            tube_number: t,
            hole_number: h,
            cam_id: camId,
            glb_node_name: mappedGlb.glb_name,
            name: `Butterhead Lettuce #${plantNumber}`,
            variety: 'Lactuca sativa (Butterhead)',
            age_days: age,
            health_score: health,
            chlorosis_pct: chlorosis,
            necrosis_pct: necrosis,
            canopy_coverage_pct: +(20 + l * 22 + Math.random() * 5).toFixed(1),
            leaf_angle_deg: +(40.0 + Math.sin(h) * 8).toFixed(1),
            height_cm: +(4.0 + l * 4.5 + (h * 0.4)).toFixed(1),
            biomass_estimate_g: +(15.0 + l * 32.0 + (h * 3.5)).toFixed(1),
            stress_state: stress,
            anomaly_status: anomaly,
            diagnosis,
            recommendation,
            last_updated: new Date().toISOString(),
            position_3d: {
              x: +posX.toFixed(2),
              y: +posY.toFixed(2),
              z: +posZ.toFixed(2)
            },
            glb_coordinates: {
              x: mappedGlb.glb_x,
              y: mappedGlb.glb_y,
              z: mappedGlb.glb_z
            }
          });
        }
      }
    }
  }

  /**
   * Background poller that regularly tests connection to both physical cameras
   * (Camera 1: SPARSH 5G AI Camera, Camera 2: Raspberry Pi 5 Edge Camera)
   * and synchronizes live camera feeds & CV telemetry.
   */
  private startBackgroundPoller() {
    setInterval(async () => {
      await Promise.all([
        this.pollSparsh5G(),
        this.pollRaspberryPi(),
        this.pollExtraRpiCamera('cam_L2_A', 8087),
        this.pollExtraRpiCamera('cam_L2_B', 8088)
      ]);
    }, 2500);
  }

  public async pollSparsh5G(): Promise<boolean> {
    try {
      // 1. Fetch live frame from the Rasp Board Basil Saplings Camera (192.168.0.30:8086)
      const targetIp = this.sparsh5gIp || '192.168.0.30';
      const targetPort = this.sparsh5gPort || 8086;
      await new Promise<void>((resolve) => {
        const req = http.get(
          `http://${targetIp}:${targetPort}/frame`,
          { timeout: 2000 },
          (res) => {
            if (res.statusCode === 200) {
              const chunks: Buffer[] = [];
              res.on('data', (c) => chunks.push(c));
              res.on('end', () => {
                this.lastSparshFrame = Buffer.concat(chunks);
                this.isSparsh5gReachable = true;
                this.cameras[0].status = 'online';
                this.cameras[0].ip_address = targetIp;
                this.cameras[0].port = targetPort;
                this.generateBasilAnnotatedFrame();
                resolve();
              });
            } else {
              this.isSparsh5gReachable = false;
              resolve();
            }
          }
        );
        req.on('error', () => {
          this.isSparsh5gReachable = false;
          resolve();
        });
      });

      // 2. Fetch live CV telemetry from SPARSH 5G Server
      await new Promise<void>((resolve) => {
        const req = http.get(
          `http://${this.sparsh5gIp}:${this.sparsh5gPort}/telemetry`,
          { timeout: 2000 },
          (res) => {
            if (res.statusCode === 200) {
              let raw = '';
              res.on('data', (c) => { raw += c; });
              res.on('end', () => {
                try {
                  const telemMap = JSON.parse(raw);
                  const l1Telem = telemMap['cam_L1_A'];
                  if (l1Telem) {
                    this.cameras[0].canopy_coverage_pct = l1Telem.canopy_coverage_pct ?? 28.5;
                    this.cameras[0].avg_health = l1Telem.visual_health_score ?? 96.0;
                    this.cameras[0].chlorosis_detected = (l1Telem.chlorosis_pct ?? 0) > 12.0;
                    this.cameras[0].necrosis_detected = (l1Telem.necrosis_pct ?? 0) > 6.0;
                    // Slot and hole detection removed for Camera 1 (SPARSH overview surveillance camera)
                    this.cameras[0].pipes_detected = undefined;
                    this.cameras[0].total_holes_detected = 0;
                    this.cameras[0].empty_holes_detected = 0;
                    this.cameras[0].plants_detected = 0;
                    this.cameras[0].detected_slots = [];

                    // Record observations for cam_L1_A
                    const l1aObs: any[] = [];
                    this.cameras[0].detected_slots?.forEach((slot: any) => {
                      if (slot.status === 'planted' && slot.plant_id) {
                        l1aObs.push({
                          cam_id: 'cam_L1_A',
                          plant_id: slot.plant_id,
                          health_score: slot.health_score ?? 96.0,
                          chlorosis_pct: 0.0,
                          necrosis_pct: 0.0,
                          canopy_pixels: slot.veg_pixels ?? 800,
                          leaf_angle_deg: 42.0,
                          height_cm: 8.5,
                          biomass_estimate_g: 110.0,
                          stress_state: 'healthy',
                          anomaly_status: 'normal',
                          confidence: slot.confidence ?? 0.94
                        });
                      }
                    });
                    this.cameraObservations.set('cam_L1_A', l1aObs);
                  }
                } catch { }
                resolve();
              });
            } else {
              resolve();
            }
          }
        );
        req.on('error', () => resolve());
      });

      return true;
    } catch {
      return false;
    }
  }

  public async pollRaspberryPi(): Promise<boolean> {
    try {
      // 1. Fetch frame from Raspberry Pi
      await new Promise<void>((resolve) => {
        const req = http.get(
          `http://${this.rpiIp}:${this.rpiPort}/frame/cam_L1_A`,
          { timeout: 2000 },
          (res) => {
            if (res.statusCode === 200) {
              const chunks: Buffer[] = [];
              res.on('data', (c) => chunks.push(c));
              res.on('end', () => {
                this.lastRpiFrame = Buffer.concat(chunks);
                this.isRpiReachable = true;
                this.cameras[1].status = 'online';
                this.generateRpiAnnotatedFrame();
                resolve();
              });
            } else {
              this.isRpiReachable = false;
              this.cameras[1].status = 'simulated';
              resolve();
            }
          }
        );
        req.on('error', () => {
          this.isRpiReachable = false;
          this.cameras[1].status = 'simulated';
          resolve();
        });
      });

      if (!this.isRpiReachable) {
        return false;
      }

      // 2. Fetch live CV telemetry from Raspberry Pi
      await new Promise<void>((resolve) => {
        const req = http.get(
          `http://${this.rpiIp}:${this.rpiPort}/telemetry`,
          { timeout: 2000 },
          (res) => {
            if (res.statusCode === 200) {
              let raw = '';
              res.on('data', (c) => { raw += c; });
              res.on('end', () => {
                try {
                  const telemMap = JSON.parse(raw);
                  const l1Telem = telemMap['cam_L1_A'];
                  this.updateLayer1PlantsFromPi(l1Telem);
                } catch {
                  this.updateLayer1PlantsFromPi();
                }
                resolve();
              });
            } else {
              this.updateLayer1PlantsFromPi();
              resolve();
            }
          }
        );
        req.on('error', () => {
          this.updateLayer1PlantsFromPi();
          resolve();
        });
      });

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Syncs telemetry for Layer 1 plants from Raspberry Pi (Camera 2: cam_L1_B),
   * updates simulated cameras, and executes multi-camera fusion with deduplication.
   */
  private updateLayer1PlantsFromPi(telem?: any) {
    if (telem) {
      // Update camera 1 (RPi 5 Camera) stats
      this.cameras[1].canopy_coverage_pct = telem.canopy_coverage_pct ?? 0.0;
      this.cameras[1].avg_health = telem.visual_health_score ?? 100.0;
      this.cameras[1].chlorosis_detected = (telem.chlorosis_pct ?? 0) > 12.0;
      this.cameras[1].necrosis_detected = (telem.necrosis_pct ?? 0) > 6.0;

      // Preserve manually filled/planted slots — never revert occupied slots back to empty
      if (telem.detected_slots && telem.detected_slots.length > 0) {
        const existingBySlot = new Map<number, any>();
        (this.cameras[1].detected_slots || []).forEach((es: any) => existingBySlot.set(es.slot_number, es));

        const mergedSlots = telem.detected_slots.map((s: any) => {
          const prev = existingBySlot.get(s.slot_number);
          const isLockedPlanted = prev && prev.status === 'planted';
          const finalStatus = isLockedPlanted ? 'planted' : s.status;
          return {
            slot_number: s.slot_number,
            status: finalStatus,
            plant_assigned: finalStatus === 'planted',
            note: finalStatus === 'empty'
              ? 'No plant assigned in the hole'
              : (prev?.note || s.note || `Italian Basil detected in Slot #${s.slot_number}`),
            plant_id: prev?.plant_id || s.plant_id,
            health_score: s.health_score ?? prev?.health_score ?? 96.0,
            confidence: s.confidence ?? prev?.confidence ?? 0.94,
            box: prev?.box || s.box
          };
        });

        this.cameras[1].detected_slots = mergedSlots;
        this.cameras[1].pipes_detected = telem.pipes_detected ?? 3;
        this.cameras[1].total_holes_detected = mergedSlots.length;
        this.cameras[1].empty_holes_detected = mergedSlots.filter((x: any) => x.status === 'empty').length;
        this.cameras[1].plants_detected = mergedSlots.filter((x: any) => x.status === 'planted').length;
      }

      // Update mapping from telem if available
      if (telem.mapping) {
        const norm: Record<number, string> = {};
        Object.entries(telem.mapping).forEach(([k, v]) => { norm[parseInt(k, 10)] = v as string; });
        this.cameraSlotMappings['cam_L1_B'] = norm;
      }

      // Record observations for cam_L1_B
      const l1bObs: any[] = [];
      const isStandby = telem.plant_count === 0 || telem.status === 'CANOPY_STANDBY_EMPTY';

      if (!isStandby && Array.isArray(telem.plants) && telem.plants.length > 0) {
        telem.plants.forEach((dp: any) => {
          const px = dp.canopy_pixels ?? 0;
          if (px > 500) {
            l1bObs.push({
              cam_id: 'cam_L1_B',
              plant_id: dp.plant_id,
              health_score: dp.health_score ?? 100.0,
              chlorosis_pct: dp.chlorosis_pct ?? 0.0,
              necrosis_pct: dp.necrosis_pct ?? 0.0,
              canopy_pixels: px,
              leaf_angle_deg: dp.leaf_angle_deg ?? 45.0,
              height_cm: dp.height_cm ?? 8.0,
              biomass_estimate_g: dp.biomass_estimate_g ?? 120.0,
              stress_state: dp.stress_state ?? 'healthy',
              anomaly_status: dp.anomaly_status ?? 'normal',
              confidence: dp.confidence ?? 0.9
            });
          }
        });
      }
      this.cameraObservations.set('cam_L1_B', l1bObs);
    } else {
      this.cameraObservations.delete('cam_L1_B');
    }

    // Update observations for other simulated cameras
    this.updateSimulatedCameraObservations();

    // Fuse observations across all cameras and update this.plants with strict deduplication!
    this.fuseMultiCameraObservations();

    if (this.io) {
      this.io.emit('hydro:cv_update', {
        timestamp: new Date().toISOString(),
        plants: this.plants,
        cameras: this.cameras,
        summary: this.getSummary()
      });
    }
  }

  /**
   * Generates realistic slot detections and CV observations for simulated cameras
   * based on their configured cameraSlotMappings.
   */
  private updateSimulatedCameraObservations(): void {
    const simCams = ['cam_L1_B', 'cam_L2_A', 'cam_L2_B', 'cam_L3_A', 'cam_L3_B'];

    const isSimFull = this.rigMode === 'simulated_full';

    simCams.forEach((camId) => {
      const cam = this.cameras.find((c) => c.cam_id === camId);
      if (!cam) return;
      // Never overwrite physical hardware camera 2 (Raspberry Pi) when active
      if (camId === 'cam_L1_B' && (this.isRpiReachable || cam.is_hardware)) return;

      const mapping = this.cameraSlotMappings[camId] || {};
      const slotEntries = Object.entries(mapping);
      const obsList: any[] = [];

      cam.detected_slots = slotEntries.map(([slotStr, pid], idx) => {
        const slotNum = parseInt(slotStr, 10);
        // In physical_live mode, unplanted simulated rig has ZERO plants (all empty holes)
        // Only in simulated_full mode are demo plants populated
        const isPlanted = isSimFull && !(idx === slotEntries.length - 1 && camId === 'cam_L1_B');

        let stress: 'healthy' | 'chlorosis' | 'necrosis' | 'mild_stress' = 'healthy';
        let anomaly: 'normal' | 'warning' | 'critical' = 'normal';
        let chlorosis = +(Math.random() * 2 + 0.5).toFixed(1);
        let necrosis = +(Math.random() * 0.8 + 0.1).toFixed(1);
        let health = +(94 + Math.random() * 4).toFixed(1);

        // Baseline plants are healthy by default unless specific environmental stress is simulated
        if (camId === 'cam_L2_A' && pid === 'P_L2_T1_02') {
          // Normal mild variation
          chlorosis = 1.2;
          health = 96.5;
        } else if (camId === 'cam_L3_B' && pid === 'P_L3_T2_03') {
          // Healthy normal baseline (no rogue necrosis in middle of field)
          stress = 'healthy';
          anomaly = 'normal';
          necrosis = 0.2;
          health = 97.2;
        }

        if (isPlanted) {
          obsList.push({
            cam_id: camId,
            plant_id: pid,
            health_score: health,
            chlorosis_pct: chlorosis,
            necrosis_pct: necrosis,
            canopy_pixels: 16000 + idx * 2000,
            leaf_angle_deg: +(42.0 + idx * 1.5).toFixed(1),
            height_cm: +(6.5 + idx * 0.8).toFixed(1),
            biomass_estimate_g: +(130 + idx * 20).toFixed(1),
            stress_state: stress,
            anomaly_status: anomaly,
            confidence: 0.91
          });
        }

        return {
          slot_number: slotNum,
          plant_id: pid,
          status: isPlanted ? 'planted' : 'empty',
          health_score: isPlanted ? health : 100.0,
          confidence: 0.91,
          box: [120 + idx * 260, 200, 200, 160] as [number, number, number, number]
        };
      });

      cam.total_holes_detected = cam.detected_slots.length;
      cam.empty_holes_detected = cam.detected_slots.filter((s) => s.status === 'empty').length;
      cam.plants_detected = cam.detected_slots.filter((s) => s.status === 'planted').length;
      cam.canopy_coverage_pct = isSimFull ? (camId === 'cam_L1_B' ? 41.2 : (camId === 'cam_L2_A' ? 64.5 : 79.3)) : 0.0;
      this.cameraObservations.set(camId, obsList);
    });
  }

  /**
   * Multi-Camera Fusion & Deduplication Engine:
   * - Maps all observations across all 6 cameras by plant_id.
   * - Deduplicates: each canonical plant in this.plants is updated ONCE (never duplicated).
   * - When observed by 2+ cameras, blends metrics and flags is_dual_cam: true with observed_by array.
   */
  private fuseMultiCameraObservations(): void {
    const plantObsMap = new Map<string, Array<{ cam_id: string; data: any }>>();

    this.cameraObservations.forEach((plantsList, camId) => {
      for (const p of plantsList) {
        if (!p.plant_id) continue;
        const list = plantObsMap.get(p.plant_id) || [];
        list.push({ cam_id: camId, data: p });
        plantObsMap.set(p.plant_id, list);
      }
    });

    for (const canonicalPlant of this.plants) {
      const pid = canonicalPlant.plant_id;
      const obsList = plantObsMap.get(pid);

      if (!obsList || obsList.length === 0) {
        if (this.rigMode === 'physical_live') {
          canonicalPlant.canopy_coverage_pct = 0.0;
          canonicalPlant.chlorosis_pct = 0.0;
          canonicalPlant.necrosis_pct = 0.0;
          canonicalPlant.health_score = 100.0;
          canonicalPlant.stress_state = 'healthy';
          canonicalPlant.anomaly_status = 'normal';
          canonicalPlant.leaf_angle_deg = 0.0;
          canonicalPlant.observed_by = [];
          canonicalPlant.is_dual_cam = false;
          canonicalPlant.diagnosis = 'Physical Testbed: Unmonitored or Empty net pot hole.';
          canonicalPlant.recommendation = 'Ready for seedling transplanting or rockwool insertion.';
        }
        continue;
      }

      // 1 or more camera observations available
      const observedBy = obsList.map((o) => o.cam_id);
      canonicalPlant.observed_by = observedBy;
      canonicalPlant.is_dual_cam = observedBy.length >= 2;

      if (obsList.length === 1) {
        const o = obsList[0].data;
        canonicalPlant.cam_id = obsList[0].cam_id;
        canonicalPlant.health_score = o.health_score ?? canonicalPlant.health_score;
        canonicalPlant.chlorosis_pct = o.chlorosis_pct ?? 0.0;
        canonicalPlant.necrosis_pct = o.necrosis_pct ?? 0.0;
        canonicalPlant.canopy_coverage_pct = +(o.canopy_pixels ? o.canopy_pixels / 500 : (o.canopy_coverage_pct ?? 25.0)).toFixed(1);
        canonicalPlant.leaf_angle_deg = o.leaf_angle_deg ?? canonicalPlant.leaf_angle_deg;
        canonicalPlant.height_cm = o.height_cm ?? canonicalPlant.height_cm;
        canonicalPlant.biomass_estimate_g = o.biomass_estimate_g ?? canonicalPlant.biomass_estimate_g;
        canonicalPlant.stress_state = o.stress_state ?? 'healthy';
        canonicalPlant.anomaly_status = o.anomaly_status ?? 'normal';
        canonicalPlant.diagnosis = `Stage 1 YOLOv8 Conf: ${(o.confidence ?? 0.85).toFixed(2)}. Stage 2: ${o.stress_state === 'healthy' ? 'Optimal foliar tissue' : (o.stress_state || 'HEALTHY').toUpperCase() + ' detected.'
          }`;
        canonicalPlant.last_updated = new Date().toISOString();
      } else {
        // Multi-Camera Fused Observation (Same plant viewed by 2 or more cameras)
        const n = obsList.length;
        const avgHealth = +(obsList.reduce((acc, o) => acc + (o.data.health_score ?? 100), 0) / n).toFixed(1);
        const avgChlorosis = +(obsList.reduce((acc, o) => acc + (o.data.chlorosis_pct ?? 0), 0) / n).toFixed(1);
        const avgNecrosis = +(obsList.reduce((acc, o) => acc + (o.data.necrosis_pct ?? 0), 0) / n).toFixed(1);
        const maxCanopy = Math.max(...obsList.map((o) => +(o.data.canopy_pixels ? o.data.canopy_pixels / 500 : (o.data.canopy_coverage_pct ?? 25.0))));
        const avgAngle = +(obsList.reduce((acc, o) => acc + (o.data.leaf_angle_deg ?? 45), 0) / n).toFixed(1);
        const avgBiomass = +(obsList.reduce((acc, o) => acc + (o.data.biomass_estimate_g ?? 50), 0) / n).toFixed(1);
        const avgHeight = +(obsList.reduce((acc, o) => acc + (o.data.height_cm ?? 8), 0) / n).toFixed(1);

        const hasNecrosis = obsList.some((o) => o.data.stress_state === 'necrosis');
        const hasChlorosis = obsList.some((o) => o.data.stress_state === 'chlorosis');
        const stress = hasNecrosis ? 'necrosis' : (hasChlorosis ? 'chlorosis' : 'healthy');
        const anomaly = hasNecrosis ? 'critical' : (hasChlorosis ? 'warning' : 'normal');

        canonicalPlant.health_score = avgHealth;
        canonicalPlant.chlorosis_pct = avgChlorosis;
        canonicalPlant.necrosis_pct = avgNecrosis;
        canonicalPlant.canopy_coverage_pct = +maxCanopy.toFixed(1);
        canonicalPlant.leaf_angle_deg = avgAngle;
        canonicalPlant.height_cm = avgHeight;
        canonicalPlant.biomass_estimate_g = avgBiomass;
        canonicalPlant.stress_state = stress;
        canonicalPlant.anomaly_status = anomaly;
        canonicalPlant.diagnosis = `Multi-Camera Fused [${observedBy.join(' + ')}]: Blended foliar observation across ${n} cameras. Dual-angle coverage eliminates occlusion.`;
        canonicalPlant.recommendation = hasNecrosis
          ? 'Tipburn/necrosis detected across multi-cam angles. Check calcium and airflow.'
          : (hasChlorosis ? 'Chlorosis detected across multi-cam angles. Check nutrient EC/pH.' : 'Optimal multi-cam foliar indices.');
        canonicalPlant.last_updated = new Date().toISOString();
      }
    }
  }

  /**
   * Returns current slot mappings for all cameras, detected slots, and overlapping plants
   */
  public getCameraMappings() {
    const mappings = this.cameraSlotMappings;
    const detectedSlotsByCam: Record<string, any[]> = {};
    const plantToCams: Record<string, string[]> = {};

    this.cameras.forEach((cam) => {
      detectedSlotsByCam[cam.cam_id] = cam.detected_slots || [];
    });

    Object.entries(mappings).forEach(([camId, slotMap]) => {
      Object.values(slotMap).forEach((pid) => {
        if (!plantToCams[pid]) plantToCams[pid] = [];
        if (!plantToCams[pid].includes(camId)) {
          plantToCams[pid].push(camId);
        }
      });
    });

    const overlappingPlants = Object.entries(plantToCams)
      .filter(([_, cams]) => cams.length > 1)
      .map(([pid, cams]) => ({ plant_id: pid, cameras: cams }));

    return {
      mappings,
      detected_slots: detectedSlotsByCam,
      overlapping_plants: overlappingPlants
    };
  }

  /**
   * Returns slot mapping for a single camera
   */
  public getCameraMapping(camId: string) {
    return {
      cam_id: camId,
      mapping: this.cameraSlotMappings[camId] || {},
      detected_slots: this.cameras.find((c) => c.cam_id === camId)?.detected_slots || []
    };
  }

  /**
   * Updates user-defined Plant ID mapping for detected slots on a camera.
   * Forwards to SPARSH 5G server (cam_L1_A) or Raspberry Pi node (cam_L1_B).
   */
  public async updateCameraMapping(camId: string, mapping: Record<number | string, string>): Promise<boolean> {
    const normalized: Record<number, string> = {};
    Object.entries(mapping).forEach(([slot, pid]) => {
      normalized[parseInt(slot, 10)] = pid;
    });
    this.cameraSlotMappings[camId] = normalized;

    // Camera 1: SPARSH 5G Camera (port 8088)
    if (camId === 'cam_L1_A') {
      try {
        const postData = JSON.stringify({ cam_id: camId, mapping: normalized });
        await new Promise<void>((resolve, reject) => {
          const req = http.request(
            {
              hostname: this.sparsh5gIp,
              port: this.sparsh5gPort,
              path: '/mapping',
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
              },
              timeout: 3000
            },
            (res) => {
              res.on('data', () => { });
              res.on('end', () => resolve());
            }
          );
          req.on('error', (err) => reject(err));
          req.write(postData);
          req.end();
        });
      } catch (e) {
        console.warn('Failed to forward mapping to SPARSH 5G Camera server:', e);
      }
    }

    // Camera 2: Raspberry Pi hardware camera (port 8085)
    if (camId === 'cam_L1_B') {
      try {
        const postData = JSON.stringify({ cam_id: camId, mapping: normalized });
        await new Promise<void>((resolve, reject) => {
          const req = http.request(
            {
              hostname: this.rpiIp,
              port: this.rpiPort,
              path: '/mapping',
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
              },
              timeout: 3000
            },
            (res) => {
              res.on('data', () => { });
              res.on('end', () => resolve());
            }
          );
          req.on('error', (err) => reject(err));
          req.write(postData);
          req.end();
        });
      } catch (e) {
        console.warn('Failed to forward mapping to Raspberry Pi:', e);
      }
    }

    // Refresh simulation / telemetry & re-fuse
    await Promise.all([this.pollSparsh5G(), this.pollRaspberryPi()]);
    return true;
  }

  /**
   * Returns metadata for all 6 cameras
   */
  public getCameras(): CameraSpec[] {
    return this.cameras;
  }

  public getLastRpiFrame(): Buffer | null {
    return this.lastRpiFrame;
  }

  /**
   * Returns current mapped hydroponics slots, occupancy states, and active plant conversions
   */
  public getSlotRegistry() {
    const fs = require('fs');
    const path = require('path');
    const regPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/slot_registry.json');
    if (fs.existsSync(regPath)) {
      try {
        const raw = fs.readFileSync(regPath, 'utf8');
        return JSON.parse(raw);
      } catch (e: any) {
        return { error: 'Failed to read slot registry: ' + e.message };
      }
    }
    return { camera_id: 'cam_L1_B', total_slots: 0, slots: {} };
  }

  /**
   * Scans current camera frame with slot_tracker and emits signals
   */
  public async scanSlots(): Promise<any> {
    const { execFile } = require('child_process');
    const path = require('path');
    const scriptPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/slot_tracker.py');
    const pythonExe = process.platform === 'win32' ? 'python' : 'python3';

    return new Promise((resolve) => {
      execFile(pythonExe, [scriptPath], { timeout: 20000 }, (err: any, stdout: string) => {
        if (err) {
          console.warn('[SlotTracker] Scan error:', err.message);
        }
        this.loadSlotRegistryIntoCameras();
        const registry = this.getSlotRegistry();
        resolve(registry);
      });
    });
  }

  /**
   * Updates mapping from a slot ID (e.g. SLOT_01) to a custom/canonical Plant ID (e.g. P_L1_T1_01)
   */
  public updateSlotPlantMapping(slotId: string, plantId: string): any {
    const fs = require('fs');
    const path = require('path');
    const regPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/slot_registry.json');
    if (!fs.existsSync(regPath)) {
      return { error: 'Slot registry not found. Please calibrate slots first.' };
    }
    try {
      const data = JSON.parse(fs.readFileSync(regPath, 'utf8'));
      if (data.slots && data.slots[slotId]) {
        data.slots[slotId].default_plant_id = plantId;
        if (data.slots[slotId].status === 'occupied') {
          data.slots[slotId].active_plant_id = plantId;
        }
        data.slots[slotId].last_updated = new Date().toISOString();
        fs.writeFileSync(regPath, JSON.stringify(data, null, 2), 'utf8');

        if (this.io) {
          this.io.emit('hydro:slot_signal', {
            signal: 'SLOT_MAPPING_UPDATED',
            slot_id: slotId,
            plant_id: plantId,
            status: data.slots[slotId].status,
            timestamp: new Date().toISOString()
          });
        }
        return { success: true, slot: data.slots[slotId] };
      }
      return { error: `Slot ${slotId} not found in registry` };
    } catch (e: any) {
      return { error: e.message };
    }
  }

  /**
   * Simulates or registers a plant being placed in a specific slot (or auto-detected from CV)
   * Converts Slot ID -> Plant ID and emits 'SLOT_FILLED_WITH_PLANT' signal
   */
  public plantInSlot(slotId: string, plantId?: string): any {
    const fs = require('fs');
    const path = require('path');
    const regPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/slot_registry.json');
    if (!fs.existsSync(regPath)) return { error: 'Slot registry not found' };

    try {
      const data = JSON.parse(fs.readFileSync(regPath, 'utf8'));
      const slot = data.slots?.[slotId];
      if (!slot) return { error: `Slot ${slotId} not found` };

      const targetPlantId = plantId || slot.default_plant_id || `PLANT_${slot.slot_number}`;
      const prevStatus = slot.status;
      slot.status = 'occupied';
      slot.active_plant_id = targetPlantId;
      slot.confidence = 0.98;
      slot.last_signal = 'SLOT_FILLED_WITH_PLANT';
      slot.last_updated = new Date().toISOString();

      fs.writeFileSync(regPath, JSON.stringify(data, null, 2), 'utf8');
      this.loadSlotRegistryIntoCameras();

      const signalEvent = {
        signal: 'SLOT_FILLED_WITH_PLANT',
        slot_id: slotId,
        slot_number: slot.slot_number,
        plant_id: targetPlantId,
        previous_state: prevStatus.toUpperCase(),
        current_state: 'OCCUPIED',
        confidence: 0.98,
        coordinates: slot.box,
        timestamp: new Date().toISOString(),
        message: `Slot ${slotId} filled with plant -> Converted to Plant ID: ${targetPlantId}`
      };

      if (this.io) {
        this.io.emit('hydro:slot_signal', signalEvent);
        this.io.emit('hydro:cv_update', {
          timestamp: new Date().toISOString(),
          plants: this.plants,
          cameras: this.cameras,
          summary: this.getSummary()
        });
      }

      console.log(`[SLOT SIGNAL] ${signalEvent.message}`);
      this.triggerSlotReRender();
      return { success: true, event: signalEvent, slot };
    } catch (e: any) {
      return { error: e.message };
    }
  }

  /**
   * Empties a slot (e.g. harvest or removal) and reverts to empty slot ID
   */
  public emptySlot(slotId: string): any {
    const fs = require('fs');
    const path = require('path');
    const regPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/slot_registry.json');
    if (!fs.existsSync(regPath)) return { error: 'Slot registry not found' };

    try {
      const data = JSON.parse(fs.readFileSync(regPath, 'utf8'));
      const slot = data.slots?.[slotId];
      if (!slot) return { error: `Slot ${slotId} not found` };

      const prevPlantId = slot.active_plant_id || slot.default_plant_id;
      const prevStatus = slot.status;
      slot.status = 'empty';
      slot.active_plant_id = null;
      slot.confidence = 0.95;
      slot.last_signal = 'PLANT_REMOVED_SLOT_EMPTY';
      slot.last_updated = new Date().toISOString();

      fs.writeFileSync(regPath, JSON.stringify(data, null, 2), 'utf8');
      this.loadSlotRegistryIntoCameras();

      const signalEvent = {
        signal: 'PLANT_REMOVED_SLOT_EMPTY',
        slot_id: slotId,
        slot_number: slot.slot_number,
        previous_plant_id: prevPlantId,
        previous_state: 'OCCUPIED',
        current_state: 'EMPTY',
        confidence: 0.95,
        coordinates: slot.box,
        timestamp: new Date().toISOString(),
        message: `Plant removed from ${slotId} (was ${prevPlantId}) -> Reverted to EMPTY slot`
      };

      if (this.io) {
        this.io.emit('hydro:slot_signal', signalEvent);
        this.io.emit('hydro:cv_update', {
          timestamp: new Date().toISOString(),
          plants: this.plants,
          cameras: this.cameras,
          summary: this.getSummary()
        });
      }

      console.log(`[SLOT SIGNAL] ${signalEvent.message}`);
      this.triggerSlotReRender();
      return { success: true, event: signalEvent, slot };
    } catch (e: any) {
      return { error: e.message };
    }
  }

  /**
   * Triggers an asynchronous re-render of the Raspberry Pi camera annotated frame
   * with RED circles on slots and GREEN boxes on plants.
   */
  public triggerSlotReRender(): void {
    try {
      const path = require('path');
      const fs = require('fs');
      const os = require('os');
      const { execFile } = require('child_process');

      const trackerScript = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/slot_tracker.py');
      const rawRpiPath = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/dataset_rpi_closeup/raw/live_rpi_now.jpg');
      const tempDir = os.tmpdir();
      const inJpg = path.join(tempDir, 'rpi_live_in.jpg');
      const outJpg = path.join(tempDir, 'rpi_live_annotated.jpg');

      if (!fs.existsSync(inJpg) && fs.existsSync(rawRpiPath)) {
        fs.copyFileSync(rawRpiPath, inJpg);
      }

      const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
      execFile(
        pythonCmd,
        [trackerScript, '--image', inJpg, '--output', outJpg, '--json'],
        { timeout: 10000 },
        (err: any) => {
          if (!err && fs.existsSync(outJpg)) {
            try {
              this.lastRpiAnnotatedFrame = fs.readFileSync(outJpg);
              if (this.io) {
                this.io.emit('hydro:cv_update', {
                  timestamp: new Date().toISOString(),
                  plants: this.plants,
                  cameras: this.cameras,
                  summary: this.getSummary()
                });
              }
            } catch { }
          }
        }
      );
    } catch (e) {
      console.warn('[RE-RENDER] Error:', e);
    }
  }

  public getLastRpiAnnotatedFrame(): Buffer | null {
    return this.lastRpiAnnotatedFrame || this.lastRpiFrame;
  }

  /**
   * Runs the fine-tuned CV engine on the active Raspberry Pi camera frame
   * to produce an annotated JPEG with red bounding circles around slots and green boxes around plants.
   */
  public generateRpiAnnotatedFrame(): void {
    if (this.isAnnotatingRpi || !this.lastRpiFrame) return;
    this.isAnnotatingRpi = true;

    try {
      const path = require('path');
      const fs = require('fs');
      const os = require('os');
      const { execFile } = require('child_process');

      const trackerScript = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/slot_tracker.py');
      const tempDir = os.tmpdir();
      const inJpg = path.join(tempDir, 'rpi_live_in.jpg');
      const outJpg = path.join(tempDir, 'rpi_live_annotated.jpg');

      fs.writeFile(inJpg, this.lastRpiFrame, (writeErr: any) => {
        if (writeErr) {
          this.isAnnotatingRpi = false;
          return;
        }

        const linuxVenv = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/.venv/bin/python');
        const pythonCmd = process.platform === 'win32'
          ? 'python'
          : (fs.existsSync(linuxVenv) ? linuxVenv : 'python3');
        execFile(
          pythonCmd,
          [trackerScript, '--image', inJpg, '--output', outJpg, '--json'],
          { timeout: 45000, maxBuffer: 10 * 1024 * 1024 },
          (err: any, stdout: string) => {
            this.isAnnotatingRpi = false;
            if (err) {
              console.warn('[RPI-ANNOTATE] Process error:', err.message);
            }
            if (!err && fs.existsSync(outJpg)) {
              try {
                this.lastRpiAnnotatedFrame = fs.readFileSync(outJpg);
                const jsonStart = stdout.indexOf('{');
                const jsonEnd = stdout.lastIndexOf('}');
                if (jsonStart !== -1 && jsonEnd !== -1) {
                  const result = JSON.parse(stdout.slice(jsonStart, jsonEnd + 1));
                  if (result.detected_slots && result.detected_slots.length > 0) {
                    this.cameras[1].detected_slots = result.detected_slots;
                    this.cameras[1].total_holes_detected = result.total_slots || result.detected_slots.length;
                    this.cameras[1].empty_holes_detected = result.empty_slots;
                    this.cameras[1].plants_detected = result.occupied_slots;
                    this.cameras[1].pipes_detected = 3;

                    if (this.io) {
                      this.io.emit('hydro:cv_update', {
                        timestamp: new Date().toISOString(),
                        plants: this.plants,
                        cameras: this.cameras,
                        summary: this.getSummary()
                      });
                    }
                  }
                }
              } catch { }
            }
          }
        );
      });
    } catch {
      this.isAnnotatingRpi = false;
    }
  }

  /**
   * Returns full plant array with CV diagnostics
   */
  public getPlants(layer?: number): PlantCVData[] {
    if (layer && layer >= 1 && layer <= 3) {
      return this.plants.filter((p) => p.layer_number === layer);
    }
    return this.plants;
  }

  /**
   * Returns a specific plant by ID
   */
  public getPlantById(plantId: string): PlantCVData | undefined {
    return this.plants.find((p) => p.plant_id.toLowerCase() === plantId.toLowerCase());
  }

  /**
   * Summary overview metrics
   */
  public getSummary() {
    const totalPlants = this.plants.length;
    const healthyCount = this.plants.filter((p) => p.stress_state === 'healthy').length;
    const chlorosisCount = this.plants.filter((p) => p.stress_state === 'chlorosis').length;
    const necrosisCount = this.plants.filter((p) => p.stress_state === 'necrosis').length;
    const avgHealth = +(this.plants.reduce((acc, p) => acc + p.health_score, 0) / totalPlants).toFixed(1);
    const avgChlorosis = +(this.plants.reduce((acc, p) => acc + p.chlorosis_pct, 0) / totalPlants).toFixed(1);
    const avgNecrosis = +(this.plants.reduce((acc, p) => acc + p.necrosis_pct, 0) / totalPlants).toFixed(1);

    const emptyHoles = this.plants.filter((p) => (p.canopy_coverage_pct ?? 0) === 0).length;
    const activePlants = totalPlants - emptyHoles;
    const dualCamCount = this.plants.filter((p) => p.is_dual_cam).length;

    return {
      rig_mode: this.rigMode,
      total_cameras: 6,
      active_cameras: 6,
      rpi_hardware_online: this.isRpiReachable,
      rpi_ip: this.rpiIp,
      total_pipes_monitored: 5,
      total_holes_monitored: totalPlants,
      empty_holes_count: emptyHoles,
      active_plants_count: activePlants,
      dual_camera_plants_count: dualCamCount,
      total_plants: totalPlants,
      healthy_plants: healthyCount,
      chlorosis_alerts: chlorosisCount,
      necrosis_alerts: necrosisCount,
      overall_health_score: avgHealth,
      average_chlorosis_pct: avgChlorosis,
      average_necrosis_pct: avgNecrosis,
      last_scan: new Date().toISOString()
    };
  }

  /**
   * Fetches latest frame for a camera (hardware proxy for cam_L1_A/cam_L1_B or generated frame)
   */
  public async getCameraFrame(camId: string): Promise<Buffer> {
    if (camId === 'cam_L1_A' && this.lastSparshFrame) {
      return this.lastSparshFrame;
    }
    if (camId === 'cam_L1_B' && this.lastRpiFrame) {
      return this.lastRpiFrame;
    }
    return this.generateSyntheticCVFrame(camId);
  }

  /**
   * Generates a high-fidelity synthetic JPEG frame with CV HUD overlay for simulated cameras
   */
  public generateSyntheticCVFrame(camId: string): Buffer {
    const cam = this.cameras.find((c) => c.cam_id === camId) || this.cameras[0];
    const mapping = this.cameraSlotMappings[camId] || {};
    const mappedPids = Object.values(mapping);

    const targetPlants = mappedPids.length > 0
      ? mappedPids.map((pid) => this.plants.find((p) => p.plant_id === pid)).filter(Boolean) as PlantCVData[]
      : this.plants.filter((p) => p.cam_id === camId).slice(0, 4);

    const hasChlorosis = cam.chlorosis_detected;
    const hasNecrosis = cam.necrosis_detected;

    // Build SVG image with realistic hydroponic NFT tube, green plants, and HUD bounding boxes
    const width = 1280;
    const height = 720;

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
        <defs>
          <linearGradient id="bg" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#0b1319" />
            <stop offset="100%" stop-color="#141f27" />
          </linearGradient>
          <linearGradient id="pvc" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#2a3844" />
            <stop offset="50%" stop-color="#475b6d" />
            <stop offset="100%" stop-color="#2a3844" />
          </linearGradient>
          <linearGradient id="leaf_healthy" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#4ade80" />
            <stop offset="100%" stop-color="#15803d" />
          </linearGradient>
          <linearGradient id="leaf_chlorosis" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fef08a" />
            <stop offset="50%" stop-color="#eab308" />
            <stop offset="100%" stop-color="#65a30d" />
          </linearGradient>
          <linearGradient id="leaf_necrosis" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#78350f" />
            <stop offset="60%" stop-color="#451a03" />
            <stop offset="100%" stop-color="#15803d" />
          </linearGradient>
        </defs>

        <!-- Background -->
        <rect width="${width}" height="${height}" fill="url(#bg)" />

        <!-- Hydroponic NFT Channel/Tube -->
        <rect x="80" y="260" width="1120" height="200" rx="20" fill="url(#pvc)" stroke="#566e82" stroke-width="4" />
        <line x1="80" y1="360" x2="1200" y2="360" stroke="#334454" stroke-width="2" stroke-dasharray="10 10" />

        <!-- Plants Along Tube -->
        ${targetPlants.slice(0, 4)
        .map((p, idx) => {
          const cx = 190 + idx * 290;
          const cy = 360;
          const isEmpty = (p.canopy_coverage_pct ?? 0) === 0;
          const isChl = p.stress_state === 'chlorosis';
          const isNec = p.stress_state === 'necrosis';
          const leafGrad = isChl ? 'url(#leaf_chlorosis)' : (isNec ? 'url(#leaf_necrosis)' : 'url(#leaf_healthy)');

          if (isEmpty) {
            return `
                <!-- Natural Unannotated Net Pot Hole -->
                <circle cx="${cx}" cy="${cy}" r="65" fill="#151e28" stroke="#334155" stroke-width="2" />
                <circle cx="${cx}" cy="${cy}" r="35" fill="#0b1118" stroke="#1e293b" stroke-width="1.5" />
              `;
          }

          return `
              <!-- Net pot ring -->
              <circle cx="${cx}" cy="${cy}" r="65" fill="#1e293b" stroke="#0f172a" stroke-width="3" />

              <!-- Leaves -->
              <ellipse cx="${cx - 25}" cy="${cy - 30}" rx="45" ry="30" fill="${leafGrad}" transform="rotate(-30 ${cx - 25} ${cy - 30})" />
              <ellipse cx="${cx + 25}" cy="${cy - 30}" rx="45" ry="30" fill="${leafGrad}" transform="rotate(30 ${cx + 25} ${cy - 30})" />
              <ellipse cx="${cx - 35}" cy="${cy + 10}" rx="48" ry="32" fill="${leafGrad}" transform="rotate(-60 ${cx - 35} ${cy + 10})" />
              <ellipse cx="${cx + 35}" cy="${cy + 10}" rx="48" ry="32" fill="${leafGrad}" transform="rotate(60 ${cx + 35} ${cy + 10})" />
              <ellipse cx="${cx}" cy="${cy - 10}" rx="38" ry="38" fill="${leafGrad}" />

              <!-- 🟢 ACCURATE GREEN BOUNDING BOX FOR DETECTED PLANT -->
              <rect x="${cx - 85}" y="${cy - 95}" width="170" height="175" fill="none" stroke="#22c55e" stroke-width="3.5" />
              <!-- Tech corner markers -->
              <line x1="${cx - 85}" y1="${cy - 95}" x2="${cx - 70}" y2="${cy - 95}" stroke="#ffffff" stroke-width="2" />
              <line x1="${cx - 85}" y1="${cy - 95}" x2="${cx - 85}" y2="${cy - 80}" stroke="#ffffff" stroke-width="2" />
              <line x1="${cx + 85}" y1="${cy - 95}" x2="${cx + 70}" y2="${cy - 95}" stroke="#ffffff" stroke-width="2" />
              <line x1="${cx + 85}" y1="${cy - 95}" x2="${cx + 85}" y2="${cy - 80}" stroke="#ffffff" stroke-width="2" />
              <line x1="${cx - 85}" y1="${cy + 80}" x2="${cx - 70}" y2="${cy + 80}" stroke="#ffffff" stroke-width="2" />
              <line x1="${cx - 85}" y1="${cy + 80}" x2="${cx - 85}" y2="${cy + 65}" stroke="#ffffff" stroke-width="2" />
              <line x1="${cx + 85}" y1="${cy + 80}" x2="${cx + 70}" y2="${cy + 80}" stroke="#ffffff" stroke-width="2" />
              <line x1="${cx + 85}" y1="${cy + 80}" x2="${cx + 85}" y2="${cy + 65}" stroke="#ffffff" stroke-width="2" />

              <!-- Green Badge -->
              <rect x="${cx - 85}" y="${cy - 124}" width="170" height="26" fill="#22c55e" rx="4" />
              <text x="${cx - 80}" y="${cy - 106}" font-family="monospace" font-size="12" font-weight="bold" fill="#000000">
                ${p.plant_id} [PLANT: ${p.health_score.toFixed(0)}%]
              </text>

              <!-- Dual-Cam Sync Badge -->
              ${p.is_dual_cam
              ? `<rect x="${cx + 10}" y="${cy - 146}" width="75" height="18" fill="#0284c7" rx="3" />
                     <text x="${cx + 14}" y="${cy - 133}" font-family="monospace" font-size="9" font-weight="bold" fill="#ffffff">
                       ⚡ DUAL-CAM
                     </text>`
              : ''
            }

              <!-- Diagnostic sub-tag -->
              <rect x="${cx - 85}" y="${cy + 82}" width="170" height="20" fill="rgba(0,0,0,0.85)" rx="3" />
              <text x="${cx - 80}" y="${cy + 96}" font-family="monospace" font-size="11" fill="#4ade80">
                ${isNec ? `NECROSIS: ${p.necrosis_pct}%` : (isChl ? `CHLOROSIS: ${p.chlorosis_pct}%` : `NORMAL (ExG: 2G-R-B)`)}
              </text>
            `;
        })
        .join('\n')}

        <!-- Camera HUD Header -->
        <rect x="30" y="24" width="1220" height="54" fill="rgba(15,23,42,0.85)" rx="8" stroke="rgba(255,255,255,0.1)" />
        <circle cx="56" cy="51" r="7" fill="${cam.status === 'online' ? '#22c55e' : '#38bdf8'}" />
        <text x="74" y="56" font-family="'Plus Jakarta Sans', monospace, sans-serif" font-size="15" font-weight="bold" fill="#f8fafc">
          [LIVE CV STREAM] ${cam.name} (${cam.cam_id}) — ${cam.angle}
        </text>
        <text x="960" y="56" font-family="monospace" font-size="14" fill="#94a3b8">
          CANOPY: ${cam.canopy_coverage_pct}% | HEALTH: ${cam.avg_health}%
        </text>

        <!-- Condition Warning Overlay -->
        ${hasChlorosis
        ? `<rect x="30" y="90" width="360" height="32" rx="6" fill="rgba(234,179,8,0.2)" stroke="#eab308" />
               <text x="45" y="111" font-family="sans-serif" font-size="12" font-weight="bold" fill="#fef08a">
                 ⚠️ WARNING: Chlorosis Detected in Canopy
               </text>`
        : ''
      }
        ${hasNecrosis
        ? `<rect x="30" y="90" width="360" height="32" rx="6" fill="rgba(239,68,68,0.2)" stroke="#ef4444" />
               <text x="45" y="111" font-family="sans-serif" font-size="12" font-weight="bold" fill="#fca5a5">
                 🚨 ALERT: Necrosis / Tipburn Lesion Detected
               </text>`
        : ''
      }
      </svg>
    `;

    return Buffer.from(svg);
  }

  /**
   * Forces an immediate rescan of CV models
   */
  public async triggerScan() {
    await this.pollRaspberryPi();

    // Trigger alert if needed
    const stressedPlants = this.plants.filter((p) => p.anomaly_status !== 'normal');
    if (stressedPlants.length > 0) {
      const topIssue = stressedPlants[0];
      hydroAlertEngine.triggerAlert(
        1,
        'Central',
        topIssue.anomaly_status === 'critical' ? 'Critical' : 'Warning',
        `CV Model Alert: ${topIssue.plant_id} diagnosed with ${topIssue.stress_state.toUpperCase()} (Chlorosis: ${topIssue.chlorosis_pct}%, Necrosis: ${topIssue.necrosis_pct}%). ${topIssue.recommendation}`
      );
    }

    return this.getSummary();
  }

  public getLastBasilAnnotatedFrame(): Buffer | null {
    return this.lastBasilAnnotatedFrame;
  }

  public getLastBasilRawFrame(): Buffer | null {
    return this.lastSparshFrame;
  }

  public getLastExtraAnnotatedFrame(camId: string): Buffer | null {
    return this.extraCamAnnotatedFrames[camId] || null;
  }

  public getLastExtraRawFrame(camId: string): Buffer | null {
    return this.extraCamFrames[camId] || null;
  }

  public async pollExtraRpiCamera(camId: string, port: number): Promise<boolean> {
    const targetIp = this.sparsh5gIp || '192.168.0.30';
    return new Promise<boolean>((resolve) => {
      const req = http.get(`http://${targetIp}:${port}/frame`, { timeout: 2500 }, (res) => {
        if (res.statusCode === 200) {
          const chunks: Buffer[] = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            this.extraCamFrames[camId] = Buffer.concat(chunks);
            const cam = this.cameras.find((c) => c.cam_id === camId);
            if (cam) {
              cam.status = 'online';
              cam.ip_address = targetIp;
              cam.port = port;
            }
            this.generateExtraAnnotatedFrame(camId);
            resolve(true);
          });
        } else {
          resolve(false);
        }
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => { req.destroy(); resolve(false); });
    });
  }

  private generateExtraAnnotatedFrame(camId: string): void {
    const rawFrame = this.extraCamFrames[camId];
    if (this.isAnnotatingExtra[camId] || !rawFrame) return;
    this.isAnnotatingExtra[camId] = true;

    try {
      const path = require('path');
      const fs = require('fs');
      const os = require('os');
      const { execFile } = require('child_process');

      const trackerScript = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/slot_tracker.py');
      const registryFile = path.resolve(__dirname, `../../../ml_models/hydroponics_yolov8/slot_registry_${camId}.json`);
      if (!fs.existsSync(trackerScript) || !fs.existsSync(registryFile)) {
        this.isAnnotatingExtra[camId] = false;
        return;
      }

      const tempDir = os.tmpdir();
      const inJpg = path.join(tempDir, `${camId}_live_in.jpg`);
      const outJpg = path.join(tempDir, `${camId}_live_annotated.jpg`);

      fs.writeFile(inJpg, rawFrame, (writeErr: any) => {
        if (writeErr) {
          this.isAnnotatingExtra[camId] = false;
          return;
        }
        const linuxVenv = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/.venv/bin/python');
        const pythonCmd = process.platform === 'win32'
          ? 'python'
          : (fs.existsSync(linuxVenv) ? linuxVenv : 'python3');
        execFile(
          pythonCmd,
          [trackerScript, '--image', inJpg, '--camera', camId, '--registry', registryFile, '--output', outJpg, '--json'],
          { timeout: 45000, maxBuffer: 10 * 1024 * 1024 },
          (err: any, stdout: string) => {
            this.isAnnotatingExtra[camId] = false;
            if (!err && fs.existsSync(outJpg)) {
              try {
                this.extraCamAnnotatedFrames[camId] = fs.readFileSync(outJpg);
                const jsonStart = stdout.indexOf('{');
                const jsonEnd = stdout.lastIndexOf('}');
                if (jsonStart !== -1 && jsonEnd !== -1) {
                  const res = JSON.parse(stdout.slice(jsonStart, jsonEnd + 1));
                  const cam = this.cameras.find((c) => c.cam_id === camId);
                  if (cam) {
                    cam.detected_slots = res.detected_slots || cam.detected_slots;
                    cam.total_holes_detected = res.total_slots ?? cam.total_holes_detected;
                    cam.empty_holes_detected = res.empty_slots ?? cam.empty_holes_detected;
                    cam.plants_detected = res.occupied_slots ?? 0;
                  }
                }
              } catch { }
            }
          }
        );
      });
    } catch {
      this.isAnnotatingExtra[camId] = false;
    }
  }

  private generateBasilAnnotatedFrame(): void {
    if (this.isAnnotatingBasil || !this.lastSparshFrame) return;
    this.isAnnotatingBasil = true;

    try {
      const path = require('path');
      const fs = require('fs');
      const os = require('os');
      const { execFile } = require('child_process');

      const diagScript = path.resolve(__dirname, '../../../ml_models/italian_basil_cv/basil_cv_diagnostic_agent.py');
      if (!fs.existsSync(diagScript)) {
        this.isAnnotatingBasil = false;
        return;
      }

      const tempDir = os.tmpdir();
      const inJpg = path.join(tempDir, 'basil_live_in.jpg');
      const outJpg = path.join(tempDir, 'basil_live_annotated.jpg');

      fs.writeFile(inJpg, this.lastSparshFrame, (writeErr: any) => {
        if (writeErr) {
          this.isAnnotatingBasil = false;
          return;
        }
        const linuxVenv = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/.venv/bin/python');
        const pythonCmd = process.platform === 'win32'
          ? 'python'
          : (fs.existsSync(linuxVenv) ? linuxVenv : 'python3');

        execFile(
          pythonCmd,
          [diagScript, '--image', inJpg, '--camera', 'cam_L1_A', '--output', outJpg, '--no-db'],
          { timeout: 45000, maxBuffer: 5 * 1024 * 1024 },
          (err: any, stdout: string, stderr: string) => {
            this.isAnnotatingBasil = false;
            if (err) {
              console.error('[BasilAnnotator] execFile error:', err.message, stderr?.slice(0, 200));
            }
            if (!err && fs.existsSync(outJpg)) {
              try {
                this.lastBasilAnnotatedFrame = fs.readFileSync(outJpg);
                const idx = stdout.indexOf('{');
                if (idx !== -1) {
                  const res = JSON.parse(stdout.slice(idx));
                  if (res.phenotyping) {
                    this.cameras[0].canopy_coverage_pct = res.phenotyping.canopy_coverage_pct ?? this.cameras[0].canopy_coverage_pct;
                    this.cameras[0].plants_detected = res.phenotyping.plant_count ?? 0;
                    this.cameras[0].chlorosis_detected = res.disease_class === 'yellow_leaf';
                    this.cameras[0].necrosis_detected = res.disease_class === 'black_spots' || res.disease_class === 'dying';
                  }
                }
              } catch { }
            }
          }
        );
      });
    } catch {
      this.isAnnotatingBasil = false;
    }
  }

  public getRpiIp(): string {
    return this.rpiIp;
  }

  public getRpiPort(): number {
    return this.rpiPort;
  }

  public setCameraEndpoint(camId: string, ip: string, port: number) {
    if (camId === 'cam_L1_B') {
      this.rpiIp = ip;
      this.rpiPort = port;
      this.cameras[1].ip_address = ip;
      this.cameras[1].port = port;
    } else if (camId === 'cam_L1_A') {
      this.sparsh5gIp = ip;
      this.sparsh5gPort = port;
      this.cameras[0].ip_address = ip;
      this.cameras[0].port = port;
    }
  }

  public getCameraDiagnostics() {
    return {
      cam_L1_A: {
        ip: this.sparsh5gIp,
        port: this.sparsh5gPort,
        reachable: this.isSparsh5gReachable,
        status: this.cameras[0].status
      },
      cam_L1_B: {
        ip: this.rpiIp,
        port: this.rpiPort,
        candidate_ips: this.rpiCandidateIps,
        reachable: this.isRpiReachable,
        status: this.cameras[1].status,
        note: this.isRpiReachable
          ? 'Raspberry Pi camera stream online'
          : `Configured RPi (${this.rpiIp}:${this.rpiPort}) unreachable or empty HTTP reply; using calibrated slot fallback`
      }
    };
  }
}

export const hydroCameraCvService = new HydroCameraCVService();
// Reloaded with calibrated 26 red bounding boxes on marked slots

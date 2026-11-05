import { Router, Request, Response } from 'express';
import http from 'http';
import { hydroCameraCvService } from '../services/hydro-camera-cv.service';

const router = Router();

// GET /api/hydro/cameras - Returns list of all 6 cameras
router.get('/cameras', (req: Request, res: Response) => {
  try {
    const cameras = hydroCameraCvService.getCameras();
    res.json(cameras);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve cameras: ' + error.message });
  }
});

// GET /api/hydro/cameras/mappings - Returns all camera slot mappings, detected slots, and multi-cam overlaps
router.get('/cameras/mappings', (req: Request, res: Response) => {
  try {
    const data = hydroCameraCvService.getCameraMappings();
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve mappings: ' + error.message });
  }
});

// GET /api/hydro/cameras/:camId/mapping - Returns mapping for a specific camera
router.get('/cameras/:camId/mapping', (req: Request, res: Response): any => {
  try {
    const camId = String(req.params.camId);
    const data = hydroCameraCvService.getCameraMapping(camId);
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve camera mapping: ' + error.message });
  }
});

// POST /api/hydro/cameras/:camId/mapping - Updates user-defined Plant ID mapping for detected slots
router.post('/cameras/:camId/mapping', async (req: Request, res: Response): Promise<any> => {
  try {
    const camId = String(req.params.camId);
    const { mapping } = req.body;
    if (!mapping || typeof mapping !== 'object') {
      return res.status(400).json({ error: 'Invalid mapping payload. Expected object { [slot_number]: plant_id }' });
    }
    await hydroCameraCvService.updateCameraMapping(camId, mapping);
    res.json({
      success: true,
      message: `Updated slot mapping for camera ${camId}`,
      cam_id: camId,
      mapping: hydroCameraCvService.getCameraMapping(camId)
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to update mapping: ' + error.message });
  }
});

// GET /api/hydro/slots - Returns all mapped slots, status, and plant IDs
router.get('/slots', (req: Request, res: Response) => {
  try {
    const registry = hydroCameraCvService.getSlotRegistry();
    res.json(registry);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve slot registry: ' + error.message });
  }
});

// POST /api/hydro/slots/scan - Re-scans current camera frame for slot occupancy & plant detection
router.post('/slots/scan', async (req: Request, res: Response) => {
  try {
    const result = await hydroCameraCvService.scanSlots();
    res.json({ message: 'Slot scan completed', registry: result });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to scan slots: ' + error.message });
  }
});

// POST /api/hydro/slots/:slotId/plant - Registers/simulates plant installed into a slot (converts to plant_id and emits signal)
router.post('/slots/:slotId/plant', (req: Request, res: Response): any => {
  try {
    const slotId = String(req.params.slotId);
    const { plant_id } = req.body || {};
    const result = hydroCameraCvService.plantInSlot(slotId, plant_id);
    if (result.error) {
      return res.status(404).json(result);
    }
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to plant in slot: ' + error.message });
  }
});

// POST /api/hydro/slots/:slotId/empty - Empties a slot (reverts to empty slot and emits signal)
router.post('/slots/:slotId/empty', (req: Request, res: Response): any => {
  try {
    const slotId = String(req.params.slotId);
    const result = hydroCameraCvService.emptySlot(slotId);
    if (result.error) {
      return res.status(404).json(result);
    }
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to empty slot: ' + error.message });
  }
});

// POST /api/hydro/slots/:slotId/map - Maps a slot ID to a canonical plant ID
router.post('/slots/:slotId/map', (req: Request, res: Response): any => {
  try {
    const slotId = String(req.params.slotId);
    const { plant_id } = req.body;
    if (!plant_id || typeof plant_id !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid "plant_id" in request body' });
    }
    const result = (hydroCameraCvService as any).updateSlotPlantMapping(slotId, plant_id);
    if (result.error) {
      return res.status(404).json(result);
    }
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to update slot mapping: ' + error.message });
  }
});

// GET /api/hydro/cv/summary - Returns overall CV canopy stats
router.get('/cv/summary', (req: Request, res: Response) => {
  try {
    const summary = hydroCameraCvService.getSummary();
    res.json(summary);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve summary: ' + error.message });
  }
});

// GET /api/hydro/cv/mode - Returns current rig mode ('physical_live' | 'simulated_full')
router.get('/cv/mode', (req: Request, res: Response) => {
  try {
    res.json({ mode: hydroCameraCvService.getRigMode() });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve mode: ' + error.message });
  }
});

// POST /api/hydro/cv/mode - Updates rig mode ('physical_live' | 'simulated_full')
router.post('/cv/mode', (req: Request, res: Response): any => {
  try {
    const { mode } = req.body;
    if (mode !== 'physical_live' && mode !== 'simulated_full') {
      return res.status(400).json({ error: 'Invalid mode. Use "physical_live" or "simulated_full"' });
    }
    hydroCameraCvService.setRigMode(mode);
    res.json({ message: `Rig mode set to ${mode}`, mode });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to set mode: ' + error.message });
  }
});

// GET /api/hydro/cv/plants - Returns list of plants with optional ?layer= filter
router.get('/cv/plants', (req: Request, res: Response) => {
  try {
    const layer = req.query.layer ? parseInt(req.query.layer as string, 10) : undefined;
    const plants = hydroCameraCvService.getPlants(layer);
    res.json(plants);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve plants: ' + error.message });
  }
});

// GET /api/hydro/cv/plants/:plantId - Single plant by ID
router.get('/cv/plants/:plantId', (req: Request, res: Response): any => {
  try {
    const plantId = String(req.params.plantId);
    const plant = hydroCameraCvService.getPlantById(plantId);
    if (!plant) {
      return res.status(404).json({ error: 'Plant not found' });
    }
    res.json(plant);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve plant: ' + error.message });
  }
});

// POST /api/hydro/cv/scan - Trigger immediate CV scan
router.post('/cv/scan', async (req: Request, res: Response) => {
  try {
    const result = await hydroCameraCvService.triggerScan();
    res.json({ message: 'CV inference scan completed', summary: result });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to trigger CV scan: ' + error.message });
  }
});

// GET /api/hydro/cv/crops - Returns multi-crop metadata for all 5 crops
router.get('/cv/crops', (req: Request, res: Response) => {
  res.json({
    crops: [
      {
        id: 'coriander',
        name: 'Coriander / Cilantro',
        scientific_name: 'Coriandrum sativum',
        max_age_days: 45,
        stages: ['Germination (0-7d)', 'Seedling (7-16d)', 'Vegetative (16-29d)', 'Bolting / Harvest (29-45d)'],
        pathologies: ['Powdery Mildew', 'Systemic Chlorosis', 'Bacterial Leaf Spot', 'Foliar Necrosis']
      },
      {
        id: 'lettuce',
        name: 'Looseleaf Butterhead Lettuce',
        scientific_name: 'Lactuca sativa',
        max_age_days: 70,
        stages: ['Germination (0-5d)', 'Seedling (5-14d)', 'Vegetative (14-28d)', 'Mature / Harvest (28-70d)'],
        pathologies: ['Tipburn Necrosis', 'Foliar Chlorosis', 'Downy Mildew', 'Powdery Mildew']
      },
      {
        id: 'basil',
        name: 'Genovese Sweet Basil',
        scientific_name: 'Ocimum basilicum',
        max_age_days: 40,
        stages: ['Germination (0-6d)', 'Seedling (6-13d)', 'Vegetative (13-25d)', 'Flowering / Harvest (25-40d)'],
        pathologies: ['Chilling Shock / Necrosis', 'Downy Mildew', 'Chlorosis', 'Bacterial Spot']
      },
      {
        id: 'spinach',
        name: 'Savoy Hydroponic Spinach',
        scientific_name: 'Spinacia oleracea',
        max_age_days: 70,
        stages: ['Germination (0-7d)', 'Seedling (7-15d)', 'Vegetative (15-35d)', 'Mature / Harvest (35-70d)'],
        pathologies: ['Downy Mildew', 'Tipburn / Necrosis', 'Chlorosis', 'Powdery Mildew']
      },
      {
        id: 'tomato',
        name: 'Dwarf Hydroponic Cherry Tomato',
        scientific_name: 'Solanum lycopersicum',
        max_age_days: 120,
        stages: ['Germination (0-20d)', 'Vegetative (20-45d)', 'Flowering (45-75d)', 'Fruiting / Harvest (75-120d)'],
        pathologies: ['Blossom End Rot (BER)', 'Bacterial Leaf Spot', 'Foliar Chlorosis', 'Powdery Mildew']
      }
    ]
  });
});

// POST /api/hydro/cv/diagnose - Runs fine-tuned Multi-Crop CV Engine inference on selected camera
router.post('/cv/diagnose', async (req: Request, res: Response): Promise<any> => {
  try {
    const { crop = 'lettuce', camera_id = 'cam_L1_A', image_path } = req.body;
    const { execFile } = require('child_process');
    const path = require('path');
    const fs = require('fs');

    const venvPython = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/.venv/bin/python');
    const engineScript = path.resolve(__dirname, '../../../ml_models/hydroponics_yolov8/cv_crop_engine.py');

    // If an image_path is directly provided, use it
    let targetImagePath = image_path;

    // Otherwise, fetch the active live frame from the chosen camera
    if (!targetImagePath) {
      const snapUrl = camera_id === 'cam_L1_B'
        ? 'http://192.168.0.44:8085/frame/cam_L1_A'
        : 'http://192.168.0.21:8088/frame';

      const tempFile = `/tmp/cv_input_${camera_id}_${Date.now()}.jpg`;

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);
        const resp = await fetch(snapUrl, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (resp.ok) {
          const arrBuf = await resp.arrayBuffer();
          fs.writeFileSync(tempFile, Buffer.from(arrBuf));
          targetImagePath = tempFile;
        }
      } catch (fetchErr: any) {
        console.warn('[CV-DIAGNOSE] Live frame fetch failed:', fetchErr.message);
      }
    }

    const args = [engineScript, '--camera', String(camera_id), '--crop', String(crop).toLowerCase(), '--json'];
    if (targetImagePath && fs.existsSync(targetImagePath)) {
      args.push('--image', String(targetImagePath));
    }

    execFile(venvPython, args, { maxBuffer: 10 * 1024 * 1024 }, (error: any, stdout: string, stderr: string) => {
      // Clean up temp file if created
      if (targetImagePath && targetImagePath.startsWith('/tmp/cv_input_') && fs.existsSync(targetImagePath)) {
        try { fs.unlinkSync(targetImagePath); } catch {}
      }

      if (error) {
        console.error('[CV-DIAGNOSE] Execution error:', stderr || error.message);
        return res.status(500).json({ error: 'CV Inference failed', details: stderr || error.message });
      }

      try {
        const jsonStart = stdout.indexOf('{');
        const jsonStr = jsonStart !== -1 ? stdout.slice(jsonStart) : stdout;
        const result = JSON.parse(jsonStr);
        result.diagnosed_camera = camera_id;
        result.camera_name = camera_id === 'cam_L1_B'
          ? 'Camera 2: Raspberry Pi 5 Camera (Secondary Edge Node)'
          : 'Camera 1: SPARSH 5G AI Camera (Primary Testbed)';
        return res.json(result);
      } catch (parseErr) {
        return res.status(500).json({ error: 'Failed to parse CV output', raw: stdout });
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Inference request error: ' + err.message });
  }
});

// GET /api/hydro/cameras/:camId/snapshot - Returns current frame image
router.get('/cameras/:camId/snapshot', async (req: Request, res: Response): Promise<any> => {
  const camId = String(req.params.camId);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  try {
    // Camera 1: SPARSH 5G AI Camera
    if (camId === 'cam_L1_A') {
      const sparshReq = http.get('http://192.168.0.21:8088/frame', { timeout: 2500 }, (sRes) => {
        if (res.headersSent || res.writableEnded) return;
        if (sRes.statusCode === 200) {
          res.setHeader('Content-Type', 'image/jpeg');
          res.setHeader('Cache-Control', 'no-cache, no-store');
          sRes.pipe(res);
        } else {
          const frame = hydroCameraCvService.generateSyntheticCVFrame(camId);
          res.setHeader('Content-Type', 'image/svg+xml');
          res.send(frame);
        }
      });
      sparshReq.on('timeout', () => sparshReq.destroy());
      sparshReq.on('error', () => {
        if (res.headersSent || res.writableEnded) return;
        const frame = hydroCameraCvService.generateSyntheticCVFrame(camId);
        res.setHeader('Content-Type', 'image/svg+xml');
        res.send(frame);
      });
      req.on('close', () => sparshReq.destroy());
      return;
    }

    // Camera 2: Raspberry Pi 5 Edge Camera — Annotated with Red Bounding Boxes on Calibrated Slots
    if (camId === 'cam_L1_B') {
      const rpiReq = http.get('http://192.168.0.44:8085/frame/cam_L1_A', { timeout: 2500 }, (rpiRes) => {
        if (res.headersSent || res.writableEnded) return;
        if (rpiRes.statusCode === 200) {
          const chunks: Buffer[] = [];
          rpiRes.on('data', (d) => chunks.push(d));
          rpiRes.on('end', () => {
            const raw = Buffer.concat(chunks);
            const annotated = hydroCameraCvService.getLastRpiAnnotatedFrame() || raw;
            res.setHeader('Content-Type', 'image/jpeg');
            res.setHeader('Cache-Control', 'no-cache, no-store');
            res.send(annotated);
          });
        } else {
          const annotatedFrame = hydroCameraCvService.getLastRpiAnnotatedFrame() || hydroCameraCvService.getLastRpiFrame();
          if (annotatedFrame) {
            res.setHeader('Content-Type', 'image/jpeg');
            res.setHeader('Cache-Control', 'no-cache, no-store');
            return res.send(annotatedFrame);
          }
          const frame = hydroCameraCvService.generateSyntheticCVFrame(camId);
          res.setHeader('Content-Type', 'image/svg+xml');
          res.send(frame);
        }
      });
      rpiReq.on('timeout', () => {
        rpiReq.destroy();
        if (!res.headersSent) {
          const annotatedFrame = hydroCameraCvService.getLastRpiAnnotatedFrame() || hydroCameraCvService.getLastRpiFrame();
          if (annotatedFrame) {
            res.setHeader('Content-Type', 'image/jpeg');
            res.setHeader('Cache-Control', 'no-cache, no-store');
            return res.send(annotatedFrame);
          }
        }
      });
      rpiReq.on('error', () => {
        if (res.headersSent || res.writableEnded) return;
        const annotatedFrame = hydroCameraCvService.getLastRpiAnnotatedFrame() || hydroCameraCvService.getLastRpiFrame();
        if (annotatedFrame) {
          res.setHeader('Content-Type', 'image/jpeg');
          res.setHeader('Cache-Control', 'no-cache, no-store');
          return res.send(annotatedFrame);
        }
        const frame = hydroCameraCvService.generateSyntheticCVFrame(camId);
        res.setHeader('Content-Type', 'image/svg+xml');
        res.send(frame);
      });
      req.on('close', () => rpiReq.destroy());
      return;
    }

    // Other simulated cameras
    const frame = hydroCameraCvService.generateSyntheticCVFrame(camId);
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'no-cache, no-store');
      res.send(frame);
    }
  } catch (err: any) {
    if (!res.headersSent) {
      res.status(500).send('Error generating snapshot: ' + err.message);
    }
  }
});

// GET /api/hydro/cameras/:camId/stream - Continuous MJPEG proxy
router.get('/cameras/:camId/stream', (req: Request, res: Response): any => {
  const camId = String(req.params.camId);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  // Camera 1: SPARSH 5G AI Camera
  if (camId === 'cam_L1_A') {
    const sparshStreamReq = http.get('http://192.168.0.21:8088/stream', { timeout: 4000 }, (sRes) => {
      if (res.headersSent || res.writableEnded) return;
      if (sRes.statusCode === 200) {
        try {
          res.writeHead(200, {
            'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Cross-Origin-Resource-Policy': 'cross-origin',
            'Access-Control-Allow-Origin': '*',
            Pragma: 'no-cache',
            Connection: 'close'
          });
          sRes.pipe(res);
        } catch {
          sparshStreamReq.destroy();
        }
        req.on('close', () => sparshStreamReq.destroy());
      } else {
        serveSimulatedMjpegStream(camId, req, res);
      }
    });
    sparshStreamReq.on('timeout', () => sparshStreamReq.destroy());
    sparshStreamReq.on('error', () => {
      if (!res.headersSent && !res.writableEnded) {
        serveSimulatedMjpegStream(camId, req, res);
      }
    });
    req.on('close', () => sparshStreamReq.destroy());
    return;
  }

  // Camera 2: Raspberry Pi 5 Edge Camera
  if (camId === 'cam_L1_B') {
    res.writeHead(200, {
      'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Access-Control-Allow-Origin': '*',
      Pragma: 'no-cache',
      Connection: 'close'
    });

    const interval = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        clearInterval(interval);
        return;
      }
      const frame = hydroCameraCvService.getLastRpiAnnotatedFrame() || hydroCameraCvService.getLastRpiFrame() || hydroCameraCvService.generateSyntheticCVFrame(camId);
      try {
        res.write(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`);
        res.write(frame);
        res.write('\r\n');
      } catch {
        clearInterval(interval);
      }
    }, 150);

    req.on('close', () => clearInterval(interval));
    return;
  }

  // Simulated cameras
  serveSimulatedMjpegStream(camId, req, res);
});

function serveSimulatedMjpegStream(camId: string, req: Request, res: Response) {
  if (res.headersSent || res.writableEnded) return;
  try {
    res.writeHead(200, {
      'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
      Connection: 'close'
    });
  } catch {
    return;
  }

  const interval = setInterval(() => {
    if (res.writableEnded || res.destroyed) {
      clearInterval(interval);
      return;
    }
    try {
      const frameBuffer = hydroCameraCvService.generateSyntheticCVFrame(camId);
      res.write('--frame\r\n');
      res.write('Content-Type: image/svg+xml\r\n');
      res.write(`Content-Length: ${frameBuffer.length}\r\n\r\n`);
      res.write(frameBuffer);
      res.write('\r\n');
    } catch {
      clearInterval(interval);
    }
  }, 500);

  req.on('close', () => {
    clearInterval(interval);
  });
}

export default router;

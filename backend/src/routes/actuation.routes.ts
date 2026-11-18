import { Router, Request, Response } from 'express';
import { thingsboardActuationService, ACTUATOR_MAPPINGS } from '../services/thingsboard-actuation.service';

const router = Router();

// GET /api/actuations/:topologyId/status - Get current recorded states and hardware connectivity for a topology
router.get('/:topologyId/status', async (req: Request, res: Response) => {
  try {
    const topologyId = Number(req.params.topologyId);
    if (isNaN(topologyId)) {
      return res.status(400).json({ error: 'Invalid topology ID' });
    }

    const states = thingsboardActuationService.getStates(topologyId);
    const availableActuators = ACTUATOR_MAPPINGS[topologyId] || {};
    const deviceStatus = await thingsboardActuationService.getDevicesStatus(topologyId);

    return res.json({
      success: true,
      topologyId,
      states,
      availableActuators: Object.keys(availableActuators),
      devices: deviceStatus.devices,
      allDevicesConnected: deviceStatus.allConnected
    });
  } catch (err: any) {
    console.error('Error getting actuation status:', err);
    return res.status(500).json({ error: err.message || 'Failed to get actuation status' });
  }
});

// POST /api/actuations/control - Actuate a single actuator via ThingsBoard
router.post('/control', async (req: Request, res: Response) => {
  try {
    const { topologyId, actuatorKey, state } = req.body;

    if (topologyId === undefined || !actuatorKey || state === undefined) {
      return res.status(400).json({ error: 'topologyId, actuatorKey, and state are required' });
    }

    const numTopoId = Number(topologyId);
    const boolState = Boolean(state);

    const result = await thingsboardActuationService.actuate(numTopoId, actuatorKey, boolState);
    return res.json(result);
  } catch (err: any) {
    console.error('Error executing actuation:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to execute actuation command'
    });
  }
});

// POST /api/actuations/batch - Actuate multiple actuators (e.g., "Start All Inlets")
router.post('/batch', async (req: Request, res: Response) => {
  try {
    const { topologyId, actuatorKeys, state } = req.body;

    if (topologyId === undefined || !Array.isArray(actuatorKeys) || state === undefined) {
      return res.status(400).json({ error: 'topologyId, actuatorKeys (array), and state are required' });
    }

    const numTopoId = Number(topologyId);
    const boolState = Boolean(state);

    const results = await thingsboardActuationService.actuateBatch(numTopoId, actuatorKeys, boolState);
    return res.json({
      success: true,
      topologyId: numTopoId,
      state: boolState,
      results
    });
  } catch (err: any) {
    console.error('Error executing batch actuation:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to execute batch actuation'
    });
  }
});

// POST /api/actuations/emergency-stop - Stop all actuators immediately
router.post('/emergency-stop', async (req: Request, res: Response) => {
  try {
    const { topologyId } = req.body;
    const numTopoId = topologyId !== undefined ? Number(topologyId) : undefined;

    await thingsboardActuationService.emergencyStop(numTopoId);

    return res.json({
      success: true,
      message: numTopoId
        ? `Emergency stop executed for topology ${numTopoId}. All actuators halted.`
        : 'Emergency stop executed for all testbeds. All actuators halted.'
    });
  } catch (err: any) {
    console.error('Error executing emergency stop:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to execute emergency stop'
    });
  }
});

export default router;

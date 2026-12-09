import { Router, Request, Response } from 'express';
import { biocircaOrchestrator } from '../services/hydro-agents/biocirca-orchestrator.service';

const router = Router();

// GET /api/hydro/biocirca/state
router.get('/state', (_req: Request, res: Response) => {
  try {
    const frame = biocircaOrchestrator.getLatestFrame();
    return res.json(frame);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to read BioCirca state' });
  }
});

// GET /api/hydro/biocirca/traces
router.get('/traces', (_req: Request, res: Response) => {
  try {
    return res.json({ traces: biocircaOrchestrator.getTraceHistory() });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to read BioCirca thought traces' });
  }
});

// POST /api/hydro/biocirca/evaluate
router.post('/evaluate', (_req: Request, res: Response) => {
  try {
    const frame = biocircaOrchestrator.evaluateNow();
    return res.json(frame);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'BioCirca evaluation failed' });
  }
});

export default router;

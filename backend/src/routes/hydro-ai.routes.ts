import { Router, Request, Response } from 'express';
import { HydroAiCoordinator } from '../services/hydro-ai/hydro-coordinator';
import { Mas1ScenarioService } from '../services/hydro-ai/mas1/mas1-orchestrator.service';
import { HypothesisAgent } from '../services/hydro-ai/mas1/hypothesis.agent';

const router = Router();

// GET /api/hydro/ai/live-status
router.get('/live-status', async (req: Request, res: Response): Promise<any> => {
  try {
    const summary = await HydroAiCoordinator.getLiveStatus();
    return res.json({ summary });
  } catch (error) {
    console.error('Error in /live-status route:', error);
    return res.status(500).json({ error: 'Failed to retrieve AI live status' });
  }
});

// POST /api/hydro/ai/diagnose-node
router.post('/diagnose-node', async (req: Request, res: Response): Promise<any> => {
  try {
    const { nodeSlug } = req.body;
    if (!nodeSlug) {
      return res.status(400).json({ error: 'nodeSlug is required' });
    }
    const diagnosis = await HydroAiCoordinator.checkNode(nodeSlug);
    return res.json({ diagnosis });
  } catch (error) {
    console.error('Error in /diagnose-node route:', error);
    return res.status(500).json({ error: 'Failed to diagnose node' });
  }
});

// POST /api/hydro/ai/grafana-query (Historical SQL agent)
router.post('/grafana-query', async (req: Request, res: Response): Promise<any> => {
  try {
    const { question } = req.body;
    if (!question) {
      return res.status(400).json({ error: 'question is required' });
    }
    const result = await HydroAiCoordinator.queryHistory(question);
    return res.json(result);
  } catch (error) {
    console.error('Error in /grafana-query route:', error);
    return res.status(500).json({ error: 'Failed to analyze database history' });
  }
});

// POST /api/hydro/ai/analyze-logs (Troubleshooting log agent)
router.post('/analyze-logs', async (req: Request, res: Response): Promise<any> => {
  try {
    const { logs } = req.body;
    if (!logs) {
      return res.status(400).json({ error: 'logs is required' });
    }
    const diagnosis = await HydroAiCoordinator.analyzeHistoryLogs(logs);
    return res.json({ diagnosis });
  } catch (error) {
    console.error('Error in /analyze-logs route:', error);
    return res.status(500).json({ error: 'Failed to analyze logs' });
  }
});

// POST /api/hydro/ai/simulation-forecast (Physics & Dosing agent)
router.post('/simulation-forecast', async (req: Request, res: Response): Promise<any> => {
  try {
    const { scenario } = req.body;
    if (!scenario) {
      return res.status(400).json({ error: 'scenario is required' });
    }
    const result = await HydroAiCoordinator.runSimulation(scenario);
    return res.json(result);
  } catch (error) {
    console.error('Error in /simulation-forecast route:', error);
    return res.status(500).json({ error: 'Failed to execute simulation forecast' });
  }
});

// GET /api/hydro/ai/registry (State payload for Tier 1 Global Coordinator)
router.get('/registry', (req: Request, res: Response): any => {
  try {
    const registryData = HydroAiCoordinator.getRegistry();
    return res.json(registryData);
  } catch (error) {
    console.error('Error fetching AI state registry:', error);
    return res.status(500).json({ error: 'Failed to retrieve AI state registry' });
  }
});

// POST /api/hydro/ai/coordinator (Unified dispatch endpoint for Tier 1 Global Agent)
router.post('/coordinator', async (req: Request, res: Response): Promise<any> => {
  try {
    const { query } = req.body;
    if (!query) {
      return res.status(400).json({ error: 'query is required' });
    }
    const response = await HydroAiCoordinator.handleCoordinatorRequest(query);
    return res.json({ response });
  } catch (error) {
    console.error('Error in /coordinator dispatch endpoint:', error);
    return res.status(500).json({ error: 'Failed inside Hydroponics Coordinator' });
  }
});

// =========================================================================
// MAS-1: Autonomous Scenario Creation & Research Endpoints
// =========================================================================

// GET /api/hydro/ai/mas1/scenarios
router.get('/mas1/scenarios', async (req: Request, res: Response): Promise<any> => {
  try {
    const includeRetired = req.query.includeRetired === 'true';
    await Mas1ScenarioService.ensureSeededFromLive();
    const scenarios = await Mas1ScenarioService.listScenarios(includeRetired);
    return res.json({ scenarios });
  } catch (error: any) {
    console.error('Error in GET /mas1/scenarios:', error);
    return res.status(500).json({ error: error.message || 'Failed to list MAS-1 scenarios' });
  }
});

// GET /api/hydro/ai/mas1/scenarios/:id
router.get('/mas1/scenarios/:id', async (req: Request, res: Response): Promise<any> => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid scenario id' });
    const scenario = await Mas1ScenarioService.getScenarioDetail(id);
    if (!scenario) return res.status(404).json({ error: 'Scenario not found' });
    return res.json({ scenario });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to get scenario' });
  }
});

// GET /api/hydro/ai/mas1/live-snapshot
router.get('/mas1/live-snapshot', async (_req: Request, res: Response): Promise<any> => {
  try {
    const snapshots = await Mas1ScenarioService.getLiveTelemetryOverview();
    return res.json({ snapshots });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to read live snapshots' });
  }
});

// POST /api/hydro/ai/mas1/propose (Hypothesis Agent)
router.post('/mas1/propose', async (req: Request, res: Response): Promise<any> => {
  try {
    const { cropType, userGoal, count } = req.body || {};
    const proposals = await HypothesisAgent.proposeScenarios({ cropType, userGoal, count });
    return res.json({ proposals });
  } catch (error: any) {
    console.error('Error in POST /mas1/propose:', error);
    return res.status(500).json({ error: error.message || 'HypothesisAgent failed' });
  }
});

// POST /api/hydro/ai/mas1/research-cycle (Full 5-Agent MAS-1 Pipeline)
router.post('/mas1/research-cycle', async (req: Request, res: Response): Promise<any> => {
  try {
    const { cropType, userGoal, autoStartExperiment, runInitialAnalysis } = req.body || {};
    const result = await Mas1ScenarioService.runResearchCycle({
      cropType,
      userGoal,
      autoStartExperiment: autoStartExperiment ?? true,
      runInitialAnalysis: runInitialAnalysis ?? false
    });
    return res.json(result);
  } catch (error: any) {
    console.error('Error in POST /mas1/research-cycle:', error);
    return res.status(500).json({ error: error.message || 'MAS-1 research cycle failed' });
  }
});

// POST /api/hydro/ai/mas1/scenarios/:id/simulate (Simulation Agent)
router.post('/mas1/scenarios/:id/simulate', async (req: Request, res: Response): Promise<any> => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid scenario id' });
    const result = await Mas1ScenarioService.simulateExisting(id);
    return res.json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'SimulationAgent failed' });
  }
});

// POST /api/hydro/ai/mas1/scenarios/:id/plan (Experiment Planner Agent)
router.post('/mas1/scenarios/:id/plan', async (req: Request, res: Response): Promise<any> => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid scenario id' });
    const { preferredTestLayer, preferredControlLayer, autoStart } = req.body || {};
    const experiment = await Mas1ScenarioService.planExisting(id, {
      preferredTestLayer,
      preferredControlLayer,
      autoStart
    });
    return res.json({ experiment });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'ExperimentPlannerAgent failed' });
  }
});

// POST /api/hydro/ai/mas1/experiments/:experimentId/analyze (Analyst Agent)
router.post('/mas1/experiments/:experimentId/analyze', async (req: Request, res: Response): Promise<any> => {
  try {
    const experimentId = Number(req.params.experimentId);
    if (!Number.isFinite(experimentId)) return res.status(400).json({ error: 'Invalid experiment id' });
    const finding = await Mas1ScenarioService.analyzeExperiment(experimentId);
    return res.json({ finding });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'AnalystAgent failed' });
  }
});

// POST /api/hydro/ai/mas1/scenarios/:id/version (Scenario Builder Versioning)
router.post('/mas1/scenarios/:id/version', async (req: Request, res: Response): Promise<any> => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid scenario id' });
    const scenario = await Mas1ScenarioService.versionScenario(id, req.body || {});
    return res.json({ scenario });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to version scenario' });
  }
});

// POST /api/hydro/ai/mas1/scenarios/:id/retire (Retire Scenario)
router.post('/mas1/scenarios/:id/retire', async (req: Request, res: Response): Promise<any> => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid scenario id' });
    const scenario = await Mas1ScenarioService.retireScenario(id);
    return res.json({ scenario });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to retire scenario' });
  }
});

export default router;

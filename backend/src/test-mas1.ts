import { Mas1ScenarioService } from './services/hydro-ai/mas1/mas1-orchestrator.service';
import { prisma } from './lib/prisma';

async function main() {
  console.log('--- Running MAS-1 5-Agent Research Cycle ---');
  const cycle = await Mas1ScenarioService.runResearchCycle({
    cropType: 'Lettuce',
    userGoal: 'raise TDS 10% at night on layer 2',
    autoStartExperiment: true,
    runInitialAnalysis: true
  });
  console.log('Scenario:', cycle.scenario.id, cycle.scenario.title, 'v' + cycle.scenario.version, cycle.scenario.status);
  console.log('Simulation Risk:', cycle.simulationResult.riskLevel, cycle.simulationResult.riskScore);
  console.log('Predicted Outcome:', JSON.stringify(cycle.simulationResult.predictedOutcome));
  console.log('Experiment Plan:', cycle.experiment.testLayer, 'vs', cycle.experiment.controlLayer);
  console.log('Analyst Finding:', cycle.finding?.verdict, 'conf=' + cycle.finding?.confidence, 'err=' + cycle.finding?.predictionErrorPct + '%');

  const v2 = await Mas1ScenarioService.versionScenario(cycle.scenario.id, { parameters: { tdsDeltaPct: 15 } });
  console.log('Versioned v2:', v2.id, v2.slug, 'v' + v2.version);
  const retired = await Mas1ScenarioService.retireScenario(v2.id);
  console.log('Retired v2:', retired.id, retired.status);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

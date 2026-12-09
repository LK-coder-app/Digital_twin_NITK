import { AgentProposal, ArbitratorDecision } from './biocirca.types';

/**
 * Agent 6: Cognitive Multi-Objective Arbitrator (Master Coordinator)
 * Strict Priority Hierarchy:
 *   Safety / Hardware Interlock (Agent 5)
 *   >> Hypoxia Prevention (Agent 2)
 *   >> Turgor Stress (Agent 4)
 *   >> Chemical Aging (Agent 3)
 *   >> DLI (Agent 1)
 */
export class CognitiveArbitratorAgent {
  private static readonly PRIORITY_ORDER: Array<AgentProposal['agentId']> = [
    'agent5',
    'agent2',
    'agent4',
    'agent3',
    'agent1'
  ];

  private static readonly PRIORITY_MULTIPLIER: Record<AgentProposal['agentId'], number> = {
    agent5: 1.5,
    agent2: 1.3,
    agent4: 1.15,
    agent3: 1.0,
    agent1: 0.9
  };

  public static arbitrate(proposals: AgentProposal[]): ArbitratorDecision {
    const byId = new Map(proposals.map((p) => [p.agentId, p]));

    // Weighted vote distribution
    const weightedScores = proposals.map((p) => ({
      proposal: p,
      weighted: Math.max(1, p.urgencyScore) * this.PRIORITY_MULTIPLIER[p.agentId]
    }));
    const totalWeight = weightedScores.reduce((acc, x) => acc + x.weighted, 0) || 1;

    const voteDistribution = weightedScores.map(({ proposal, weighted }) => {
      const weight = Number((weighted / totalWeight).toFixed(3));
      proposal.voteWeight = weight;
      return {
        agentId: proposal.agentId,
        label: proposal.agentName,
        weightPct: Number((weight * 100).toFixed(1)),
        urgencyScore: proposal.urgencyScore,
        severity: proposal.severity
      };
    });

    // Strict hierarchy resolution: pick highest-priority agent with WARNING/CRITICAL,
    // otherwise highest-urgency agent overall.
    let dominant: AgentProposal | undefined;
    for (const id of this.PRIORITY_ORDER) {
      const p = byId.get(id);
      if (p && (p.severity === 'CRITICAL' || p.severity === 'WARNING')) {
        dominant = p;
        break;
      }
    }
    if (!dominant) {
      dominant = [...proposals].sort((a, b) => b.urgencyScore - a.urgencyScore)[0];
    }

    const a5 = byId.get('agent5');
    const a2 = byId.get('agent2');
    const a4 = byId.get('agent4');
    const a1 = byId.get('agent1');

    const hardwareInterlockActive = Boolean(a5?.metrics?.interlockTriggered);
    let conflictMediation = 'All 5 cognitive agents aligned in eustress equilibrium; no competing actuator commands.';

    if (hardwareInterlockActive && a2 && a2.urgencyScore >= 60) {
      conflictMediation =
        'Conflict resolved: Agent 2 requested oxygenation pump burst, but Agent 5 detected dry-run/no-rotation fault. Hardware Interlock overrides aeration until pump state is restored.';
    } else if (a5?.severity === 'WARNING' && a2 && a2.urgencyScore >= 60) {
      conflictMediation =
        'Conflict resolved: Purging pipe airlock (Agent 5) for 15s before resuming full aeration duty cycle (Agent 2).';
    } else if (a1 && a1.severity === 'WARNING' && a4 && a4.urgencyScore >= 45) {
      conflictMediation =
        'Conflict resolved: Dimming Layer 1 LEDs (Agent 1) simultaneously relieves VPD/turgor stress detected by Agent 4.';
    }

    const thoughtTrace: string[] = [
      `[Hierarchy] Agent 5 (Safety) >> Agent 2 (Hypoxia) >> Agent 4 (Turgor) >> Agent 3 (Chem Aging) >> Agent 1 (DLI)`,
      `[Dominant] ${dominant.agentName} (${dominant.severity}, urgency=${dominant.urgencyScore}/100)`,
      `[Mediation] ${conflictMediation}`,
      `[Decision] ${dominant.recommendedAction}`
    ];

    return {
      dominantAgentId: dominant.agentId,
      dominantAgentName: dominant.agentName,
      hierarchyRuleApplied: 'Agent 5 >> Agent 2 >> Agent 4 >> Agent 3 >> Agent 1',
      paretoAction: dominant.recommendedAction,
      conflictMediation,
      hardwareInterlockActive,
      voteDistribution,
      thoughtTrace
    };
  }
}

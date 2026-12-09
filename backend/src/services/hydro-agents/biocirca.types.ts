export type AgentSeverity = 'NORMAL' | 'ADVISORY' | 'WARNING' | 'CRITICAL';

export interface AgentProposal {
  agentId: 'agent1' | 'agent2' | 'agent3' | 'agent4' | 'agent5';
  agentName: string;
  domain: string;
  severity: AgentSeverity;
  urgencyScore: number; // 0..100
  voteWeight: number;   // 0..1 normalized by Arbitrator
  headline: string;
  recommendedAction: string;
  metrics: Record<string, number | string | boolean>;
  timestamp: string;
}

export interface ArbitratorDecision {
  dominantAgentId: string;
  dominantAgentName: string;
  hierarchyRuleApplied: string;
  paretoAction: string;
  conflictMediation: string;
  hardwareInterlockActive: boolean;
  voteDistribution: Array<{
    agentId: string;
    label: string;
    weightPct: number;
    urgencyScore: number;
    severity: AgentSeverity;
  }>;
  thoughtTrace: string[];
}

export interface BioCircaMultiAgentFrame {
  timestamp: string;
  telemetrySnapshot: {
    light_layer_1: number;
    light_layer_2: number;
    light_layer_3: number;
    water_temperature: number;
    air_temperature: number;
    humidity: number;
    ph: number;
    tds: number;
    turbidity: number;
    pumpSwitchOn: boolean;
    vibrationMmS: number;
  };
  agents: {
    agent1_dli: AgentProposal;
    agent2_hypoxia: AgentProposal;
    agent3_chemistry: AgentProposal;
    agent4_chronobiology: AgentProposal;
    agent5_cavitation: AgentProposal;
  };
  arbitrator: ArbitratorDecision;
}

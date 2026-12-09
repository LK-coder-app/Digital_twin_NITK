import React, { useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import {
  Brain,
  Sun,
  Droplets,
  FlaskConical,
  Eye,
  Activity,
  ShieldAlert,
  RefreshCw,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { BACKEND_URL } from '@/utils/apiUrl';

interface AgentProposal {
  agentId: string;
  agentName: string;
  domain: string;
  severity: 'NORMAL' | 'ADVISORY' | 'WARNING' | 'CRITICAL';
  urgencyScore: number;
  voteWeight: number;
  headline: string;
  recommendedAction: string;
  metrics: Record<string, number | string | boolean>;
  timestamp: string;
}

interface BioCircaFrame {
  timestamp: string;
  agents: {
    agent1_dli: AgentProposal;
    agent2_hypoxia: AgentProposal;
    agent3_chemistry: AgentProposal;
    agent4_chronobiology: AgentProposal;
    agent5_cavitation: AgentProposal;
  };
  arbitrator: {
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
      severity: string;
    }>;
    thoughtTrace: string[];
  };
}

const SEVERITY_COLORS: Record<string, string> = {
  NORMAL: '#10b981',
  ADVISORY: '#38bdf8',
  WARNING: '#f59e0b',
  CRITICAL: '#ef4444'
};

const AGENT_ICONS: Record<string, React.ReactNode> = {
  agent1: <Sun size={15} color="#eab308" />,
  agent2: <Droplets size={15} color="#38bdf8" />,
  agent3: <FlaskConical size={15} color="#a855f7" />,
  agent4: <Eye size={15} color="#10b981" />,
  agent5: <Activity size={15} color="#f97316" />
};

export const BioCircaCockpit: React.FC<{ dark?: boolean }> = ({ dark = true }) => {
  const [frame, setFrame] = useState<BioCircaFrame | null>(null);
  const [traceOpen, setTraceOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/hydro/biocirca/state`);
      if (res.ok) {
        setFrame(await res.json());
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  const handleEvaluateNow = async () => {
    setRefreshing(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/hydro/biocirca/evaluate`, { method: 'POST' });
      if (res.ok) setFrame(await res.json());
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLatest();
    const socket = io(BACKEND_URL, { transports: ['websocket', 'polling'] });
    socket.on('hydro:multiagent', (incoming: BioCircaFrame) => {
      setFrame(incoming);
    });
    return () => {
      socket.disconnect();
    };
  }, [fetchLatest]);

  if (!frame) return null;

  const agentList: AgentProposal[] = [
    frame.agents.agent1_dli,
    frame.agents.agent2_hypoxia,
    frame.agents.agent3_chemistry,
    frame.agents.agent4_chronobiology,
    frame.agents.agent5_cavitation
  ];

  const cardBg = dark ? 'rgba(15, 23, 42, 0.85)' : '#ffffff';
  const borderCol = dark ? 'rgba(51, 65, 85, 0.8)' : '#cbd5e1';
  const subText = dark ? '#94a3b8' : '#475569';
  const titleText = dark ? '#f8fafc' : '#0f172a';

  return (
    <div
      style={{
        marginTop: 18,
        padding: 16,
        borderRadius: 14,
        border: `1px solid ${frame.arbitrator.hardwareInterlockActive ? '#ef4444' : borderCol}`,
        background: cardBg,
        boxShadow: '0 8px 24px rgba(0,0,0,0.18)'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Brain size={20} color="#06b6d4" />
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: titleText }}>
              BioCirca-Hydro: 6-Agent Cognitive Cockpit
            </div>
            <div style={{ fontSize: 11, color: subText }}>
              Live WebSocket stream (<code>hydro:multiagent</code>) • Updated {new Date(frame.timestamp).toLocaleTimeString()}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {frame.arbitrator.hardwareInterlockActive && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(239, 68, 68, 0.18)',
                border: '1px solid #ef4444',
                color: '#ef4444',
                fontSize: 11,
                fontWeight: 800
              }}
            >
              <ShieldAlert size={13} /> HARDWARE INTERLOCK ACTIVE
            </span>
          )}
          <button
            type="button"
            onClick={handleEvaluateNow}
            disabled={refreshing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: 8,
              border: `1px solid ${borderCol}`,
              background: dark ? '#1e293b' : '#f1f5f9',
              color: titleText,
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={12} /> {refreshing ? 'Evaluating...' : 'Evaluate Now'}
          </button>
        </div>
      </div>

      {/* Agents 1-5 Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
        {agentList.map((ag) => {
          const sevColor = SEVERITY_COLORS[ag.severity] || '#10b981';
          const isDominant = frame.arbitrator.dominantAgentId === ag.agentId;
          return (
            <div
              key={ag.agentId}
              style={{
                padding: 12,
                borderRadius: 10,
                border: `1px solid ${isDominant ? sevColor : borderCol}`,
                background: dark ? 'rgba(2, 6, 23, 0.55)' : '#f8fafc'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {AGENT_ICONS[ag.agentId]}
                  <span style={{ fontSize: 12, fontWeight: 800, color: titleText }}>{ag.agentName}</span>
                </div>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: `${sevColor}22`,
                    color: sevColor
                  }}
                >
                  {ag.severity}
                </span>
              </div>
              <div style={{ fontSize: 10, color: subText, marginBottom: 6 }}>
                {ag.domain} • Urgency {ag.urgencyScore}/100
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: titleText, marginBottom: 4 }}>
                {ag.headline}
              </div>
              <div style={{ fontSize: 11, color: subText, lineHeight: 1.35 }}>
                {ag.recommendedAction}
              </div>
            </div>
          );
        })}
      </div>

      {/* Agent 6: Cognitive Arbitrator + Vote Distribution + Explainable AI Drawer */}
      <div
        style={{
          marginTop: 14,
          padding: 14,
          borderRadius: 10,
          border: `1px solid ${borderCol}`,
          background: dark ? 'rgba(8, 47, 73, 0.25)' : '#f0f9ff'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: titleText }}>
            Agent 6 — Cognitive Multi-Objective Arbitrator (Dominant: {frame.arbitrator.dominantAgentName})
          </div>
          <button
            type="button"
            onClick={() => setTraceOpen(!traceOpen)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 11,
              fontWeight: 700,
              color: '#06b6d4',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            Explainable AI Thought-Trace {traceOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        <div style={{ fontSize: 12, fontWeight: 700, color: '#06b6d4', marginTop: 6 }}>
          Pareto Action: {frame.arbitrator.paretoAction}
        </div>
        <div style={{ fontSize: 11, color: subText, marginTop: 3 }}>
          {frame.arbitrator.conflictMediation}
        </div>

        {/* Real-time Vote Distribution */}
        <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
          {frame.arbitrator.voteDistribution.map((v) => (
            <div key={v.agentId} style={{ fontSize: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: titleText, fontWeight: 700 }}>
                <span>{v.agentId.toUpperCase()}</span>
                <span>{v.weightPct}%</span>
              </div>
              <div style={{ height: 5, borderRadius: 999, background: dark ? '#1e293b' : '#e2e8f0', marginTop: 3, overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${Math.min(100, v.weightPct)}%`,
                    height: '100%',
                    background: SEVERITY_COLORS[v.severity] || '#06b6d4'
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Explainable AI Thought-Trace Drawer */}
        {traceOpen && (
          <div
            style={{
              marginTop: 10,
              padding: 10,
              borderRadius: 8,
              background: dark ? '#020617' : '#ffffff',
              border: `1px solid ${borderCol}`,
              fontFamily: 'monospace',
              fontSize: 11,
              color: dark ? '#cbd5e1' : '#334155'
            }}
          >
            {frame.arbitrator.thoughtTrace.map((line, i) => (
              <div key={i} style={{ marginBottom: 4 }}>
                {line}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

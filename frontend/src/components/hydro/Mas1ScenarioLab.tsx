import React, { useEffect, useState, useCallback } from 'react';
import {
  Sparkles,
  FlaskConical,
  Play,
  Activity,
  GitBranch,
  Archive,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sliders
} from 'lucide-react';
import { BACKEND_URL } from '@/utils/apiUrl';
import type { LettuceEnvironmentalStats } from '../../types';

export interface Mas1ScenarioRecord {
  id: number;
  slug: string;
  title: string;
  version: number;
  status: string;
  sourceType: string;
  cropType: string;
  hypothesis: string;
  rationale?: string;
  parameters: {
    targetLayer: string;
    photoperiodMode: string;
    tdsDeltaPct: number;
    phDelta?: number;
    waterTempDeltaC?: number;
    airTempDeltaC?: number;
    lightIntensityDeltaPct?: number;
    pumpDutyCyclePct?: number;
  };
  durationHours: number;
  successMetric: { primaryMetric: string; targetDeltaPct: number };
  safetyBounds: { phMin: number; phMax: number; tdsMin: number; tdsMax: number; waterTempMaxC: number };
  simulationRuns?: Array<{
    id: number;
    riskScore: number;
    riskLevel: string;
    reasoning: string;
    safetyViolations: string[];
    predictedOutcome: {
      initialHealth: number;
      finalHealth: number;
      healthDeltaPct: number;
      finalPh: number;
      finalTds: number;
      finalWaterTemp: number;
      dosingActions: string[];
    };
  }>;
  experiments?: Array<{
    id: number;
    testLayer: string;
    controlLayer: string;
    selectionReason: string;
    status: string;
  }>;
  findings?: Array<{
    id: number;
    verdict: string;
    confidence: number;
    predictionErrorPct: number;
    findingSummary: string;
    nextRecommendation: string;
  }>;
}

interface Mas1ScenarioLabProps {
  isDark: boolean;
  cropType?: string;
  environmentalStats: LettuceEnvironmentalStats;
  onStatsChange: (stats: LettuceEnvironmentalStats) => void;
}

export const Mas1ScenarioLab: React.FC<Mas1ScenarioLabProps> = ({
  isDark,
  cropType = 'Lettuce',
  environmentalStats,
  onStatsChange
}) => {
  const [scenarios, setScenarios] = useState<Mas1ScenarioRecord[]>([]);
  const [userGoal, setUserGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const fetchScenarios = useCallback(async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/hydro/ai/mas1/scenarios`);
      if (!res.ok) return;
      const data = await res.json();
      setScenarios(data.scenarios || []);
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    fetchScenarios();
  }, [fetchScenarios]);

  const handleRunResearchCycle = async () => {
    if (loading) return;
    setLoading(true);
    setStatusBanner('Running 5-Agent MAS-1 pipeline (Hypothesis → Builder → Twin Sim → Exp Planner)...');
    try {
      const res = await fetch(`${BACKEND_URL}/api/hydro/ai/mas1/research-cycle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropType,
          userGoal: userGoal.trim() || undefined,
          autoStartExperiment: true,
          runInitialAnalysis: false
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Research cycle failed');
      setUserGoal('');
      setStatusBanner(
        `Created "${data.scenario.title}" (v${data.scenario.version}) • Risk: ${data.simulationResult.riskLevel} • Test=${data.experiment.testLayer} vs Control=${data.experiment.controlLayer}`
      );
      setExpandedId(data.scenario.id);
      await fetchScenarios();
    } catch (err: any) {
      setStatusBanner(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSimulate = async (id: number) => {
    setBusyId(id);
    try {
      const res = await fetch(`${BACKEND_URL}/api/hydro/ai/mas1/scenarios/${id}/simulate`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Simulation failed');
      setStatusBanner(`Simulated #${id}: Health ${data.result.predictedOutcome.initialHealth}% → ${data.result.predictedOutcome.finalHealth}% (${data.result.riskLevel})`);
      setExpandedId(id);
      await fetchScenarios();
    } catch (err: any) {
      setStatusBanner(`Sim error: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  };

  const handlePlan = async (id: number) => {
    setBusyId(id);
    try {
      const res = await fetch(`${BACKEND_URL}/api/hydro/ai/mas1/scenarios/${id}/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoStart: true })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Planning failed');
      setStatusBanner(`Planned #${id}: Test=${data.experiment.testLayer} vs Control=${data.experiment.controlLayer}`);
      setExpandedId(id);
      await fetchScenarios();
    } catch (err: any) {
      setStatusBanner(`Plan error: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleAnalyze = async (scenarioId: number, experimentId: number) => {
    setBusyId(scenarioId);
    try {
      const res = await fetch(`${BACKEND_URL}/api/hydro/ai/mas1/experiments/${experimentId}/analyze`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis failed');
      setStatusBanner(`Analyst Verdict: ${data.finding.verdict} (Confidence ${(data.finding.confidence * 100).toFixed(0)}%, Error ${data.finding.predictionErrorPct}%)`);
      setExpandedId(scenarioId);
      await fetchScenarios();
    } catch (err: any) {
      setStatusBanner(`Analyst error: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleVersion = async (sc: Mas1ScenarioRecord) => {
    setBusyId(sc.id);
    try {
      const res = await fetch(`${BACKEND_URL}/api/hydro/ai/mas1/scenarios/${sc.id}/version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parameters: {
            tdsDeltaPct: (sc.parameters?.tdsDeltaPct ?? 0) + 5
          }
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Versioning failed');
      setStatusBanner(`Created v${data.scenario.version} of "${sc.title}" (+5% TDS delta)`);
      await fetchScenarios();
    } catch (err: any) {
      setStatusBanner(`Version error: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRetire = async (id: number) => {
    setBusyId(id);
    try {
      await fetch(`${BACKEND_URL}/api/hydro/ai/mas1/scenarios/${id}/retire`, { method: 'POST' });
      setStatusBanner(`Scenario #${id} retired from active library.`);
      await fetchScenarios();
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyToTwin = (sc: Mas1ScenarioRecord) => {
    const p = sc.parameters;
    const nextEc = Number(Math.max(0.2, environmentalStats.targetEC * (1 + (p.tdsDeltaPct || 0) / 100)).toFixed(2));
    const nextPh = Number(Math.min(8.5, Math.max(4.0, environmentalStats.targetPH + (p.phDelta || 0))).toFixed(2));
    const nextWaterTemp = Number((environmentalStats.waterTemp + (p.waterTempDeltaC || 0)).toFixed(1));
    const nextAirTemp = Number((environmentalStats.airTemp + (p.airTempDeltaC || 0)).toFixed(1));
    const nextLed = Math.min(400, Math.max(0, Math.round(environmentalStats.ledIntensity * (1 + (p.lightIntensityDeltaPct || 0) / 100))));
    const nextPump = p.pumpDutyCyclePct !== undefined ? Math.min(100, Math.max(0, p.pumpDutyCyclePct)) : environmentalStats.pumpSpeed;

    onStatsChange({
      ...environmentalStats,
      targetEC: nextEc,
      targetPH: nextPh,
      waterTemp: nextWaterTemp,
      airTemp: nextAirTemp,
      ledIntensity: nextLed,
      pumpSpeed: nextPump
    });
    setStatusBanner(`Applied "${sc.title}" to Digital Twin (EC=${nextEc} mS/cm, pH=${nextPh}, Water=${nextWaterTemp}°C, LED=${nextLed}).`);
  };

  return (
    <div className={`flex flex-col space-y-3 p-3.5 rounded-xl border-2 ${isDark ? 'bg-slate-900/60 border-cyan-500/40' : 'bg-cyan-50/40 border-cyan-300 shadow-sm'}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FlaskConical className="w-4 h-4 text-cyan-400" />
          <span className={`text-xs font-black uppercase tracking-wider ${isDark ? 'text-cyan-300' : 'text-cyan-900'}`}>
            MAS-1: Autonomous Scenario Lab
          </span>
        </div>
        <button
          type="button"
          onClick={fetchScenarios}
          title="Refresh Scenario Library"
          className={`p-1 rounded hover:bg-slate-800/40 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 5-Agent Pipeline Strip */}
      <div className={`text-[10px] font-mono px-2 py-1 rounded border flex flex-wrap gap-1.5 ${isDark ? 'bg-slate-950/60 border-slate-800 text-slate-300' : 'bg-white border-cyan-200 text-slate-700'}`}>
        <span>1.Hypothesis</span> → <span>2.Builder</span> → <span>3.Twin Sim</span> → <span>4.Planner</span> → <span>5.Analyst</span>
      </div>

      {/* Prompt / Auto-Discover Input */}
      <div className="flex flex-col gap-2">
        <input
          type="text"
          value={userGoal}
          onChange={(e) => setUserGoal(e.target.value)}
          placeholder='e.g. "raise TDS 10% at night on layer 2" (or leave blank for auto)'
          className={`w-full px-2.5 py-2 rounded-lg border text-xs ${isDark ? 'bg-[#14151c] border-slate-700 text-slate-100 placeholder-slate-500' : 'bg-white border-slate-300 text-slate-900'}`}
        />
        <button
          type="button"
          onClick={handleRunResearchCycle}
          disabled={loading}
          className="w-full py-2 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {loading ? 'Running MAS-1 Agents...' : 'Generate & Run New Scenario'}
        </button>
      </div>

      {statusBanner && (
        <div className={`text-[11px] px-2.5 py-1.5 rounded-lg border leading-snug ${isDark ? 'bg-cyan-950/40 border-cyan-700/50 text-cyan-200' : 'bg-cyan-100 border-cyan-300 text-cyan-900'}`}>
          {statusBanner}
        </div>
      )}

      {/* Dynamic Scenario Library List */}
      <div className="flex flex-col gap-2 max-h-96 overflow-y-auto pr-0.5">
        {scenarios.map((sc) => {
          const latestSim = sc.simulationRuns?.[0];
          const latestExp = sc.experiments?.[0];
          const latestFinding = sc.findings?.[0];
          const isExpanded = expandedId === sc.id;
          const isBusy = busyId === sc.id;

          return (
            <div
              key={sc.id}
              className={`rounded-lg border p-2.5 text-xs ${isDark ? 'bg-[#11141d] border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-sm'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : sc.id)}
                  className="text-left flex-1"
                >
                  <div className="font-bold leading-tight flex items-center gap-1.5 flex-wrap">
                    <span>{sc.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-200 font-mono">
                      v{sc.version}
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase ${
                      sc.status === 'active'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : sc.status === 'simulated'
                          ? 'bg-cyan-500/20 text-cyan-400'
                          : 'bg-slate-600/30 text-slate-400'
                    }`}>
                      {sc.status}
                    </span>
                  </div>
                  <div className={`text-[10px] mt-1 font-mono ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Layer: {sc.parameters?.targetLayer} | Mode: {sc.parameters?.photoperiodMode} | TDS: {sc.parameters?.tdsDeltaPct >= 0 ? '+' : ''}{sc.parameters?.tdsDeltaPct}% | {sc.durationHours}h
                  </div>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-1.5 mt-2">
                <button
                  type="button"
                  onClick={() => handleApplyToTwin(sc)}
                  className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1"
                >
                  <Sliders className="w-3 h-3" /> Apply to Twin
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSimulate(sc.id)}
                  className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[10px] font-bold flex items-center gap-1"
                >
                  <Play className="w-3 h-3" /> Sim
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handlePlan(sc.id)}
                  className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-[10px] font-bold flex items-center gap-1"
                >
                  <Activity className="w-3 h-3" /> Plan A/B
                </button>
                {latestExp && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleAnalyze(sc.id, latestExp.id)}
                    className="px-2 py-1 rounded bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-[10px] font-bold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3 h-3" /> Analyze
                  </button>
                )}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleVersion(sc)}
                  title="Create next version (+5% TDS)"
                  className={`px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 ${isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-slate-200 hover:bg-slate-300 text-slate-800'}`}
                >
                  <GitBranch className="w-3 h-3" /> +v{sc.version + 1}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleRetire(sc.id)}
                  title="Retire scenario"
                  className="px-2 py-1 rounded bg-rose-900/60 hover:bg-rose-800 text-rose-200 text-[10px] font-bold flex items-center gap-1"
                >
                  <Archive className="w-3 h-3" /> Retire
                </button>
              </div>

              {/* Expanded Details: Hypothesis, Simulation Prediction, Experiment Plan, Analyst Finding */}
              {isExpanded && (
                <div className={`mt-2.5 pt-2 border-t space-y-2 text-[11px] ${isDark ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-700'}`}>
                  <div>
                    <span className="font-bold text-cyan-400">Hypothesis:</span> {sc.hypothesis}
                  </div>
                  {latestSim && (
                    <div className={`p-2 rounded border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="font-bold flex items-center justify-between">
                        <span>Twin Simulation Forecast</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                          latestSim.riskLevel === 'LOW' ? 'bg-emerald-500/20 text-emerald-400'
                          : latestSim.riskLevel === 'MEDIUM' ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-rose-500/20 text-rose-400'
                        }`}>
                          Risk: {latestSim.riskLevel} ({latestSim.riskScore}/100)
                        </span>
                      </div>
                      <div className="mt-1">{latestSim.reasoning}</div>
                      {latestSim.safetyViolations?.length > 0 && (
                        <div className="mt-1 text-amber-400 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{latestSim.safetyViolations[0]}</span>
                        </div>
                      )}
                    </div>
                  )}
                  {latestExp && (
                    <div className={`p-2 rounded border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="font-bold">Experiment Plan ({latestExp.status})</div>
                      <div>Test: <b>{latestExp.testLayer}</b> vs Control: <b>{latestExp.controlLayer}</b></div>
                      <div className="opacity-80 mt-0.5">{latestExp.selectionReason}</div>
                    </div>
                  )}
                  {latestFinding && (
                    <div className={`p-2 rounded border ${isDark ? 'bg-purple-950/30 border-purple-800/50' : 'bg-purple-50 border-purple-200'}`}>
                      <div className="font-bold">
                        Analyst Verdict: {latestFinding.verdict} (Confidence {(latestFinding.confidence * 100).toFixed(0)}%, Error {latestFinding.predictionErrorPct}%)
                      </div>
                      <div className="mt-0.5">{latestFinding.findingSummary}</div>
                      <div className="mt-1 text-cyan-400 font-semibold">Next: {latestFinding.nextRecommendation}</div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

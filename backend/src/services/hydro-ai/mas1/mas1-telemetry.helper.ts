import { prisma } from '../../../lib/prisma';
import { hydroTwinEngine } from '../../hydro-twin.service';
import { HydroLayerSlug, LayerSnapshot } from './mas1-types';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
let cachedModel: string | null = null;

/**
 * Resolves an available local Ollama model, preferring agrimind/mistral/qwen/llama.
 */
export async function resolveOllamaModel(): Promise<string | null> {
  if (cachedModel) return cachedModel;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const resp = await fetch(`${OLLAMA_URL}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = (await resp.json()) as { models?: { name: string }[] };
    const names = (data.models || []).map((m) => m.name);
    const preferred = ['agrimind:latest', 'qwen2.5:3b', 'mistral:7b', 'llama3.2:1b', 'deepseek-r1:1.5b'];
    for (const p of preferred) {
      if (names.includes(p)) {
        cachedModel = p;
        return cachedModel;
      }
    }
    cachedModel = names[0] || null;
    return cachedModel;
  } catch {
    return null;
  }
}

/**
 * Calls Ollama /api/chat and attempts to extract a JSON object from the reply.
 * Returns null if Ollama is unavailable or returns unparseable output.
 */
export async function callOllamaJson<T>(systemPrompt: string, userPrompt: string): Promise<T | null> {
  const model = await resolveOllamaModel();
  if (!model) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    const resp = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        stream: false,
        options: { temperature: 0.2 }
      })
    });
    clearTimeout(timer);
    if (!resp.ok) return null;

    const payload = (await resp.json()) as { message?: { content?: string } };
    const raw = payload.message?.content?.trim() || '';
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : raw;
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace <= firstBrace) return null;
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
  } catch {
    return null;
  }
}

function numOr(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : fallback;
}

/**
 * Reads live layer snapshots from hydroTwinEngine and falls back to PostgreSQL SensorReadings.
 */
export async function getLiveLayerSnapshots(): Promise<Record<HydroLayerSlug, LayerSnapshot>> {
  const twin = hydroTwinEngine.getTwinState();
  const layers: HydroLayerSlug[] = ['T1', 'T2', 'T3', 'T4', 'CENTRAL'];

  // Fetch latest DB readings for Hydroponic Topology as fallback/enrichment
  const dbMap: Record<string, Record<string, number>> = {};
  try {
    const topo = await prisma.topology.findFirst({
      where: { name: 'Hydroponic Topology' },
      include: { nodes: { include: { sensors: true } } }
    });
    if (topo) {
      const nodeNameToSlug: Record<string, HydroLayerSlug> = {
        'central reservoir': 'CENTRAL',
        'tier 1': 'T1',
        'tier 2': 'T2',
        'tier 3': 'T3',
        'tier 4': 'T4'
      };
      for (const node of topo.nodes) {
        const slug = nodeNameToSlug[node.nodeName.toLowerCase()];
        if (!slug) continue;
        dbMap[slug] = {};
        for (const sensor of node.sensors) {
          const latest = await prisma.sensorReading.findFirst({
            where: { sensorId: sensor.id },
            orderBy: { id: 'desc' }
          });
          if (latest) {
            dbMap[slug][sensor.sensorType.toLowerCase()] = latest.value;
          }
        }
      }
    }
  } catch (err) {
    console.warn('[MAS-1 TelemetryHelper] DB snapshot fallback notice:', (err as Error).message);
  }

  const centralTwin = twin['CENTRAL'] || {};
  const centralDb = dbMap['CENTRAL'] || {};
  const basePh = numOr(centralTwin.ph ?? centralDb.ph, 6.1);
  const baseTds = numOr(centralTwin.tds ?? centralDb.tds, 720);
  const baseTurb = numOr(centralTwin.turbidity ?? centralDb.turbidity, 2.5);
  const baseWaterTemp = numOr(centralTwin.water_temp ?? centralDb.water_temp, 22.5);
  const baseAirTemp = numOr(centralTwin.air_temp ?? centralDb.air_temp, 24.5);
  const baseLight = numOr(centralTwin.light_intensity ?? centralDb.light_intensity, 9500);

  const result = {} as Record<HydroLayerSlug, LayerSnapshot>;
  for (const layer of layers) {
    const mem = twin[layer] || {};
    const db = dbMap[layer] || {};
    const lightField =
      layer === 'T1' ? mem.light_layer_1 ?? db.light_layer_1
      : layer === 'T2' ? mem.light_layer_2 ?? db.light_layer_2
      : layer === 'T3' ? mem.light_layer_3 ?? db.light_layer_3
      : undefined;

    result[layer] = {
      layer,
      ph: numOr(mem.ph ?? db.ph, basePh),
      tds: numOr(mem.tds ?? db.tds, baseTds),
      turbidity: numOr(mem.turbidity ?? db.turbidity, baseTurb),
      waterTemp: numOr(mem.water_temp ?? db.water_temp, baseWaterTemp),
      airTemp: numOr(mem.air_temp ?? db.air_temp, baseAirTemp),
      lightLux: numOr(mem.light_intensity ?? lightField ?? db.light_intensity, baseLight),
      status: String(mem.status || 'Healthy')
    };
  }

  return result;
}

/**
 * Summarizes recent historical sensor statistics for Hydroponic Topology.
 */
export async function getRecentHistoryStats(hours: number = 24): Promise<Record<string, { avg: number; min: number; max: number; count: number }>> {
  const since = new Date(Date.now() - hours * 3600 * 1000);
  const stats: Record<string, { avg: number; min: number; max: number; count: number }> = {};

  try {
    const topo = await prisma.topology.findFirst({
      where: { name: 'Hydroponic Topology' },
      include: { nodes: { include: { sensors: true } } }
    });
    if (!topo) return stats;

    const sensorIds = topo.nodes.flatMap((n) => n.sensors.map((s) => ({ id: s.id, type: s.sensorType })));
    const grouped: Record<string, number[]> = {};

    for (const s of sensorIds) {
      const readings = await prisma.sensorReading.findMany({
        where: { sensorId: s.id, createdAt: { gte: since } },
        select: { value: true },
        take: 300,
        orderBy: { createdAt: 'desc' }
      });
      if (!readings.length) continue;
      if (!grouped[s.type]) grouped[s.type] = [];
      for (const r of readings) grouped[s.type].push(r.value);
    }

    for (const [metric, vals] of Object.entries(grouped)) {
      if (!vals.length) continue;
      const sum = vals.reduce((a, b) => a + b, 0);
      stats[metric] = {
        avg: Number((sum / vals.length).toFixed(2)),
        min: Number(Math.min(...vals).toFixed(2)),
        max: Number(Math.max(...vals).toFixed(2)),
        count: vals.length
      };
    }
  } catch (err) {
    console.warn('[MAS-1 TelemetryHelper] History stats notice:', (err as Error).message);
  }

  return stats;
}

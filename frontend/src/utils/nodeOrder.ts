/**
 * Standard Node / Device Ordering Utility across all topologies:
 * 1. Tank 1, Tank 2, Tank 3, Tank 4 (numbered sub-tanks)
 * 2. Centralized Tank (Main / Central Tank / Central Reservoir)
 * 3. Pump Status / Pumps (Pump 1, Pump 2, Centrifugal Pump, etc.)
 * 4. Rest of things (Sensors, Actuators, etc.) in clean alphabetical/numerical order
 */

export interface BaseNodeLike {
  id?: number | string;
  nodeName?: string;
  nodeType?: string;
  type?: string;
}

export function getNodeSortRank(node: BaseNodeLike): { categoryRank: number; subRank: number; name: string } {
  const name = (node.nodeName || '').toLowerCase().trim();
  const type = ((node.nodeType || node.type) || '').toLowerCase().trim();

  // Distinctly identify standalone sensors and transmitters from physical tanks/pumps
  const isSensorOrTransmitter = 
    type === 'ph' || type === 'tds' || type === 'temperature' || type === 'water_level' || 
    type === 'flow' || type === 'pressure' || type.includes('sensor') || 
    name.includes('sensor') || name.includes('ultrasonic') || name.includes('transmitter');

  const isCentral = (name.includes('central') || type.includes('central') || name.includes('main')) && !isSensorOrTransmitter;
  const isPump = (name.includes('pump') || type.includes('pump')) && !isSensorOrTransmitter;
  const isTank = (type.includes('tank') || type.includes('source') || name.includes('tank') || name.includes('tier')) && !isCentral && !isPump && !isSensorOrTransmitter;

  // 1. Tank 1, 2, 3, 4 (numbered sub-tanks / tiers)
  if (isTank) {
    const match = name.match(/(?:tank|tier)[^\d]*(\d+)/i);
    if (match) {
      return { categoryRank: 1, subRank: parseInt(match[1], 10), name };
    }
    return { categoryRank: 1, subRank: 99, name };
  }

  // 2. Centralized Tank (Main / Central Tank / Central Reservoir)
  if (isCentral) {
    return { categoryRank: 2, subRank: 0, name };
  }

  // 3. Pump Status / Pumps
  if (isPump) {
    const match = name.match(/pump[^\d]*(\d+)/i);
    const num = match ? parseInt(match[1], 10) : 1;
    return { categoryRank: 3, subRank: num, name };
  }

  // 4. Rest of the things (sensors, valves, actuators, etc.) in clean alphanumeric order
  return { categoryRank: 4, subRank: 0, name };
}

export function sortNodesInStandardOrder<T extends BaseNodeLike>(nodes: T[]): T[] {
  if (!Array.isArray(nodes)) return [];
  return [...nodes].sort((a, b) => {
    const rankA = getNodeSortRank(a);
    const rankB = getNodeSortRank(b);

    if (rankA.categoryRank !== rankB.categoryRank) {
      return rankA.categoryRank - rankB.categoryRank;
    }
    if (rankA.subRank !== rankB.subRank) {
      return rankA.subRank - rankB.subRank;
    }
    return (a.nodeName || '').localeCompare(b.nodeName || '', undefined, { numeric: true });
  });
}

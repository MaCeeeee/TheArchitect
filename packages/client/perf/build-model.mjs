// Builds the perf fixture from the tracked self-model CSV.
// Usage (from packages/client): node perf/build-model.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CSV = path.resolve(HERE, '../../../thearchitect-self-architecture.csv');
const OUT = path.resolve(HERE, '../src/perf/model.json');

const LAYER_Y = {
  motivation: 16, strategy: 12, business: 8, information: 4,
  application: 0, technology: -4, physical: -8, implementation_migration: -12,
};

/** Splits one CSV line; a field may be wrapped in double quotes and then contain commas. */
function splitLine(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

function parse(block) {
  const lines = block.split(/\r?\n/).filter((l) => l.trim() !== '');
  const header = splitLine(lines[0]);
  return lines.slice(1).map((l) => {
    const cells = splitLine(l);
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']));
  });
}

const [elementBlock, connectionBlock] = fs.readFileSync(CSV, 'utf8').split('---CONNECTIONS---');
const perLayer = {};
const elements = parse(elementBlock).map((row, i) => {
  const k = perLayer[row.layer] ?? 0;
  perLayer[row.layer] = k + 1;
  return {
    id: `e${i}`,
    type: row.type,
    name: row.name,
    description: row.description,
    layer: row.layer,
    togafDomain: row.togafDomain,
    maturityLevel: Number(row.maturityLevel || 1),
    riskLevel: row.riskLevel || 'low',
    status: row.status || 'current',
    position3D: { x: -9 + (k % 7) * 3, y: LAYER_Y[row.layer] ?? 0, z: -6 + Math.floor(k / 7) * 3 },
    metadata: {},
  };
});
const idByName = new Map(elements.map((e) => [e.name, e.id]));
const connections = [];
parse(connectionBlock).forEach((row, i) => {
  const sourceId = idByName.get(row.sourceName);
  const targetId = idByName.get(row.targetName);
  if (sourceId && targetId) connections.push({ id: `c${i}`, sourceId, targetId, type: row.type, label: row.label ?? '' });
});

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ elements, connections }, null, 2) + '\n');
console.log(`perf fixture: ${elements.length} elements, ${connections.length} connections -> ${OUT}`);

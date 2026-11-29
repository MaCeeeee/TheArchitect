#!/usr/bin/env node
/**
 * funktionspfade.mjs — Funktionsanalyse des Clients mit kürzesten Bedienpfaden.
 *
 *   node funktionspfade.mjs <repo-root> [--json out.json]
 *
 * Drei Stufen, jede mechanisch aus dem Quelltext:
 *   1. FUNKTION  = ein Server-Aufruf, den der Client absetzen kann (Methode + Pfad).
 *   2. AUSLÖSER  = die Komponente, die ihn absetzt — über Stores und Hilfsdateien zurückverfolgt.
 *   3. ORT       = der Anker, unter dem die Komponente hängt (Toolbar, Sidebar, PropertyPanel, Seite …).
 *
 * Der Weg vom Projektstart zum Ort steht in der Tabelle ANCHORS. Diese Tabelle ist von Hand
 * gepflegt (Quelle: Inventur der Oberfläche, Stand 191f074) und ist die einzige Stelle, an der
 * eine Annahme steckt. Alles, was das Skript nicht zuordnen kann, weist es als `unresolved` aus.
 *
 * Kosten je Pfad: Schritte (Klicks), Bits (Hick: Summe log2(n+1) über die Auswahl je Schritt),
 * Zeit (KLM: je Schritt M 1,35 s + P 1,1 s + K 0,2 s, dazu 0,15 s je Bit). Die Zeit ist ein Modell,
 * keine Messung.
 */
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';

const args = process.argv.slice(2);
const ROOT = resolve(args[0] || '.');
const SRC = join(ROOT, 'packages/client/src');
const ts = createRequire(join(ROOT, 'package.json'))('typescript');
const rel = (p) => relative(SRC, p);

// ─── Dateien ────────────────────────────────────────────────────────────────
function collect(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== '__tests__' && name !== 'node_modules') collect(p, out); }
    else if (/\.(tsx?|jsx?)$/.test(name) && !/\.(test|spec)\./.test(name) && !/\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}
const FILES = collect(SRC);
const INFO = new Map(); // file → { sf, text, imports:[{file,names:Set,all:boolean}], jsx:boolean }

function resolveImport(from, spec) {
  if (!spec.startsWith('.')) return null;
  const base = resolve(dirname(from), spec);
  for (const c of [base, base + '.ts', base + '.tsx', base + '.js', base + '.jsx', join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

for (const f of FILES) {
  const text = readFileSync(f, 'utf8');
  const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, /\.tsx$/.test(f) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const imports = []; let jsx = false;
  (function walk(n) {
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) jsx = true;
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const file = resolveImport(f, n.moduleSpecifier.text);
      if (file && !(n.importClause && n.importClause.isTypeOnly)) {
        const names = new Map(); let all = false; // local → imported
        const ic = n.importClause;
        if (ic) {
          if (ic.name) names.set(ic.name.text, 'default');
          if (ic.namedBindings) {
            if (ts.isNamespaceImport(ic.namedBindings)) all = true;
            else for (const e of ic.namedBindings.elements) if (!e.isTypeOnly) names.set(e.name.text, (e.propertyName || e.name).text);
          }
        }
        imports.push({ file, names, all });
      }
    }
    if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      const file = resolveImport(f, n.moduleSpecifier.text);
      if (file) imports.push({ file, names: new Map(), all: true });
    }
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      const file = resolveImport(f, n.arguments[0].text);
      if (file) imports.push({ file, names: new Map(), all: true });
    }
    ts.forEachChild(n, walk);
  })(sf);
  INFO.set(f, { sf, text, imports, jsx });
}
const IMPORTERS = new Map(); // file → [{file, names, all}]
for (const [f, i] of INFO) for (const im of i.imports) {
  if (!IMPORTERS.has(im.file)) IMPORTERS.set(im.file, []);
  IMPORTERS.get(im.file).push({ file: f, names: im.names, all: im.all });
}

// ─── Besitzer eines Knotens: innerstes benanntes Funktions-Glied + oberste Deklaration ──
const fnLike = (n) => n && (ts.isArrowFunction(n) || ts.isFunctionExpression(n));
function owner(node) {
  let member = null, top = null, prop = false;
  for (let n = node.parent; n; n = n.parent) {
    let name = null, isProp = false;
    // nur Funktions-Träger zählen: `const res = await api.get()` ist kein Besitzer, `const load = async () => …` schon
    const carries = (init) => !!init && (fnLike(init) || (ts.isCallExpression(init) && init.arguments.some(fnLike)));
    if (ts.isMethodDeclaration(n) && n.name && ts.isIdentifier(n.name)) { name = n.name.text; isProp = true; }
    else if (ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name)) && carries(n.initializer)) { name = n.name.text; isProp = true; }
    else if (ts.isFunctionDeclaration(n) && n.name) name = n.name.text;
    else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && (carries(n.initializer) || n.parent.parent.parent === n.getSourceFile())) name = n.name.text;
    if (name) { if (!member) { member = name; prop = isProp; } top = name; }
  }
  // prop = das Glied ist eine Eigenschaft eines Objekts (Aktion eines Stores): nur ihr Name zählt als Verwendung
  return { member, top, prop };
}

// ─── Stufe 1: Funktionen ────────────────────────────────────────────────────
const pathOf = (a) => {
  if (!a) return '?';
  if (ts.isStringLiteralLike(a)) return a.text;
  if (ts.isTemplateExpression(a)) return a.head.text + a.templateSpans.map((s) => ':' + (s.expression.getText().replace(/[^A-Za-z0-9]/g, '').slice(0, 14) || 'x') + s.literal.text).join('');
  return '‹' + a.getText().slice(0, 30) + '›';
};
const FUNCS = new Map(); // key → {key, obj, name, method, path, defFile, defLine, uses:[{file, member, top}]}
const addFunc = (key, o) => { if (!FUNCS.has(key)) FUNCS.set(key, { key, uses: [], ...o }); return FUNCS.get(key); };
const API_OBJS = new Map(); // file → Map(objName → Set(prop))

function netCall(n) {
  // api.get('/x') · authFetch('/x', {method}) · fetch(`${API}/x`, {method})
  if (!ts.isCallExpression(n)) return null;
  const e = n.expression;
  if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && /^(api|client|http|axios)$/i.test(e.expression.text) && /^(get|post|put|patch|delete)$/.test(e.name.text))
    return { method: e.name.text.toUpperCase(), path: pathOf(n.arguments[0]) };
  if (ts.isIdentifier(e) && /^(authFetch|fetch)$/.test(e.text) && n.arguments[0]) {
    const p = pathOf(n.arguments[0]);
    if (!/api|\/|:/.test(p)) return null;
    let method = 'GET';
    const o = n.arguments[1];
    if (o && ts.isObjectLiteralExpression(o)) for (const pr of o.properties)
      if (ts.isPropertyAssignment(pr) && pr.name.getText() === 'method' && ts.isStringLiteralLike(pr.initializer)) method = pr.initializer.text.toUpperCase();
    return { method, path: p, raw: e.text };
  }
  return null;
}

for (const [f, i] of INFO) {
  (function walk(n, apiObj, apiProp) {
    // export const fooAPI = { name: (...) => api.get(...) }
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && ts.isObjectLiteralExpression(n.initializer) && /API$|Api$/.test(n.name.text) && n.parent.parent.parent === i.sf) {
      const obj = n.name.text;
      if (!API_OBJS.has(f)) API_OBJS.set(f, new Map());
      API_OBJS.get(f).set(obj, new Set());
      for (const pr of n.initializer.properties) {
        if ((ts.isPropertyAssignment(pr) || ts.isMethodDeclaration(pr)) && pr.name && ts.isIdentifier(pr.name)) {
          API_OBJS.get(f).get(obj).add(pr.name.text);
          walk(pr, obj, pr.name.text);
        }
      }
      return;
    }
    const c = netCall(n);
    if (c) {
      const line = i.sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
      if (apiObj) {
        const fn = addFunc(`${apiObj}.${apiProp}`, { obj: apiObj, name: apiProp, method: c.method, path: c.path, defFile: f, defLine: line, wrapped: true });
        if (fn.path !== c.path) fn.extra = (fn.extra || 0) + 1;
      } else {
        const o = owner(n);
        const fn = addFunc(`${rel(f)}#${o.member || o.top || 'top'}:${c.method} ${c.path}`, { obj: rel(f), name: o.member || o.top || 'top', method: c.method, path: c.path, defFile: f, defLine: line, wrapped: false, raw: c.raw });
        fn.uses.push({ file: f, member: o.member, top: o.top, prop: o.prop });
      }
    }
    ts.forEachChild(n, (ch) => walk(ch, apiObj, apiProp));
  })(i.sf, null, null);
}
// Verwendungen der API-Objekte
for (const [f, i] of INFO) {
  const local = new Map(); // lokaler Name → objName
  for (const im of i.imports) { const objs = API_OBJS.get(im.file); if (objs) for (const [l, imp] of im.names) if (objs.has(imp)) local.set(l, imp); }
  const own = API_OBJS.get(f); if (own) for (const o of own.keys()) local.set(o, o);
  if (!local.size) continue;
  (function walk(n) {
    if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && local.has(n.expression.text)) {
      const fn = FUNCS.get(`${local.get(n.expression.text)}.${n.name.text}`);
      if (fn) { const o = owner(n); fn.uses.push({ file: f, member: o.member, top: o.top, prop: o.prop }); }
    }
    ts.forEachChild(n, walk);
  })(i.sf);
}

// ─── Stufe 2: Auslöser (über Stores/Hilfsdateien zurück bis zu einer Komponente mit JSX) ──
const identCache = new Map();
function identOwners(file, name) {
  const k = file + '\u0000' + name;
  if (identCache.has(k)) return identCache.get(k);
  const out = []; const i = INFO.get(file);
  if (new RegExp('\\b' + name.replace(/[$]/g, '\\$') + '\\b').test(i.text)) (function walk(n) {
    if (ts.isIdentifier(n) && n.text === name && !ts.isImportSpecifier(n.parent) && !ts.isImportClause(n.parent)) {
      const pa = n.parent;
      // als Eigenschaft gelesen (s.aktion, getState().aktion), destrukturiert ({ aktion }) oder direkt aufgerufen
      const used = (ts.isPropertyAccessExpression(pa) && pa.name === n) || ts.isBindingElement(pa) || (ts.isCallExpression(pa) && pa.expression === n) || ts.isJsxExpression(pa) || ts.isShorthandPropertyAssignment(pa) || (ts.isPropertyAssignment(pa) && pa.initializer === n) || ts.isCallExpression(pa);
      if (used) { const o = owner(n); out.push({ file, member: o.member, top: o.top, prop: o.prop }); }
    }
    ts.forEachChild(n, walk);
  })(i.sf);
  identCache.set(k, out); return out;
}
function triggersOf(use, depth = 0, seen = new Set()) {
  const id = use.file + '|' + use.member + '|' + use.top;
  if (seen.has(id) || depth > 5) return [];
  seen.add(id);
  const i = INFO.get(use.file);
  if (i.jsx) return [{ file: use.file, member: use.member, hops: depth }];
  const out = [];
  const names = use.prop && use.member && use.member !== use.top ? [use.member] : [use.top].filter(Boolean);
  for (const imp of IMPORTERS.get(use.file) || []) {
    for (const name of names) {
      // der Importeur muss das Glied wörtlich nennen (Aktion eines Stores) oder das Exportierte importieren
      const importsTop = imp.all || [...imp.names.values()].includes(use.top) || [...imp.names.values()].includes('default');
      if (!importsTop) continue;
      for (const o of identOwners(imp.file, name)) out.push(...triggersOf(o, depth + 1, seen));
    }
  }
  return out;
}

// ─── Stufe 3: Ort. Anker = Datei, deren Weg vom Projektstart bekannt ist. ─────
// steps: Auswahlgrößen je Klick bis der Ort sichtbar ist ('sel' = ein Element wählen).
// Quelle der Zahlen: Inventur Stand 191f074, am 29.11. im Browser nachgespielt und kalibriert:
// 6 Sidebar-Reiter (mit 'All features'), 13 Conformance-, 12 Analyze-Abschnitte, 23 Toolbar-Elemente,
// 4 Einträge im More-Menü, 4 PropertyPanel-Reiter mit im Mittel 10 sichtbaren Bedienelementen,
// und ein zusätzlicher Klick ('Full View' / 'Open …') bis zur Seite, auf der das Bedienelement liegt.
const A = (re, place, steps, o = {}) => ({ re, place, steps, ...o });
const ANCHORS = [
  A(/components\/ui\/PropertyPanel\.tsx$/, 'PropertyPanel', ['sel', 4], { n: 10 }),
  A(/components\/3d\/ContextMenu3D\.tsx$/, 'Kontextmenü am Element', ['sel'], { n: 7 }),
  A(/components\/ui\/ConnectionTypePicker\.tsx$/, 'Verbindungs-Picker', ['sel', 23, 'sel'], { n: 18 }),
  A(/components\/ui\/SelectionActionBar\.tsx$/, 'Mehrfachauswahl-Leiste', ['sel', 'sel']),
  A(/components\/groups\/GroupModeBar\.tsx$/, 'Aktionsfeld (Gruppe)', [1]),
  A(/components\/ui\/MissionControl\.tsx$/, 'Mission Control', [23]),
  A(/components\/ui\/ComplianceOverlay\.tsx$/, 'Compliance-Overlay', [6, 13, 1]),
  A(/components\/ui\/(BPMNImportDialog|N8nImportDialog|CSVImportDialog)\.tsx$|components\/import\/ImportMappingDialog\.tsx$/, 'Import-Dialog', [23, 4]),
  A(/components\/(copilot\/RedundancyPanel|patterns\/DecisionPatternLibrary|compliance\/LiveMappingModal|compliance\/RequirementsGeneratorModal|collaboration\/TeamChat|collaboration\/ProjectCollaborators|ui\/HealWorkspaceModal|ui\/Walkthrough)\.tsx$/, 'Dialog aus der Toolbar', [23]),
  A(/components\/ui\/CriticalityBreakdownPopover\.tsx$/, 'Hotspot-Popover', [6, 12, 1]),
  A(/components\/ui\/Toolbar\.tsx$/, 'Toolbar', [], { n: 23 }),
  A(/components\/envision\//, 'Sidebar › Vision', [6]),
  A(/components\/ui\/ElementPalette\.tsx$/, 'Sidebar › Explorer › Add Element', [6, 3]),
  A(/components\/ui\/ArchitectPanel\.tsx$|components\/ui\/PatternCatalog\.tsx$|components\/marketplace\/|components\/togaf\//, 'Sidebar › Architect', [6, 3]),
  A(/components\/copilot\/(RemediationPanel|ProposalCard|ProposalDiffView)\.tsx$/, 'Sidebar › Copilot › Remediate', [6, 3]),
  A(/components\/copilot\/AICopilot\.tsx$/, 'Sidebar › Copilot', [6]),
  A(/components\/(analytics|simulation|oracle)\/|components\/ui\/CriticalHotspotsWidget\.tsx$/, 'Analyze-Abschnitt', [6, 12]),
  A(/components\/ui\/Sidebar\.tsx$/, 'Sidebar (Reiter + Abschnitt)', [6, 13]),
  A(/components\/ui\/(PlateauBar|PlateauHUD)\.tsx$/, 'Plateau-Ansicht', [6, 12, 1]),
  A(/components\/ui\/ActivityHUD\.tsx$/, 'Activity-Ansicht', ['sel']),
  A(/components\/3d\/XRayHUD\.tsx$/, 'X-Ray', [23]),
  A(/components\/ui\/WorkspaceBar\.tsx$/, 'Workspace-Leiste', []),
  A(/components\/3d\/Scene\.tsx$/, 'Szene', []),
  A(/components\/ui\/ProjectView\.tsx$/, 'Projektansicht', []),
  A(/components\/compliance\/CompliancePage\.tsx$/, 'Seite Compliance', [6, 13, 1]),
  A(/components\/analyze\/AnalyzePage\.tsx$/, 'Seite Analyze', [6, 12, 1]),
  A(/components\/blueprint\/BlueprintWizard\.tsx$/, 'Seite Blueprint', [23, 8]),
  A(/components\/portfolio\/(PortfolioPage|StakeholderDashboard|AIAgentInventory)\.tsx$/, 'Seite Portfolio', [6, 12, 3]),
  A(/components\/settings\/SettingsPage\.tsx$/, 'Seite Settings', [2, 13], { scope: 'account' }),
  A(/components\/ui\/DashboardPage\.tsx$/, 'Dashboard', [23], { scope: 'account' }),
  A(/components\/journey\/JourneyShell\.tsx$/, 'v2-Shell', [23, 6], { v2: true }),
  A(/components\/ui\/MainLayout\.tsx$/, 'Rahmen (MainLayout)', []),
  A(/components\/(security|landing|healthcheck)\/|components\/portfolio\/SharedSnapshotView\.tsx$/, 'außerhalb des Projekts', null, { scope: 'outside' }),
  A(/(^|\/)App\.tsx$|(^|\/)main\.tsx$/, 'App-Wurzel', null, { scope: 'root' }),
];
const anchorOf = (file) => ANCHORS.find((a) => a.re.test(file.replace(/\\/g, '/')));

function placesOf(file) {
  const out = []; const seen = new Set([file]); const q = [file];
  while (q.length) {
    const f = q.shift();
    const a = anchorOf(f);
    if (a) { out.push(a); continue; }
    for (const imp of IMPORTERS.get(f) || []) if (!seen.has(imp.file)) { seen.add(imp.file); q.push(imp.file); }
  }
  return [...new Set(out)];
}
const clickCount = (file) => (INFO.get(file).text.match(/onClick=|onSubmit=|onChange=/g) || []).length;

const M = 1.35, P = 1.1, K = 0.2, B = 0.15, SEL_BITS = 0; // Elementwahl: räumliche Suche, kein Hick
function cost(steps, n, write, extraTime = 0) {
  const all = [...steps]; if (write) all.push(n);
  let bits = 0, sel = 0;
  for (const s of all) { if (s === 'sel') { sel++; bits += SEL_BITS; } else bits += Math.log2(s + 1); }
  const last = write ? Math.log2(n + 1) : 0;
  return { steps: all.length, bits: +bits.toFixed(1), navBits: +(bits - last).toFixed(1), lastBits: +last.toFixed(1), sel, time: +(all.length * (M + P + K) + bits * B + extraTime).toFixed(1) };
}

const rows = [];
for (const fn of FUNCS.values()) {
  const write = fn.method !== 'GET';
  const trig = new Map();
  for (const u of fn.uses) for (const t of triggersOf(u)) if (!trig.has(t.file)) trig.set(t.file, t);
  const paths = [];
  for (const t of trig.values()) for (const a of placesOf(t.file)) {
    if (!a.steps) { paths.push({ place: a.place, scope: a.scope, trigger: rel(t.file) }); continue; }
    const n = a.n || Math.max(1, clickCount(t.file));
    paths.push({ place: a.place, scope: a.scope || 'project', v2: !!a.v2, trigger: rel(t.file), n, ...cost(a.steps, n, write) });
  }
  const inProject = paths.filter((p) => p.steps != null && !p.v2 && p.scope === 'project').sort((x, y) => x.steps - y.steps || x.bits - y.bits);
  const status = !fn.uses.length ? 'ungenutzt' : !trig.size ? 'kein Auslöser gefunden' : inProject.length ? 'ok'
    : paths.some((p) => p.scope === 'account') ? 'Konto' : paths.some((p) => p.v2) ? 'nur v2' : paths.some((p) => p.scope === 'outside') ? 'außerhalb' : 'kein Ort gefunden';
  rows.push({ key: fn.key, group: fn.wrapped ? fn.obj : 'direkt: ' + fn.obj, method: fn.method, path: fn.path, write, def: rel(fn.defFile) + ':' + fn.defLine,
    status, best: inProject[0] || null, places: [...new Set(inProject.map((p) => p.place))], alt: new Set(inProject.map((p) => p.place)).size, allPaths: paths });
}

// ─── Bericht ────────────────────────────────────────────────────────────────
const by = (arr, f) => arr.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {});
const ok = rows.filter((r) => r.status === 'ok');
const q = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const stat = (arr) => ({ n: arr.length, median: q(arr, 0.5), p90: q(arr, 0.9), max: arr.length ? Math.max(...arr) : null });

const report = {
  root: ROOT.split('/').pop(), files: FILES.length, // nur der Ordnername: kein lokaler Pfad im Ergebnis
  functions: rows.length, writes: rows.filter((r) => r.write).length, reads: rows.filter((r) => !r.write).length,
  status: by(rows, (r) => r.status),
  steps: stat(ok.map((r) => r.best.steps)), bits: stat(ok.map((r) => r.best.bits)), time: stat(ok.map((r) => r.best.time)),
  stepsWrite: stat(ok.filter((r) => r.write).map((r) => r.best.steps)), stepsRead: stat(ok.filter((r) => !r.write).map((r) => r.best.steps)),
  stepHistogram: by(ok, (r) => r.best.steps),
  needsSelection: ok.filter((r) => r.best.sel > 0).length,
  alternatives: by(ok, (r) => r.alt),
  byPlace: Object.entries(by(ok, (r) => r.best.place)).sort((a, b) => b[1] - a[1]),
  byGroup: Object.entries(ok.reduce((m, r) => { (m[r.group] = m[r.group] || []).push(r); return m; }, {}))
    .map(([g, rs]) => ({ group: g, n: rs.length, writes: rs.filter((r) => r.write).length, medianSteps: q(rs.map((r) => r.best.steps), 0.5), maxSteps: Math.max(...rs.map((r) => r.best.steps)), medianBits: q(rs.map((r) => r.best.bits), 0.5), places: [...new Set(rs.map((r) => r.best.place))] }))
    .sort((a, b) => b.n - a.n),
};
// ─── Derselbe Bestand im neuen Rahmen (Modell nach festen Regeln, kein Messwert) ──
// Fassung 2 (nach der ersten Rechnung): direkter Zugang statt Eingabezeile.
// R1 Verb am Objekt: Element wählen, eines von 4 Verben.     R2 Feld am Objekt: wählen, öffnen (5), Feld (≤7 je Linse).
// R3 Bühne: bleibt; Ansichtsmodi werden Linse (5).           R4 Abschnitt der Linse: Linse (5), Abschnitt (≤8), dann das
// Bedienelement im Blatt — dessen Auswahlgröße bleibt wie heute, weil die Blätter nicht neu gestaltet sind.
// "warm" = der Nutzer ist schon in der richtigen Linse (der Normalfall innerhalb einer Aufgabe).
const TYPE = 6 * 0.28;
const NEWRULE = (place, write, n) => {
  if (place === 'PropertyPanel') return write ? { rule: 'R2 Feld am Objekt', steps: ['sel', 5], warm: ['sel', 5], n: Math.min(n, 7) } : { rule: 'R1 Karte am Objekt', steps: ['sel'], warm: ['sel'], n: 0 };
  if (/Kontextmenü|Mehrfachauswahl|Aktionsfeld|Activity-Ansicht/.test(place)) return { rule: 'R1 Verb am Objekt', steps: ['sel'], warm: ['sel'], n: 4 };
  if (/Verbindungs-Picker/.test(place)) return { rule: 'R1 Verb am Objekt', steps: ['sel', 4], warm: ['sel', 4], n: 1 };
  if (/^(Szene|Projektansicht|Workspace-Leiste)$/.test(place)) return { rule: 'R3 Bühne', steps: [], warm: [], n: Math.min(n, 7) };
  if (/X-Ray|Plateau-Ansicht|Hotspot-Popover/.test(place)) return { rule: 'R3 Linse', steps: [5], warm: [], n: Math.min(n, 7) };
  return { rule: 'R4 Abschnitt der Linse', steps: [5, 8], warm: [8], n };
};
for (const r of ok) {
  const nr = NEWRULE(r.best.place, r.write, r.best.n);
  r.neu = { rule: nr.rule, ...cost(nr.steps, nr.n, r.write, nr.extra || 0) };
  r.warm = { rule: nr.rule, ...cost(nr.warm, nr.n, r.write, 0) };
}
// Wie tief darf ein Menü sein? N Ziele, Tiefe d, Breite b = N^(1/d). Je Schritt 2,65 s (KLM) plus Suchzeit:
// geübt = Hick (0,15 s je Bit), ungeübt = lineares Absuchen (0,25 s je betrachtetem Eintrag, im Mittel die Hälfte).
report.tiefe = [40, 190].map((N) => ({ ziele: N, tiefen: [1, 2, 3, 4].map((d) => { const b = Math.pow(N, 1 / d);
  return { tiefe: d, breite: +b.toFixed(1), geuebt: +(d * (2.65 + 0.15 * Math.log2(b + 1))).toFixed(1), ungeuebt: +(d * (2.65 + 0.25 * b / 2)).toFixed(1) }; }) }));
const cmp = (sel) => ({ heute: stat(ok.map((r) => r.best[sel])), neu: stat(ok.map((r) => r.neu[sel])) });
const cmpW = (sel) => stat(ok.map((r) => r.warm[sel]));
report.warm = { schritte: cmpW('steps'), bits: cmpW('bits'), zeit: cmpW('time'), schneller: ok.filter((r) => r.warm.time < r.best.time).length, langsamer: ok.filter((r) => r.warm.time > r.best.time).length };
report.vergleich = {
  schritte: cmp('steps'), bits: cmp('bits'), zeit: cmp('time'),
  navBits: cmp('navBits'), lastBits: cmp('lastBits'),
  summeBits: { heute: +ok.reduce((s, r) => s + r.best.bits, 0).toFixed(0), neu: +ok.reduce((s, r) => s + r.neu.bits, 0).toFixed(0) },
  summeNavBits: { heute: +ok.reduce((s, r) => s + r.best.navBits, 0).toFixed(0), neu: +ok.reduce((s, r) => s + r.neu.navBits, 0).toFixed(0) },
  summeLastBits: { heute: +ok.reduce((s, r) => s + r.best.lastBits, 0).toFixed(0), neu: +ok.reduce((s, r) => s + r.neu.lastBits, 0).toFixed(0) },
  ueberBudgetHeute: ok.filter((r) => r.best.steps > 3 || r.best.bits > 9).length,
  ueberBudgetNeu: ok.filter((r) => r.neu.steps > 3 || r.neu.bits > 9).length,
  nachRegel: by(ok, (r) => r.neu.rule),
  schneller: ok.filter((r) => r.neu.time < r.best.time).length, gleich: ok.filter((r) => r.neu.time === r.best.time).length, langsamer: ok.filter((r) => r.neu.time > r.best.time).length,
};
report.groessteAuswahl = [...ok].filter((r) => r.write).sort((a, b) => b.best.n - a.best.n).slice(0, 12).map((r) => ({ key: r.key, ort: r.best.place, datei: r.best.trigger, n: r.best.n }));

// ─── Zusammengesetzte Use Cases: kürzester Weg durch die Missionen (geschichteter Graph) ──
const MISSION_FILE = join(ROOT, 'docs/strategy/mission-graph.json');
const locOf = (surface) => {
  if (surface.startsWith('modal:')) return surface === 'modal:requirements-generator' ? { kind: 'modal', id: surface } : { kind: 'none', id: surface };
  if (surface.startsWith('/v2/')) return { kind: 'v2', id: surface };
  const m = surface.match(/^\/project\/:id(?:\/(compliance|analyze)(?:\/([\w-]+))?)?$/);
  if (!m) return { kind: 'other', id: surface };
  return m[1] ? { kind: m[1], id: surface } : { kind: 'project', id: surface };
};
// Übergang im heutigen Client: Auswahlgrößen der nötigen Klicks (null = kein Weg)
function hop(from, to) {
  if (to.kind === 'none' || to.kind === 'v2' || to.kind === 'other') return null;
  if (from.id === to.id) return [];
  if (to.kind === 'modal') return [27];                        // Toolbar, von jeder Fläche im Rahmen
  if (to.kind === 'project') return from.kind === 'project' || from.kind === 'modal' ? [] : [3]; // Breadcrumb zurück
  if (to.kind === 'compliance') return from.kind === 'compliance' ? [17] : [6, 13];
  if (to.kind === 'analyze') return from.kind === 'analyze' ? [13] : [6, 12];
  return null;
}
const bitsOf = (steps) => steps.reduce((s, x) => s + Math.log2(x + 1), 0);
report.missionen = [];
if (existsSync(MISSION_FILE)) {
  for (const mi of JSON.parse(readFileSync(MISSION_FILE, 'utf8')).missions) {
    // dynamische Programmierung über die Schritte: Zustand = gewählte Fläche des Schritts
    let layer = [{ loc: { kind: 'project', id: '/project/:id' }, steps: 0, bits: 0, changes: 0, ways: 1, trail: [] }];
    const gaps = []; let branch = 0;
    for (const st of mi.steps) {
      const locs = st.surfaces.map(locOf).filter((l) => l.kind !== 'v2');
      const usable = locs.filter((l) => l.kind !== 'none' && l.kind !== 'other');
      if (!usable.length) { gaps.push(st.id); continue; }
      if (usable.length > 1) branch++;
      const next = [];
      for (const to of usable) {
        let best = null;
        for (const s of layer) {
          const h = hop(s.loc.kind === 'modal' ? s.back : s.loc, to); if (!h) continue;
          const c = { loc: to, back: to.kind === 'modal' ? (s.loc.kind === 'modal' ? s.back : s.loc) : null, steps: s.steps + h.length, bits: s.bits + bitsOf(h),
            changes: s.changes + (h.length ? 1 : 0), ways: s.ways, trail: [...s.trail, `${st.id}→${to.id.replace('/project/:id', '') || '/'} [${h.join(',')}]`] };
          if (!best || c.steps < best.steps || (c.steps === best.steps && c.bits < best.bits)) best = c;
          else if (c.steps === best.steps && Math.abs(c.bits - best.bits) < 1e-9) best.ways += s.ways;
        }
        if (best) next.push(best);
      }
      if (next.length) layer = next;
    }
    const best = layer.sort((a, b) => a.steps - b.steps || a.bits - b.bits)[0];
    const done = mi.steps.length - gaps.length;
    report.missionen.push({ id: mi.id, name: mi.name, schritte: mi.steps.length, ohneOrt: gaps, abzweigungen: branch,
      heute: { klicks: best.steps, bits: +best.bits.toFixed(1), ortswechsel: best.changes, zeit: +(best.steps * (M + P + K) + best.bits * B).toFixed(1), weg: best.trail },
      // neuer Rahmen: geführt = jeder Schritt wird als "nächster Schritt" angeboten (1 Klick, 1 Bit);
      // frei = Abschnitt wählen (8), bei Wechsel der Linse vorher die Linse (5); Schritte am Objekt zählen wie heute nicht als Weg
      neuGefuehrt: { klicks: done, bits: done, ortswechsel: 0, zeit: +(done * (M + P + K) + done * B).toFixed(1) },
      neuFrei: (() => { let lens = 'plain', k = 0, b = 0, sw = 0;
        for (const t of best.trail) { const m = t.match(/→(\S+)/)[1];
          const l = /^\/compliance\/roadmap|^\/analyze\/(roadmap|scenarios|mirofish|capacity)/.test(m) ? 'change' : /^\/compliance|^modal:req/.test(m) ? 'duties'
            : /^\/analyze\/(cost|monte-carlo|portfolio)/.test(m) ? 'cost' : /^\/analyze\/dashboard/.test(m) ? 'plain' : /^\/analyze/.test(m) ? 'risk' : 'object';
          if (l === 'object') continue; // wie in der Heute-Rechnung: Arbeit am Objekt zählt nicht als Weg
          if (l !== lens) { k += 1; b += Math.log2(6); lens = l; sw++; }
          k += 1; b += Math.log2(9); }
        return { klicks: k, bits: +b.toFixed(1), linsenwechsel: sw, ortswechsel: 0, zeit: +(k * (M + P + K) + b * B).toFixed(1) }; })() });
  }
}
const ji = args.indexOf('--json');
if (ji >= 0) writeFileSync(args[ji + 1], JSON.stringify({ report, rows }, null, 1));
console.log(JSON.stringify(report, null, 1));

# Freigabe-Gate für KI-generierte Policies — Design-Spec

**Datum:** 2026-12-02 · **Status:** Entwurf v2 (nach Builder-Check), zur Abnahme durch den Product Owner · **Commit-Basis:** `3d91360`
**Herkunft:** Brainstorm-Session 2026-12-02 (Diskussion „Agents write the ontology, humans own the statement“ →
Befund „Policy-Freigabe prüft Syntax, nicht Bedeutung“)

Markierungen: **[PO]** = vom Product Owner entschieden · **[Builder-Call]** = vom Autor gesetzt, korrigierbar.

---

## 1. Intent — warum

KI-generierte Artefakte dürfen beliebig groß und unlesbar sein, **wenn** sie erst live gehen, nachdem
unabhängige Prüfer sie gegen eine kurze, von Menschen verantwortete Aussage **und gegen den echten Bestand**
gehalten haben. TheArchitect lebt das an vielen Stellen schon („Ein Mensch macht grün“, WFCOMP G7/G9;
Drei-Tore-Tripel in `requirementGates.service.ts`; Tier-A-Guards in `wfcomp/inference.ts`).

**Die Lücke:** `POST /:projectId/standards/:standardId/approve-policies` (`routes/standards.routes.ts:576`).
LLM-Entwürfe aus `generate-policies` werden nach einem Klick in `PolicyDraftReview.tsx` sofort als
`status: 'active'` (Schema-Default, `models/Policy.ts:95`), `enabled: true` gespeichert und gegen alle Elemente
ausgewertet. Geprüft wird nur Syntax (Operator bekannt, RE2-Muster gültig — `policyRuleValidation.ts`).

Formal gültig, fachlich falsch — drei konkrete Fälle (verifiziert an `compliance.service.ts:232-268`):

| Fall | Ursache | Wirkung |
|---|---|---|
| **Flut** | Feldname existiert nicht (`lifecycle_status` statt `status`) → `getFieldValue` = `undefined` → `equals`/`contains`/`gt`… = nicht konform | **jedes** Element im Scope bekommt eine Verletzung |
| **Stille Totregel** | Feld fehlt, Operator `not_equals` → `undefined !== x` = konform | Policy meldet nie etwas, sieht aber aktiv aus |
| **Leerer Scope** | `scope.domains/elementTypes/layers` trifft kein Element | Policy prüft nichts |

Wer freigibt, sieht den Entwurfstext, nicht die Folgen im Bestand.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- G1: Vor der Freigabe sieht der Mensch pro Entwurf, was er im echten Bestand bewirken würde (Probelauf).
- G2: Die drei Fälle aus §1 werden deterministisch erkannt und als Befund ausgewiesen.
- G3: Der Server prüft bei `approve-policies` selbst erneut — ein Client-Ergebnis wird nie geglaubt.
- G4: Die Freigabe ist auditierbar: Wer hat was mit welchem Prüfergebnis freigegeben.
- G5: Eine Prüfer-Schnittstelle, in die Ansatz B (Kompetenzfragen, ≥ 2 unabhängige Prüfer, weitere
  Artefaktarten) später ohne Umbau einhängt.

**Nicht-Ziele (dieses Vorhaben)**
- Keine von Menschen geschriebenen Kompetenzfragen (→ B).
- Kein LLM in irgendeinem Prüfer.
- Keine Persistenz von Entwürfen; Entwürfe bleiben wie heute im Client-State.
- **[PO]** Kein manueller Entwurfs-Editor. Reparatur eines blockierten Entwurfs läuft über „Regenerate“ (§4.7).
- Keine Änderung der Auswertungssemantik (`evaluateRuleDetailed` bleibt fail-closed wie ist).
- Kein Gate für manuell angelegte Policies (`governance` POST/PUT) — der Mechanismus ist wiederverwendbar,
  angeschlossen wird nur der KI-Pfad.
- Keine Anwendung auf Ketten-Anforderungen, Remediation-Vorschläge, wfcomp-Lift (→ B).

**Anti-Ziele** (wäre ein Fehlschlag, selbst wenn es technisch funktioniert)
- Ein Gate, das so oft blockiert, dass Architekten es umgehen oder den Probelauf ignorieren.
- Ein Gate, das Entwürfe **stumm** verwirft — jede Blockade wird mit Grund angezeigt.
- Ein Gate, das „grün“ suggeriert, wo nur Plausibilität geprüft wurde (Ansatz A ist **kein** Nachweis fachlicher
  Richtigkeit; das UI sagt das).

## 3. Ansätze

| | Ansatz | Pro | Contra |
|---|---|---|---|
| **A** | Probelauf-Gate nur bei `approve-policies` | klein, schließt die gefundene Lücke, deterministisch, nutzt `evaluateRuleDetailed`/`elementMatchesScope` | nur Plausibilität; alle Prüfer vom selben Team, also nicht „unabhängig“ im Sinne von B |
| B | Generischer Kompetenzfragen-Mechanismus für alle KI-Artefakte | volles Muster, auditierbare Kontrolle | großes Projekt; Kompetenzfragen-Pflege ist teuer |
| C | Nur offline in `src/evals/` messen | billig, passt zur Eval-Kultur | schützt kein einzelnes Artefakt |

**[PO] Gewählt: A, mit einer Prüfer-Schnittstelle, in die B später einhängt.**

## 4. Design

### 4.1 Prüfer-Schnittstelle (shared + server) — der Haken für B

Typen in `packages/shared/src/types/` (neue Datei `artifactGate.types.ts`, re-exportiert):

```ts
export type GateVerdict = 'pass' | 'warn' | 'block';

export interface GateFinding {
  code: string;            // stabil, z. B. 'FIELD_ABSENT', 'SCOPE_EMPTY', 'FLOOD'
  verdict: GateVerdict;
  message: string;         // englisch (Code-Style), UI zeigt es
  ruleId?: string;         // bei regelbezogenen Befunden
  evidence?: Record<string, number | string>; // z. B. { inScope: 42, fieldPresent: 0 }
}

export interface CheckerResult {
  checkerId: string;       // z. B. 'policy.scope-reach'
  checkerVersion: string;  // semver; Änderung = Befunde nicht vergleichbar
  kind: 'deterministic' | 'competency_question'; // B ergänzt 'competency_question'
  verdict: GateVerdict;    // schlechtester Befund dieses Prüfers, 'pass' wenn keiner
  findings: GateFinding[];
}

export interface GateReport {
  artifactKind: 'policy_draft';        // B erweitert die Union
  verdict: GateVerdict;                // schlechtestes CheckerResult
  checkers: CheckerResult[];
  basis: { elementCount: number; checkedAt: string }; // gegen welchen Bestand geprüft
}
```

Server-Seite (`packages/server/src/services/artifactGate/`):

```ts
export interface ArtifactChecker<A, C> {
  id: string;
  version: string;
  kind: CheckerResult['kind'];
  check(artifact: A, ctx: C): CheckerResult;   // REIN, kein I/O
}

export function runGate<A, C>(artifactKind, artifact: A, ctx: C, checkers: ArtifactChecker<A, C>[]): GateReport;
```

- **[Builder-Call]** Prüfer sind **rein**; I/O (Elemente laden) passiert einmal davor und landet im Kontext.
  Gleiches Muster wie `wfcomp/` und `requirementGates.service.ts` — DB-frei testbar.
- **Haken für B:** `runGate` kennt in A nur „schlechtestes Urteil gewinnt“. B ergänzt eine Freigaberegel
  („≥ 2 Prüfer verschiedener `kind` mit `pass`“) als zusätzlichen Schritt, ohne die Signatur zu ändern.

### 4.2 Die drei Prüfer in A

Kontext: `{ elements: Neo4jElement[] }` — die Elemente aus `loadProjectElements` (gleiche Ausschlüsse wie die
echte Auswertung: keine Policy-Knoten, keine Projektionen, keine Motivationsebene). **Muss** exakt dieselbe Menge
sein wie bei `evaluateAllForPolicy`, sonst lügt der Probelauf. `loadProjectElements` wird dafür exportiert.

| Prüfer | Prüft | Befund → Urteil |
|---|---|---|
| `policy.scope-reach` | Anzahl Elemente, die `elementMatchesScope` trifft | 0 Treffer → `SCOPE_EMPTY` (Urteil: siehe §4.3) |
| `policy.field-presence` | je Regel: Anteil der Scope-Elemente mit `getFieldValue(...) !== undefined` | 0 % → `FIELD_ABSENT` **block**; < 100 % → `FIELD_PARTIAL` **warn** mit Zahl |
| `policy.dry-run` | je Regel `evaluateRuleDetailed` über alle Scope-Elemente | `error` gesetzt → `RULE_UNEVALUABLE` **block**; 100 % nicht konform bei ≥ 5 Elementen → `FLOOD` **warn**; sonst `pass` mit Evidenz `{ inScope, wouldViolate }` |

- **[Builder-Call]** `FIELD_ABSENT` blockiert, weil es beide Fehlbilder (Flut **und** stille Totregel) auslöst.
  Ausnahme: Operator `exists` mit `value: false` (Regel „Feld muss leer sein“) — dort ist „fehlt überall“
  legitim → nur `warn`.
- **[Builder-Call]** `FLOOD` ist nur `warn`: 100 % Verletzung kann echt sein (neue Pflicht, Bestand noch nicht
  angepasst). Die Zahl steht im UI, der Mensch entscheidet.
- **[Builder-Call]** 0 % Verletzung ist kein Befund (Bestand kann schon konform sein).
- **[Builder-Call]** Trifft der Scope eines Entwurfs 0 Elemente, laufen `field-presence` und `dry-run` für
  diesen Entwurf **nicht** (0 von 0 ist kein Beleg). Sonst würde `FIELD_ABSENT` jeden Entwurf mit leerem Scope
  blockieren und die `warn`-Entscheidung aus §4.3 aushebeln.
- Schwellen als benannte Konstanten in einer Datei, nicht verstreut.
- `maturityLevel`→`maturity`-Alias (THE-501) gilt automatisch, weil `getFieldValue` wiederverwendet wird.

### 4.3 Leerer oder dünner Bestand

Ein frisches Projekt (Norm hochgeladen, Architektur noch nicht modelliert) hat 0 Elemente. Dann würde **jeder**
Entwurf `SCOPE_EMPTY`/`FIELD_ABSENT` melden.

**[PO]** Bei `basis.elementCount === 0` laufen `field-presence` und `dry-run`
nicht; `SCOPE_EMPTY` ist dann `warn` mit Text „No architecture elements yet — the draft cannot be checked
against the inventory“. Bei `elementCount > 0` ist `SCOPE_EMPTY` `warn` (nicht `block`), weil ein Scope auf
einen noch nicht modellierten Elementtyp legitim sein kann.

### 4.4 API

1. **Neu:** `POST /api/projects/:projectId/standards/:standardId/policy-drafts/check`
   - Body `{ drafts: PolicyDraft[] }` (max. 50 — **[Builder-Call]**, wie die bestehenden Stapelgrößen begrenzt)
   - Antwort `{ reports: GateReport[] }` in gleicher Reihenfolge.
   - Rechte wie `approve-policies` (`requireProjectAccess('editor')`, `GOVERNANCE_MANAGE_POLICIES`).
   - Lädt Elemente **einmal** pro Request.
   - Schreibt nichts.
   - **[Builder-Call]** Wendet vor dem Gate dieselbe `partitionPolicyRules`-Bereinigung an wie `approve-policies`.
     Jede verworfene Regel wird als Befund `RULE_INVALID` (**warn**, mit Grund) im Report ausgewiesen — so sehen
     Client und Server dasselbe Ergebnis, und das heutige Verhalten „kaputte Regel fällt weg, Policy bleibt“
     ändert sich nicht. `RULE_UNEVALUABLE` im `dry-run` bleibt als Verteidigungslinie, feuert praktisch nie.
2. **Geändert:** `approve-policies`
   - Führt vor `insertMany` denselben Gate-Lauf aus (G3).
   - Drafts mit Urteil `block` werden **nicht** angelegt und in der Antwort als
     `blockedDrafts: Array<{ index, name, report }>` zurückgegeben (analog zum bestehenden `rejectedRules`).
     Der Rest des Stapels läuft weiter — ein schlechter Entwurf darf nicht den Stapel kippen (bestehendes Prinzip).
   - Angelegte Policies bekommen ein kompaktes Gate-Protokoll (§4.5).
   - Pro Aufruf **ein** `createAuditEntry` mit `action: 'policy.approve_ai_drafts'`, `entityType: 'policy'`,
     `after: { drafts: Array<{ name, outcome: 'created' | 'blocked', policyId?, verdict, codes: string[],
     inScope?, wouldViolate? }> }`, IP + User-Agent. (Heute legt die Route keinen Audit-Eintrag an.)
     **[Builder-Call]** Liste je Entwurf statt Zählern: Der Audit-Eintrag ist die einzige Stelle, an der die Zahlen
     des Probelaufs nach der Freigabe erhalten bleiben. Größe ist durch die Stapelgrenze (50) beschränkt.
3. **Reihenfolge der Prüfungen** in `approve-policies`: erst `partitionPolicyRules` (Syntax, wie heute), dann das
   Gate auf die bereinigten Regeln. Ein Entwurf, dessen Regeln **alle** syntaktisch verworfen wurden, ist
   `block` mit `NO_VALID_RULES`. **[Builder-Call]** — heute würde so eine Policy mit `rules: []` angelegt.

### 4.5 Persistenz des Prüfergebnisses

Neues optionales Feld auf `Policy`:

```ts
approvalGate?: {
  verdict: 'pass' | 'warn';                  // 'block' wird nie angelegt
  findings: Array<{ checkerId: string; code: string; verdict: GateVerdict }>; // ohne message/evidence
  elementCount: number;
  checkedAt: Date;
  approvedBy: ObjectId;                      // aus der Session, nie aus dem Body
}
```

- Fehlt bei Bestands-Policies und bei manuell angelegten — Abwesenheit ist Information (Muster `gates`, THE-557).
- **[Builder-Call]** Kein ganzer `GateReport`, um das Dokument klein zu halten; die Codes reichen fürs Audit,
  die Zahlen stehen im Audit-Eintrag.

### 4.6 Client — `PolicyDraftReview.tsx`

- Nach Abschluss der Generierung (Event `done` mit `drafts`) ruft der Client automatisch `check` auf.
- **[PO]** Kein Editor (heute existiert `'editing'` nur im Typ, `Edit3` ist importiert, aber ungenutzt). Entwürfe
  mit Urteil `block` bekommen stattdessen einen Knopf **Regenerate** (§4.7). Der ungenutzte `'editing'`-Status
  und der `Edit3`-Import dürfen entfernt werden.
- **[Builder-Call]** Nach `approve-policies` bleiben vom Server blockierte Entwürfe in der Liste stehen (mit
  Report), statt wie heute bei `created > 0` die ganze Liste zu leeren — sonst würden sie stumm verschwinden
  (Anti-Ziel 2). Angelegte Entwürfe verschwinden wie bisher.
- Pro Entwurfskarte eine Zeile:

```
┌ Data Retention Owner Required ─────────────── severity: high ┐
│ Probelauf: 42 Elemente im Scope · Feld „owner“ bei 0/42      │
│ ⛔ FIELD_ABSENT — rule r-1 targets a field no element has     │
│ [Approve deaktiviert]  [Regenerate]  [Reject]                 │
└──────────────────────────────────────────────────────────────┘
┌ Encryption at Rest ─────────────────────────── severity: med ┐
│ Probelauf: 17 Elemente im Scope · würde 17 Verletzungen       │
│ ⚠ FLOOD — every element in scope would violate               │
│ [Approve]  [Reject]                                           │
└──────────────────────────────────────────────────────────────┘
```

- `block` → Approve-Knopf deaktiviert, „Approve all“ überspringt den Entwurf und sagt wie viele.
- Ein Hinweis im Kopf: „Checks test plausibility against your inventory, not legal correctness.“ (Anti-Ziel 3).
- Nach `approve-policies` zeigt der Toast `blockedDrafts` an, falls der Server anders entschied als der Client
  (Bestand zwischenzeitlich geändert).
- UI-Texte englisch (Code-Style, i18n geplant).

### 4.7 Regenerate — Reparatur durch das LLM [PO]

Ein blockierter Entwurf wird mit den Gate-Befunden an das LLM zurückgegeben. Das LLM ist hier **Generator**,
nie Prüfer: Das Ergebnis läuft wieder durch dasselbe Gate und wird nie automatisch freigegeben.

- **Neu:** `POST /api/projects/:projectId/standards/:standardId/policy-drafts/regenerate`
  - Body `{ draft: PolicyDraft }` — **kein** Report aus dem Client. Der Server führt das Gate selbst aus (G3) und
    lehnt mit 409 ab, wenn das Urteil nicht `block` ist (nur Reparatur, kein freies Neuwürfeln).
  - Rechte wie `check`. 503, wenn kein AI-Provider konfiguriert ist (wie `generate-policies`).
  - Antwort `{ draft: PolicyDraft, report: GateReport }` — der neue Entwurf ist schon geprüft.
- **Prompt-Grundlage** (damit das LLM nicht denselben Fehler wiederholt):
  1. der ursprüngliche Entwurf als JSON,
  2. die Befunde (`code`, `message`, `ruleId`, `evidence`),
  3. die **tatsächlich im Bestand vorhandenen Feldpfade** im Scope des Entwurfs (aus den geladenen Elementen
     abgeleitet, inkl. `metadata.*`, mit Anzahl), sowie die vorhandenen `type`/`layer`/`domain`-Werte,
  4. der Text des Quellabschnitts (`draft.sourceSection` → Abschnitt aus `getPipelineNorm`), gekürzt wie in
     `generatePoliciesFromStandard`.
- **[Builder-Call]** Kein Streaming (ein Entwurf, kleine Antwort); Provider-Auswahl wie `ai.service.ts`
  (`detectProvider`). Antwort mit Zod validieren; ungültige Antwort → 502 mit Grund, Entwurf bleibt unverändert.
- **[Builder-Call]** Das Ergebnis behält `name`, `sourceSection`, `sourceSectionTitle` des Originals — das LLM
  darf nur `rules`, `scope`, `description` ändern. So bleibt die Rückverfolgung zum Normabschnitt stabil.
- **[Builder-Call]** Höchstens **2** Regenerate-Versuche je Entwurf (Zähler im Client-State, Server
  zustandslos). Danach bleibt nur Reject; die Karte sagt warum.
- Der Audit-Eintrag der Freigabe (§4.4) vermerkt je Entwurf `regenerated: number`; `PolicyDraft` bekommt dazu ein
  optionales Feld `regenerations?: number`, das der Client mitsendet. **[Builder-Call]** — reine Information,
  nicht sicherheitsrelevant, daher aus dem Body akzeptabel.
- **Bekannte Schwäche** (vom PO bewusst in Kauf genommen): nicht deterministisch, kann denselben Fehler
  wiederholen, kostet einen LLM-Aufruf je Versuch. Die Versuchsgrenze und die erneute Prüfung begrenzen den
  Schaden; ein falscher Vorschlag kann nie ungeprüft live gehen.

## 5. Tests

- Reine Prüfer + `runGate`: Unit-Tests je Befund-Code, inklusive der drei Fälle aus §1, `exists:false`-Ausnahme,
  `maturityLevel`-Alias, leerer Bestand.
- Route `policy-drafts/check`: Rechte, Stapelgrenze, Reihenfolge der Reports.
- Route `approve-policies`: `block` wird nicht angelegt, Rest läuft; `approvalGate` gesetzt; Audit-Eintrag;
  `NO_VALID_RULES`.
- **Paritäts-Test:** Für einen festen Elementsatz stimmt `dry-run.wouldViolate` mit der Zahl der Verletzungen
  überein, die `evaluateAllForPolicy` danach tatsächlich anlegt. Das ist die Garantie, dass der Probelauf nicht lügt.
- Route `policy-drafts/regenerate` mit injiziertem LLM-Client: 409 bei nicht-`block`, Prompt enthält echte
  Feldpfade und Befunde, `name`/`sourceSection` bleiben erhalten, ungültige LLM-Antwort → 502, Ergebnis trägt
  einen frischen Report.
- Client: Badge-Rendering je Urteil, deaktivierter Knopf, „Approve all“ überspringt `block`, Regenerate-Knopf
  nur bei `block`, Versuchsgrenze 2, blockierte Entwürfe bleiben nach dem Speichern in der Liste.

## 6. Was dem Builder überlassen bleibt

- Exakte Dateiaufteilung unter `services/artifactGate/`.
- Ob `check` und `approve-policies` einen gemeinsamen Helper für „Elemente laden + Gate laufen lassen“ teilen
  (empfohlen).
- Client-Store: ob Gate-Reports im bestehenden Governance-Store oder lokal im Komponenten-State liegen.

## 7. Ausblick B (nicht Teil dieses Vorhabens)

- Neue `kind: 'competency_question'`: von Menschen geschriebene, eingefrorene Erwartungen
  („Element X MUSS verletzen“, „Element Y DARF NICHT verletzen“) mit Owner, je Norm/Projekt.
- Freigaberegel in `runGate`: ≥ 2 Prüfer verschiedener `kind` mit `pass`.
- Weitere `artifactKind`: Ketten-Anforderungen (`sectionDerivation`), Remediation-Vorschläge
  (`remediation-validator` wird zum Prüfer), wfcomp-Lift.

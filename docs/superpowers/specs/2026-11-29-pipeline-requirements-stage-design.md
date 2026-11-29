# Requirements-Stufe in der Conformance-Pipeline — Design-Spec

**Datum:** 2026-11-29 · **Status:** Entwurf v2 (nach Builder-Check), zur Abnahme durch den Product Owner · **Commit-Basis:** `191f074`
**Rahmen:** ADR-0007 (Anforderungskette nach ISO/IEC/IEEE 15288) · ADR-0008 (REQGEN-Strangler; dieses Vorhaben ist Phase 2 für die Pipeline)
**Herkunft:** Brainstorm-Session 2026-11-29 (Linter-/Gesetzesableitungs-Diskussion → Befund „zwei unverbundene Wege“)

Markierungen: **[PO]** = vom Product Owner entschieden · **[Builder-Call]** = vom Autor gesetzt, korrigierbar.

---

## 1. Intent — warum

Die Conformance-Pipeline (Upload → Map → Remediate → Gen. Policies → Roadmap → Track → Audit) springt heute
**direkt vom Gesetzesabschnitt auf Architektur-Elemente und Prüfregeln**. Die ISO-Kette
(Klausel → Stakeholder-Anforderung → Systemanforderung), die ADR-0007/0008 gebaut haben, hängt nur am
Toolbar-Button „Requirements“ (`RequirementsGeneratorModal`, ein Paragraph per Copy-Paste) und speist die Pipeline nicht.

ISO 15288 verlangt: Stakeholder-Bedarfe erheben/definieren → Stakeholder-Anforderungen → Systemanforderungen
(implementierungsfrei) → Architektur → Verifikation. Eine Policy-/Linter-Regel ist im ISO-Sinn ein
**Verifikationskriterium einer Systemanforderung** — sie gehört an die Systemanforderung, nicht an den Gesetzestext.

**Zielbild:**

```
Upload → Requirements (Klausel → StR → SysReq) → Map (SysReq → Element) → Remediate
       → Gen. Policies (Prüfregel je SysReq) → Roadmap → Track → Audit
```

Der Toolbar-Button „Requirements“ öffnet die Pipeline auf der Stufe Requirements.

**Entscheidungen des Product Owners (2026-11-29):**
1. **[PO] Echte Verdrahtung:** Map und Gen. Policies bauen auf Systemanforderungen auf — kein bloßes Einhängen einer Zusatzstufe.
2. **[PO] Weg 1 — Strangler je Pipeline-Stufe:** neue Stufe additiv; die Abschnitts-Sicht wird für Bestands-Konsumenten abgeleitet, nicht ersetzt.
3. **[PO] Lese-Schnittstelle (1i):** Eine gemeinsame Lese-Funktion liefert die Abschnitts-Sicht (Alt-Mappings + Ketten-Ableitung, **berechnet beim Lesen, nicht gespeichert**). Die Konsumenten ziehen **einzeln** darauf um, jeder hinter dem Flag.
4. **[PO] Zähleinheit (2i):** Die bestehenden Kacheln bleiben unverändert. Daneben kommt ein eigener Zähler **„Anforderungen: abgedeckt / durchgesetzt / offen“** (Einheit: Systemanforderung). Keine gemischten Einheiten.
5. **[PO] Policy-Wirkbereich (3i):** Eine aus einer Systemanforderung erzeugte Prüfregel wirkt **nur auf die bestätigt verlinkten Elemente** dieser Systemanforderung.
6. **[PO] Eigene, sichtbare Stufe** statt Ableitung unsichtbar im Lauf — THE-844 (entschieden 29.11., Option A; Kopplung zu THE-639 dort vermerkt).
7. **Policy-Teil (§5.5) ist blockiert** durch die Messung THE-845 (Fehlalarme SysReq-Regeln vs. Abschnitts-Regeln, Schwelle vorab ≤ 50 %). Fällt die Prämisse, schrumpft §5.5 auf ein Rückverweis-Feld.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- G1: Für jeden Pipeline-Standard (Upload **und** Korpus-Norm) lässt sich die ISO-Kette für alle Abschnitte erzeugen, ohne Text einzufügen.
- G2: Map ordnet **Systemanforderungen** Elementen zu (KI schlägt vor, Mensch bestätigt).
- G3: Gen. Policies erzeugt Prüfregeln **je Systemanforderung**; jeder Verstoß ist bis Klausel → StR → SysReq → Regel rückverfolgbar.
- G4: Alle heutigen Konsumenten der Abschnitts-Sicht laufen unverändert weiter, bis sie einzeln umziehen.
- G5: Jede Stufe einzeln abschaltbar (Feature-Flag); Flag aus = heutiges Verhalten.

**Nicht-Ziele**
- REQGEN abschalten (ADR-0008 Phase 3).
- Bestehende BSH-Demo-Mappings/-Policies migrieren oder „verbessern“.
- Ausdrucksstärkere Policy-Regeln (Bedingungen, Feldvergleiche) — eigenes Vorhaben, §9.
- Formale Widerspruchsprüfung (Z3 o. ä.) — ADR-0007 E8 hat das verworfen.

**Anti-Ziele (Fehlschlag, auch wenn es technisch läuft)**
- A1: Die KI ordnet Systemanforderungen **automatisch** Elementen zu. THE-551: Ziel-Ebene durch KI 51,2 % gegen Schwelle 70 %. Der Mensch wählt.
- A2: Zahlen der BSH-Demo ändern sich still durch das Deployment oder durch das Einschalten eines Flags.
- A3: Doppelzählung oder widersprüchliche Zahlen zwischen Ansichten (Strangler-Falle THE-390).
- A4: Eine Klausel verschwindet still, weil die Kette „keine Pflicht“ erkannt hat.

## 3. Ist-Zustand (verifiziert im Code, `191f074`, inkl. Builder-Check)

| Baustein | Ort | Relevanz |
|---|---|---|
| Pipeline-Stufen (UI) | `client/src/components/compliance/PipelineStepper.tsx` (`PIPELINE_STAGES`, `STAGE_ORDER`) | keine Requirements-Stufe |
| Stufen-Reihenfolge, weitere hart kodierte Stellen | `server/src/routes/project.routes.ts:109`, `client/src/stores/journeyStore.ts:78` (Journey-Phasen nutzen `>= 1`/`>= 2`), `client/src/components/dashboard/ComplianceOverview.tsx:52` | unbekannte Stufe → -1; alle müssen die neue Stufe kennen |
| Pipeline-Stufen (Server) | `models/CompliancePipelineState.ts` (Enum), `services/compliance-pipeline.service.ts` (`recomputeStage`, geht nie zurück) | Upload-States tragen nur `standardId`, kein `normId` |
| Map heute | Upload-Welt: `StandardMapping` (Zeile je Abschnitt × Element, `elementId` Pflicht, Status compliant/partial/gap/not_applicable). Korpus-Welt: `NormMapping`/`ComplianceMapping`. KI-Vorschlag `POST /standards/:id/ai-suggest` | |
| Kachel-Zahlen | `norm.service.ts` → `computeNormMappingStats` → `computeRemediationScope`; Sidebar summiert `mappingStats` aller Standards | **Einheit = Mapping-Zeilen** (compliant/partial/gap), aber `total`/`unmapped` = Abschnitte. Die BSH-Werte 55/449/5 sind Zeilen, obwohl die Sidebar „Sections“ titelt |
| Direkte Leser von `StandardMapping` | `roadmap.service.ts:199,565` · `remediation.service.ts:242` · `advisor.service.ts:662` · `criticalityRunner.service.ts:60` · `executiveSummary.service.ts:61-62` · `ai.service.ts:878,885` · Matrix in `standards.service.ts` (~l.745) | nur Kacheln + Remediate-Gateway laufen über `computeRemediationScope` |
| ISO-Kette | `chainGenerate.service.ts` (Preview + `persistChainItem`), `StakeholderRequirement`, `ChainSystemRequirement`; materialisiert als `ComplianceRequirement` mit `chain`-Subdoc | Preview wird **nicht** gespeichert; `ChainStats` sind Zähler je Aufruf ohne Begründung je Klausel |
| Kosten der Kette | `deriveChain`: ≥ 1 LLM-Aufruf **je Klausel** + je Split-Kandidat | `generateRateLimit` (30/min) zählt Endpoint-Aufrufe, nicht LLM-Aufrufe |
| Generator-Endpoint | `POST /:projectId/requirements/generate` — akzeptiert `normId` (`corpus:<src>` \| `upload:<standardId>`) + `sectionEId` statt `text`; der **Server-Confirm-Zweig mit `normId`** unterstützt Upload-Normen | |
| Modal | `RequirementsGeneratorModal.tsx` (geöffnet aus `Toolbar.tsx:364ff` via `MainLayout.tsx`) | verankert nur Korpus-Normen; sein Confirm legt zuerst eine `Regulation` mit Korpus-`source` an → **scheitert für Upload-Standards** |
| Confirm-Semantik | Upsert über (regulationId, title); baut je Confirm eine neue StR/SysReq-Kette; alte Ketten bleiben liegen | Re-Ableitung braucht eine Regel (§5.6) |
| Element-Zuordnung von Anforderungen | `ComplianceRequirement.linkedElementIds`; `requirementProjection.service.ts` (`projectRequirementsToModel`, `realization`-Kanten) | Ziel für G2 |
| Tore | `requirementGates.service.ts` — `covered` maschinell, `enforced`/`attested` nur Mensch | Grundlage der Status-Ableitung |
| Gen. Policies heute | `ai.service.ts` → `generatePoliciesFromStandard` (`prompts/policyExtraction.prompt.ts`), Freigabe `POST /standards/:id/approve-policies` | Input = Abschnittstext; `Policy.scope` kennt keine Element-Ids |
| Policy-Auswertung | `policy-evaluation.service.ts`, `compliance.service.ts` (`elementMatchesScope`, `checkCompliance`) | muss Element-Id-Scope lernen (§5.5) |

## 4. Approaches (in der Session abgewogen)

| Weg | Kern | Trade-off | Entscheidung |
|---|---|---|---|
| **1 Strangler je Stufe** | neue Stufe additiv; Abschnitts-Sicht aus Anforderungs-Abdeckung abgeleitet | + ADR-0008-konform, BSH unberührt, je Stufe abschaltbar · − Ableitungslogik, zeitweise doppelte Persistenz | **[PO] gewählt** |
| 2 `StandardMapping` ersetzen | alle Konsumenten lesen direkt Anforderungen | + ein Modell · − Big Bang über ≥ 8 Konsumenten = ADR-0008 Option C (verworfen) | verworfen |
| 3 Zwei Modi je Standard | Abschnitts- oder Anforderungsmodus | + neue Standards sofort sauber · − jeder Konsument kennt beide Modi | verworfen |

Innerhalb von Weg 1, zur Abschnitts-Sicht:

| Variante | Trade-off | Entscheidung |
|---|---|---|
| **(i) gemeinsame Lese-Funktion, berechnet beim Lesen** | + konsistente Zahlen, keine Synchronisation, Flag aus = identisch · − ein Ticket je Konsument | **[PO] gewählt** |
| (ii) abgeleitete Zeilen in `StandardMapping` speichern | + Konsumenten unverändert · − Sync bei jeder Link-/Tor-Änderung, `gap` ohne Element passt nicht ins Schema, Waisen-Zeilen nach Flag aus | verworfen |
| (iii) nur Kacheln + Remediate | + kleinster Aufwand · − Ansichten widersprechen sich | verworfen |

## 5. Design

### 5.1 Neue Stufe „Requirements“

- **Server-Stufe** `requirements_derived` zwischen `uploaded` und `mapped`: Enum, `STAGE_RANK`, Client-`STAGE_ORDER` **und** die drei weiteren Tabellen aus §3 (`project.routes.ts`, `journeyStore.ts`, `ComplianceOverview.tsx`). Journey-Schwellen (`>= 1`/`>= 2`) so anpassen, dass bestehende Projekte dieselbe Phase behalten.
- `recomputeStage`: Norm hat ≥ 1 aktive, bestätigte Ketten-Anforderung → mindestens `requirements_derived`. Der Abgleich Pipeline-State ↔ Anforderung **normalisiert den Schlüssel** (`standardId` ↔ `upload:<standardId>`). Die Stufe wird **nur bei aktivem Flag** gesetzt. Bestehende Zustände (BSH: `mapped` und höher) bleiben.
- **Neue Pipeline-Ansicht** `compliance/requirements` (Section im bestehenden `CompliancePage`-Muster; Einträge in `ComplianceSidebar` und `PipelineStepper`):
  - Standard wählen.
  - Abschnitte mit Zustand aus dem Ableitungslauf (§5.6): *nicht abgeleitet* · *Vorschlag offen* · *bestätigt (n StR / m SysReq)* · *keine Pflicht (bestätigt)* · *alle Kandidaten verworfen*.
  - „Ableiten“ je Abschnitt und „Alle offenen Abschnitte ableiten“ (Batch). Aufruf über den Generator-Endpoint mit `normId` + `sectionEId`; Bestätigen über den **Server-`normId`-Confirm-Zweig** (funktioniert für Upload- und Korpus-Normen).
  - Review wie im Modal heute (Kandidaten, Ketten-Provenienz, 68,8 %-Hinweis). Die Review-Liste wird als Komponente aus dem Modal herausgelöst und wiederverwendet; der Modal-eigene Confirm-Weg über `Regulation` wird für Pipeline-Standards **nicht** benutzt.
  - Bereich „Einzelparagraph einfügen“ übernimmt den heutigen Paste-Weg (Texte, die nicht als Standard in der Pipeline liegen).
- **Toolbar-Button** „Requirements“ navigiert zu `/project/:id/compliance/requirements`. Das Modal entfällt als globaler Einstieg.
- **Kosten:** Vor jedem Lauf Anzeige der Klauselzahl und einer Schätzung der LLM-Aufrufe (≥ 1 je Klausel, plus Splits). Der Batch läuft abschnittsweise sequenziell, mit Fortschritt, abbrechbar; er darf das Endpoint-Rate-Limit nicht umgehen. **[Builder-Call]** Ein harter Deckel je Batch (konfigurierbar, Default z. B. 200 Klauseln) mit Rückfrage bei Überschreitung.

### 5.2 Map auf Systemanforderungen

- **[Builder-Call] Umschaltung je Abschnitt**, nicht je Standard: Abschnitte mit aktiver, bestätigter Kette zeigen ihre Systemanforderungen; alle anderen Abschnitte zeigen die heutige Abschnitts-Map unverändert. So ändert das Ableiten einzelner Abschnitte nichts an den übrigen (A2), und ein laufender Batch ist ein normaler Zwischenzustand.
- KI liefert **Kandidaten-Elemente** je Systemanforderung (Ranking mit Begründung); der Mensch wählt. Gespeichert in `ComplianceRequirement.linkedElementIds`; danach `projectRequirementsToModel` für `realization`-Kanten. Kein Auto-Übernehmen (A1).
- Tor `covered` ergibt sich wie heute mechanisch aus `linkedElementIds`.

### 5.3 Abschnitts-Sicht als Lese-Funktion [PO 1i]

Neue reine Lese-Funktion, z. B. `getSectionView(projectId, normRef)` (Name [Builder-Call]). Sie liefert je Abschnitt:
- die **Alt-Mappings** (`StandardMapping` bzw. Korpus-Pendant) unverändert, und
- für Abschnitte mit aktiver Kette einen **abgeleiteten Abschnitts-Status**:

| Aktive Systemanforderungen des Abschnitts (ohne `waived`, ohne `superseded`) | Abgeleiteter Status |
|---|---|
| alle mit Tor `enforced` | `compliant` |
| ≥ 1 `covered`, nicht alle `enforced` | `partial` |
| keine `covered` | `gap` |
| Ableitungslauf „keine Pflicht (bestätigt)“ | `no_obligation` — eigener Wert, **nicht** `not_applicable` (A4) |
| Ableitungslauf „alle Kandidaten verworfen“ | wie nicht abgeleitet (Alt-Sicht gilt) |

- Hat ein Abschnitt sowohl Alt-Mappings als auch eine aktive Kette, hat **die Ketten-Ableitung Vorrang** in der Sicht; die Alt-Mappings bleiben gespeichert und in der Detailansicht sichtbar.
- Anforderungen mit `regulationVersionMismatch` zählen mit, werden in der Sicht aber markiert. [Builder-Call]
- Die Funktion speichert nichts. Flag `PIPELINE_MAP_ON_SYSREQ` aus → sie liefert byte-gleich die Alt-Sicht.
- **Konsumenten ziehen einzeln um** (ADR-0008 Phase 2): Matrix, Roadmap, Remediation, Advisor, Kritikalität, Executive Summary, `ai.service`, Remediate-Gateway. Je Konsument ein Ticket mit Test „Flag aus = identisch“. Bis zum Umzug liest ein Konsument weiter die Alt-Sicht — das ist bewusst so und in der UI nicht als Widerspruch sichtbar, weil die Kacheln unverändert bleiben (§5.4).
- **Remediate-Scope (`openSectionIds`):** Für Upload-Normen bleibt der heutige Scope byte-gleich (Schutzraum THE-568). Abschnitte mit aktiver Kette und Status `gap` kommen **nur bei aktivem Flag** hinzu. [Builder-Call]

### 5.4 Zähler [PO 2i]

- Die bestehenden Kacheln (`mappingStats`, Sidebar, Pipeline-Header) bleiben **unverändert** in Quelle und Einheit.
- Neuer Zähler **„Anforderungen“** je Norm und projektweit, Einheit = aktive Systemanforderung: *abgedeckt* (`covered`), *durchgesetzt* (`enforced`), *offen* (weder noch), zusätzlich *Klauseln ohne Pflicht* und *Abschnitte nicht abgeleitet*. Anzeige in der Requirements-Ansicht, im Pipeline-Header und in der Sidebar neben den bestehenden Kacheln.
- Optional mitgeliefert: Sidebar-Titel „Sections“ über den Bestandskacheln in „Mappings“ korrigieren (die Zahlen sind Zeilen). [Builder-Call — reine Beschriftung, keine Zahl ändert sich]

### 5.5 Gen. Policies je Systemanforderung [PO 3i]

- Input je Aufruf: Systemanforderung (Text, Slots der StR, Schutzgut/Verpflichteter/Auslöser/Nachweis) + die **bestätigt verlinkten** Elemente mit ihren tatsächlich vorhandenen Attributen.
- `Policy` bekommt optional `complianceRequirementId` und **`scope.elementIds: string[]`**. Für so erzeugte Policies wird `scope.elementIds` = `linkedElementIds` der Systemanforderung gesetzt.
- **Auswertung:** `elementMatchesScope` berücksichtigt `scope.elementIds` (nicht leer → nur diese Elemente). Ändern sich die `linkedElementIds` einer Systemanforderung, wird `scope.elementIds` ihrer Policies nachgeführt und die Policy neu ausgewertet (`evaluateAllForPolicy`). Bestands-Policies (leere Liste) verhalten sich wie heute.
- Ein neu angelegtes Element wird von solchen Policies erst geprüft, wenn es verlinkt ist — gewollt: Nur wer die Anforderung umsetzen soll, wird an ihr gemessen.
- **Modell-Lücken statt Ersatzregeln:** Lässt sich das Verifikationskriterium mit vorhandenen Attributen nicht prüfen, erzeugt das LLM **keine** `description contains`-Regel, sondern meldet eine Modell-Lücke (fehlendes Attribut). Lücken werden in der Gen.-Policies-Ansicht gelistet.
- Freigabe wie heute (Mensch, `enforcementLevel: 'advisory'`). `PolicyViolation` trägt den Rückverweis mit; die Violation-Ansicht zeigt Klausel → SysReq → Regel.
- Standards bzw. Abschnitte ohne aktive Kette: Gen. Policies läuft wie heute auf Abschnittstext.

### 5.6 Ableitungslauf und Re-Ableitung [Builder-Call]

- Neues Modell `SectionDerivation` (Name [Builder-Call]) je (Projekt, Norm, Abschnitt): Status (`preview_open` · `confirmed` · `no_obligation_confirmed` · `all_rejected`), Zeitpunkt, Nutzer, Engine-Version, `ChainStats` des Laufs und **je Klausel ohne Anforderung der Grund** (aus `deriveChain`; Erweiterung der Rückgabe, wo nötig).
- „Keine Pflicht“ zählt erst nach **menschlicher Bestätigung** (Präzedenz: „Ein Mensch macht grün“, `requirementGates.service.ts`).
- Der Batch „alle offenen Abschnitte“ nimmt Abschnitte ohne Lauf und mit `preview_open` (nach Rückfrage, weil das Kosten erneut verursacht).
- **Re-Ableitung:** Ein neu bestätigter Lauf markiert die Ketten-Anforderungen des vorherigen Laufs als `superseded` (nie löschen, WORM-Geist THE-558). Gezählt werden nur aktive (nicht `superseded`, nicht `waived`). Policies an `superseded` Anforderungen werden deaktiviert und als „Anforderung ersetzt“ markiert, nicht gelöscht.

### 5.7 Feature-Flags, Rollout, Rollback [Builder-Call]

- Flags: `PIPELINE_REQ_STAGE` (5.1, 5.6), `PIPELINE_MAP_ON_SYSREQ` (5.2, 5.3), `PIPELINE_POLICIES_ON_SYSREQ` (5.5). Der Zähler 5.4 hängt an `PIPELINE_REQ_STAGE`. Default an in Dev, aus in Prod bis zur Abnahme.
- **Expand-then-enable:** Die Enum-Erweiterung `requirements_derived` (und neue Felder) wird ein Release **vor** dem Einschalten ausgeliefert. Da die Stufe nur bei aktivem Flag gespeichert wird, ist ein Image-Rollback bis zu diesem Release ohne Migration möglich. Rollback hinter dieses Release ist nach dem Einschalten nicht vorgesehen; Rückweg ist dann Flag aus.
- **Pre-Flight vor dem ersten Einschalten in Prod:** prüfen, ob die BSH-Demo bereits Ketten-Anforderungen enthält (Modal-Nutzung, THE-571-Evals). Falls ja: Vorher/Nachher-Zahlen aller Kacheln und Konsumenten dokumentieren; das Einschalten darf die Bestandskacheln nicht ändern (A2).

## 6. Schnitt in Tickets

**Angelegt 29.11.:** Parent THE-846 (UC-REQSTAGE-001) mit REQ-REQSTAGE-001.1 THE-847 · .2 THE-848 · .3 THE-849 · .4 THE-850 · .5 THE-851 (8 Konsumenten) · .6 THE-852 (blockiert durch THE-845). Ursprünglicher Vorschlag:

1. **REQSTAGE-1** Server: Enum-Erweiterung + Felder (expand), `SectionDerivation`, `recomputeStage` mit Schlüssel-Normalisierung, Abschnitts-Zustände je Norm (Endpoint). Tests.
2. **REQSTAGE-2** Client: Requirements-Ansicht, Stepper/Sidebar/Journey/Overview-Stufen, Toolbar-Navigation, Review-Komponente aus dem Modal, Batch mit Kostenanzeige, Anforderungs-Zähler.
3. **REQSTAGE-3** Map auf SysReq: Kandidaten-Endpoint, Auswahl-UI, Projektion.
4. **REQSTAGE-4** `getSectionView` + Status-Ableitung + Remediate-Scope-Erweiterung, Test „Flag aus = identisch“.
5. **REQSTAGE-5a…h** Konsumenten-Umzug, je einer: Matrix, Roadmap, Remediation, Advisor, Kritikalität, Executive Summary, `ai.service`, Remediate-Gateway.
6. **REQSTAGE-6** Gen. Policies je SysReq: `scope.elementIds` in Modell + Auswertung, Nachführen bei Link-Änderung, Modell-Lücken, Rückverweise in Policy/Violation.

Reihenfolge 1 → 2 → 3 → 4 → (5a…h in beliebiger Reihenfolge) und 6 nach 3. Jedes Ticket hinter seinem Flag auslieferbar.

## 7. Dem Builder überlassen

- Batch serverseitig (Job mit Fortschritt über Socket.IO) oder clientseitige Schleife — Rate-Limit, Kostendeckel und Abbruch müssen funktionieren.
- UI-Layout der Requirements-Ansicht und des Zählers (Dark-Theme-Palette, bestehende Komponenten).
- Ranking-Verfahren der Element-Kandidaten (vorhandene Vektor-/Similarity-Bausteine wiederverwenden, wenn passend).
- Benennung von Flags, Modellen und Feldern, solange Provenienz eindeutig bleibt.

## 8. Vom Autor gesetzte Entscheidungen (zur Prüfung beim Lesen)

1. Map-Umschaltung je Abschnitt statt je Standard (§5.2).
2. Neues Modell für Ableitungsläufe; „keine Pflicht“ zählt erst nach menschlicher Bestätigung (§5.6).
3. Re-Ableitung markiert alte Ketten `superseded`; `waived`/`superseded` zählen nicht; Version-Mismatch zählt, markiert (§5.3, §5.6).
4. Expand-then-enable; Stufe nur bei aktivem Flag gespeichert (§5.7).
5. Remediate-Scope für Upload-Normen byte-gleich, Ketten-`gap` nur bei aktivem Flag (§5.3).
6. Kostendeckel je Batch (§5.1).
7. Policies an ersetzten Anforderungen werden deaktiviert, nicht gelöscht (§5.6).

## 9. Bewusst ausgelagert

- **Policy-Linter härten** (Regex ungeprüft → ReDoS/SyntaxError in `compliance.service.ts:248`; `default: return true` bei unbekanntem Operator): eigenes Sicherheits-Ticket, bereits als Aufgaben-Vorschlag angelegt.
- **Bedingte Regeln** (`when`, Feldvergleiche) gespeist aus dem `bedingung`-Slot: braucht eigene ADR (Slot ist bewusst Freitext, `shared/src/obligations/slots.ts`).
- **Testbeispiele je Policy** (Positiv-/Negativ-Fixtures).

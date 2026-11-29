# Requirements-Stufe in der Conformance-Pipeline — Design-Spec

**Datum:** 2026-11-29 · **Status:** Entwurf, zur Abnahme durch den Product Owner · **Commit-Basis:** `191f074`
**Rahmen:** ADR-0007 (Anforderungskette nach ISO/IEC/IEEE 15288) · ADR-0008 (REQGEN-Strangler, hier: Phase 2 für die Pipeline)
**Herkunft:** Brainstorm-Session 2026-11-29 (Linter-/Gesetzesableitungs-Diskussion → Befund „zwei unverbundene Wege“)

---

## 1. Intent — warum

Die Conformance-Pipeline (Upload → Map → Remediate → Gen. Policies → Roadmap → Track → Audit) springt heute
**direkt vom Gesetzesabschnitt auf Architektur-Elemente und Prüfregeln**. Die ISO-Kette
(Klausel → Stakeholder-Anforderung → Systemanforderung), die ADR-0007/0008 gebaut haben, hängt nur am
Toolbar-Button „Requirements“ (`RequirementsGeneratorModal`, ein Paragraph per Copy-Paste) und speist die Pipeline nicht.

ISO 15288 verlangt die Reihenfolge: Stakeholder-Bedarfe erheben/definieren → Stakeholder-Anforderungen →
Systemanforderungen (implementierungsfrei) → Architektur → Verifikation. Eine Policy-/Linter-Regel ist im
ISO-Sinn ein **Verifikationskriterium einer Systemanforderung** — sie gehört an die Systemanforderung, nicht an den
Gesetzestext.

**Zielbild:**

```
Upload → Requirements (Klausel → StR → SysReq) → Map (SysReq → Element) → Remediate
       → Gen. Policies (Prüfregel je SysReq) → Roadmap → Track → Audit
```

Der Toolbar-Button „Requirements“ öffnet die Pipeline auf der Stufe Requirements.

**Vom User entschieden (2026-11-29):**
1. **Echte Verdrahtung (Option a):** Map und Gen. Policies bauen auf Systemanforderungen auf — kein bloßes Einhängen einer Zusatzstufe.
2. **Weg 1 — Strangler je Pipeline-Stufe:** neue Stufe additiv; die Abschnitts-Sicht (`StandardMapping` / Remediation-Scope) wird für die bestehenden Konsumenten **abgeleitet**, nicht ersetzt.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- G1: Für jeden Pipeline-Standard (Upload **und** Korpus-Norm) lässt sich die ISO-Kette für alle Abschnitte erzeugen, ohne Text einzufügen.
- G2: Map ordnet **Systemanforderungen** Elementen zu (KI schlägt vor, Mensch bestätigt).
- G3: Gen. Policies erzeugt Prüfregeln **je Systemanforderung**, mit Rückverweis; jeder Verstoß ist bis Klausel → StR → SysReq → Policy-Regel rückverfolgbar.
- G4: Alle heutigen Konsumenten der Abschnitts-Sicht laufen unverändert weiter.
- G5: Jede neue Stufe einzeln abschaltbar (Feature-Flag), Rollback ohne Datenmigration.

**Nicht-Ziele**
- REQGEN abschalten (das ist ADR-0008 Phase 3).
- Bestehende BSH-Demo-Mappings/-Policies migrieren oder „verbessern“.
- Ausdrucksstärkere Policy-Regeln (Bedingungen, Feldvergleiche) — eigenes Vorhaben, siehe §8.
- Formale Widerspruchsprüfung (Z3 o. ä.) — ADR-0007 E8 hat das verworfen.

**Anti-Ziele (Fehlschlag, auch wenn es technisch läuft)**
- A1: Die KI ordnet Systemanforderungen **automatisch** Elementen zu. THE-551 hat gemessen: Ziel-Ebene durch KI 51,2 % gegen Schwelle 70 %. Der Mensch wählt.
- A2: Zahlen der BSH-Demo (55 / 449 / 5) ändern sich still durch das Deployment.
- A3: Doppelzählung — eine Statistik zählt Abschnitts-Mapping und abgeleitetes Mapping derselben Sache zweimal (Strangler-Falle THE-390).
- A4: Eine Klausel verschwindet still, weil die Kette „keine Pflicht“ erkannt hat. Klauseln ohne Anforderung bleiben sichtbar und zählbar.

## 3. Ist-Zustand (verifiziert im Code, `191f074`)

| Baustein | Ort | Relevanz |
|---|---|---|
| Pipeline-Stufen (UI) | `client/src/components/compliance/PipelineStepper.tsx` | `PIPELINE_STAGES`, `STAGE_ORDER` — keine Requirements-Stufe |
| Pipeline-Stufen (Server) | `server/src/models/CompliancePipelineState.ts`, `services/compliance-pipeline.service.ts` (`recomputeStage`) | Enum `uploaded…audit_ready`; Stufe wird aus Daten abgeleitet, geht nie zurück |
| Map heute | `StandardMapping` (Upload-Welt: Abschnitt → Element, Status compliant/partial/gap/not_applicable), Korpus-Welt über `NormMapping`/`ComplianceMapping`; KI-Vorschlag `POST /standards/:id/ai-suggest` | |
| Zählquelle der Kacheln | `norm.service.ts` → `computeNormMappingStats` → `computeRemediationScope` | **Eine** Zählquelle (THE-638) — muss so bleiben |
| Konsumenten der Abschnitts-Sicht | `roadmap`, `remediation`, `advisor`, `criticalityRunner`, `executiveSummary`, `standards.service`, `compliance-pipeline`, `standards.routes`, `architecture.routes` | dürfen nicht brechen (G4) |
| ISO-Kette | `chainGenerate.service.ts` (Preview + `persistChainItem`), Modelle `StakeholderRequirement`, `ChainSystemRequirement`; materialisiert als `ComplianceRequirement` mit `chain`-Subdoc | Phase 1 von ADR-0008 fertig, Engine-Default `chain` |
| Generator-Endpoint | `POST /:projectId/requirements/generate` — akzeptiert bereits `normId` (`corpus:<src>` \| `upload:<standardId>`) + `sectionEId` statt `text` | Pipeline kann ohne Paste speisen |
| Toolbar-Button | `Toolbar.tsx:364ff` → `MainLayout.tsx` öffnet `RequirementsGeneratorModal` | |
| Klausel-Abdeckung | `ClauseCoveragePanel.tsx` auf der Standards-Seite | zeigt bereits „generate requirements with the ISO chain engine“ |
| Element-Zuordnung von Anforderungen | `ComplianceRequirement.linkedElementIds`; ArchiMate-Projektion `requirementProjection.service.ts` (`projectRequirementsToModel`, `realization`-Kanten) | Ziel für G2 |
| Tore | `requirementGates.service.ts` — `covered` maschinell, `enforced`/`attested` nur Mensch | Grundlage der Status-Ableitung |
| Gen. Policies heute | `ai.service.ts` → `generatePoliciesFromStandard` (Prompt `prompts/policyExtraction.prompt.ts`), Freigabe `POST /standards/:id/approve-policies` | Input ist Abschnittstext |

## 4. Approaches (in der Session abgewogen)

| Weg | Kern | Trade-off | Entscheidung |
|---|---|---|---|
| **1 Strangler je Stufe** | neue Stufe additiv; Abschnitts-Sicht wird aus der Anforderungs-Abdeckung abgeleitet | + ADR-0008-konform, BSH unberührt, je Stufe abschaltbar · − Ableitungslogik, zeitweise doppelte Persistenz | **gewählt** |
| 2 `StandardMapping` ersetzen | alle Konsumenten lesen direkt Anforderungen | + ein Modell · − Big Bang über ≥ 8 Konsumenten = ADR-0008 Option C (verworfen) | verworfen |
| 3 Zwei Modi je Standard | Abschnitts- oder Anforderungsmodus | + neue Standards sofort sauber · − jeder Konsument kennt beide Modi, Doppelzähl-Falle | verworfen |

## 5. Design

### 5.1 Neue Stufe „Requirements“

- **Server-Stufe** `requirements_derived` zwischen `uploaded` und `mapped` (Enum + `STAGE_RANK` + Client-`STAGE_ORDER`).
  `recomputeStage`: Norm hat ≥ 1 bestätigte Ketten-Anforderung (`ComplianceRequirement` mit `normId` dieser Norm und `chain`-Subdoc) → mindestens `requirements_derived`.
  Bestehende Zustände (BSH: `mapped` und höher) bleiben, die Stufe geht nie zurück.
- **Neue Pipeline-Ansicht** `compliance/requirements` (Route-Section im bestehenden `CompliancePage`-Muster, Eintrag in `ComplianceSidebar` und `PipelineStepper`).
  - Standard wählen (wie heute „Select a standard…“).
  - Liste der Abschnitte mit Zustand: *nicht abgeleitet* · *abgeleitet, unbestätigt* · *bestätigt (n StR / m SysReq)* · *keine Pflicht erkannt* (A4: sichtbar, mit Begründung aus den Ketten-`stats`).
  - „Ableiten“ je Abschnitt **und** „Alle offenen Abschnitte ableiten“ (Batch). Jeder Aufruf geht an den bestehenden Generator-Endpoint mit `normId` + `sectionEId`.
  - Ergebnis-Review wie im Modal heute (Kandidaten, Ketten-Provenienz, 68,8 %-Hinweis), Bestätigen persistiert über den bestehenden Confirm-Zweig (`persistChainItem`, `createdBy: 'human'`).
  - Ein Bereich „Einzelparagraph einfügen“ übernimmt den heutigen Paste-Weg des Modals (für Texte, die nicht als Standard in der Pipeline liegen).
- **Toolbar-Button** „Requirements“ navigiert zu `/project/:id/compliance/requirements` statt das Modal zu öffnen. Das Modal bleibt als Komponente (wird in der Ansicht wiederverwendet), nicht als globaler Einstieg.
- **Batch-Kosten:** Ableitung läuft abschnittsweise sequenziell mit Fortschritt, abbrechbar; vor dem Batch Anzeige „n Abschnitte, ca. n LLM-Aufrufe“. Rate-Limit des Endpoints (`generateRateLimit`) gilt weiter — der Batch muss es respektieren (Builder: serverseitiger Batch-Endpoint oder clientseitige Schleife, siehe §7).

### 5.2 Map auf Systemanforderungen

- Map zeigt je Standard die **bestätigten Systemanforderungen** (gruppiert nach Abschnitt), nicht mehr die Abschnitte, **sofern** für den Standard Ketten-Anforderungen existieren. Standards ohne Ketten-Anforderungen (u. a. BSH-Bestand) zeigen die heutige Abschnitts-Map unverändert.
- KI liefert **Kandidaten-Elemente** je Systemanforderung (Ranking mit Begründung); der Mensch wählt. Gespeichert wird in `ComplianceRequirement.linkedElementIds`; danach `projectRequirementsToModel` für die `realization`-Kanten. Kein Auto-Übernehmen (A1).
- Tor `covered` ergibt sich wie heute mechanisch aus `linkedElementIds`.

### 5.3 Abgeleitete Abschnitts-Sicht (Kompatibilität für Konsumenten)

Die Konsumenten lesen weiter die Abschnitts-Sicht über die **eine** Zählquelle `computeRemediationScope`. Für Abschnitte, die Ketten-Anforderungen haben, wird der Abschnitts-Status abgeleitet:

| Systemanforderungen des Abschnitts | Abgeleiteter Status |
|---|---|
| alle mit Tor `enforced` (Mensch) | `compliant` |
| ≥ 1 `covered`, nicht alle `enforced` | `partial` |
| keine `covered` | `gap` |
| Abschnitt abgeleitet, Kette: keine Pflicht | `unmapped` mit Grund „keine Pflicht erkannt“ — **nicht** `not_applicable` (A4) |

- Abgeleitete Mappings sind als solche markiert (`StandardMapping.source` um `'chain'` erweitert bzw. Korpus-Pendant) und überschreiben **nie** ein `manual`/`ai`-Mapping desselben Abschnitts.
- **Doppelzählung (A3):** Hat ein Abschnitt sowohl ein Alt-Mapping als auch Ketten-Anforderungen, zählt `computeRemediationScope` den Abschnitt **einmal**; Vorrang hat die Ketten-Ableitung, das Alt-Mapping bleibt gespeichert und in der Detailansicht sichtbar.
- Die Ableitung ist eine reine Funktion (Muster `requirementGates.service.ts`) mit eigenem Test.

### 5.4 Gen. Policies je Systemanforderung

- Input pro Aufruf: Systemanforderung (Text, Slots aus der StR, Schutzgut/Verpflichteter/Auslöser/Nachweis) + die **bestätigten** verlinkten Elemente und ihre tatsächlich vorhandenen Attribute.
- `Policy` bekommt einen optionalen Rückverweis `complianceRequirementId` (+ `chain.systemRequirementId` per Lookup). `standardId`/`sourceSectionNumber` bleiben für Bestands-Policies.
- Prompt-Regel: Lässt sich das Verifikationskriterium mit den vorhandenen Element-Attributen nicht prüfen, erzeugt das LLM **keine** `description contains`-Ersatzregel, sondern meldet eine **Modell-Lücke** (fehlendes Attribut) als eigenes Ergebnis. Lücken werden in der Gen.-Policies-Ansicht gelistet.
- Freigabe wie heute (Mensch, `enforcementLevel: 'advisory'`).
- `PolicyViolation` trägt den Rückverweis mit, die Violation-Ansicht zeigt Klausel → SysReq → Regel.
- Standards ohne Ketten-Anforderungen: Gen. Policies läuft wie heute auf Abschnittstext.

### 5.5 Feature-Flags / Rollback

Ein Flag je Stufe, Default an in Dev, aus in Prod bis zur Abnahme:
`PIPELINE_REQ_STAGE` (5.1), `PIPELINE_MAP_ON_SYSREQ` (5.2 + 5.3), `PIPELINE_POLICIES_ON_SYSREQ` (5.4).
Aus = heutiges Verhalten byte-gleich. Daten bleiben bei Rückschaltung liegen (keine Löschung).

## 6. Schnitt in Tickets (Vorschlag)

1. **REQSTAGE-1** Server: Stufe `requirements_derived`, `recomputeStage`, Abschnitts-Zustände je Norm (Endpoint). Tests.
2. **REQSTAGE-2** Client: Requirements-Ansicht, Stepper/Sidebar, Toolbar-Navigation, Modal-Wiederverwendung, Batch mit Fortschritt.
3. **REQSTAGE-3** Map auf SysReq: Kandidaten-Endpoint, UI-Auswahl, Projektion.
4. **REQSTAGE-4** Abgeleitete Abschnitts-Sicht in `computeRemediationScope` + Doppelzähl-Test + BSH-Vorher/Nachher-Count.
5. **REQSTAGE-5** Gen. Policies je SysReq inkl. Modell-Lücken, Rückverweise in Policy/Violation.

Reihenfolge 1 → 2 → 3 → 4 → 5; jedes Ticket hinter seinem Flag auslieferbar.

## 7. Dem Builder überlassen

- Batch serverseitig (Job mit Fortschritt über Socket.IO) oder clientseitige Schleife — Hauptsache Rate-Limit und Abbruch funktionieren.
- Genaues UI-Layout der Requirements-Ansicht (Dark-Theme-Palette, bestehende Komponenten).
- Ranking-Verfahren der Element-Kandidaten in 5.2 (vorhandene Vektor-/Similarity-Bausteine wiederverwenden, wenn passend).
- Benennung der Flags und Felder, solange Provenienz eindeutig bleibt.

## 8. Bewusst ausgelagert

- **Policy-Linter härten** (Regex ungeprüft → ReDoS/SyntaxError in `compliance.service.ts:248`; `default: return true` bei unbekanntem Operator): eigenes, kleines Sicherheits-Ticket, unabhängig von dieser Spec.
- **Bedingte Regeln** (`when`, Feldvergleiche) gespeist aus dem `bedingung`-Slot: braucht eigene ADR, weil der Slot bewusst Freitext ist (`shared/src/obligations/slots.ts`).
- **Testbeispiele je Policy** (Positiv-/Negativ-Fixtures).

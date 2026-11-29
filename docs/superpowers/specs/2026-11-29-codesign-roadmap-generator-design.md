# Co-Design im Roadmap-Generator — Design-Spec

**Datum:** 2026-11-29 · **Status:** BLOCKIERT durch Pre-Flight (Stufe 3: tragende Prämissen geglaubt bzw. gemessen gefallen) — kein Bau vor Entscheidung THE-839 · **Commit-Basis:** `a0472be`
**Hintergrund:** Brainstorm-Session zu Kapitel 4 aus Fong & Spivak, *Seven Sketches in Compositionality* (monotones Co-Design nach Andrea Censi), übertragen auf Enterprise Architecture. Interaktives Erklär-Artefakt mit dem durchgerechneten Omnichannel-Beispiel: https://claude.ai/artifact/Mt1KFozEsLDL5GzZqx8Gir

---

## 1. Zielbild und Warum

TheArchitect soll Transformationen **berechnen** statt sie nur zu dokumentieren. Der Roadmap-Generator soll für jedes zu verändernde Element zwischen mehreren Lösungswegen (Make, Buy, Hybrid …) wählen und gleichzeitig festlegen, welche Wege parallel und welche nacheinander laufen, sodass harte Grenzen für Kapazität, Deadline und Budget eingehalten werden und der **Gesamtwert** optimal ist.

Warum im Generator selbst: Der User hat entschieden, dass eine separate Machbarkeitsanalyse neben der Roadmap keinen Wert hat. Es darf nur **eine** Planungswahrheit geben.

Kernbefund aus dem Beispiel, der den Ansatz begründet: Optionswahl und Reihenfolge lassen sich nicht trennen. Im Omnichannel-Beispiel (6 FTE, 10 Monate) ist die billigste Kombination unzulässig (9 FTE), nur parallel betrachtet gewinnt „C ∥ Y" (2,9 Mio. €), mit Reihenfolge als Freiheitsgrad gewinnt „B → X" (2,6 Mio. €).

## 2. Vom User entschiedene Weichen (2026-11-29)

1. **Integration in den Generator**, keine separate Analyse.
2. **Ansatz B**: Option und Welle werden gemeinsam optimiert (siehe Abschnitt 5).
3. **Zielfunktion: Gesamtwert = Budget + Cost of Delay**, nicht nur Budget.
4. **Keine Kohomologie-Berechnung.** Ein Plan ist ein globaler Schnitt (H⁰) und wird von der Suche direkt konstruiert. H¹ als Diagnose ist ein mögliches späteres Thema, nicht Teil dieses Vorhabens.
5. **Planung und Darstellung getrennt:** Der Generator plant in beliebig vielen Schritten nacheinander. `maxWaves` (2–8) bündelt aufeinanderfolgende Schritte nur noch zu angezeigten Wellen. Echte Grenzen sind allein Kapazität, Deadline und Budget.
6. **Standard-Kapazität nach Strategie**, wenn keine angegeben ist: konservativ 6, ausgewogen 10, aggressiv 15 FTE. Gesetzte Werte, keine Erfahrungswerte.

## 3. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- Mehrere Lösungsoptionen je Element mit (Budget, FTE, Monate) erfassen und im Graphen speichern.
- Generator wählt je Element genau eine Option und einen Planungsschritt unter harten Grenzen: FTE-Kapazität, optional Deadline, optional Budgetrahmen. `maxWaves` steuert nur die Darstellung.
- Zielfunktion Gesamtwert; Ergebnis ist nachvollziehbar (welche Grenze bindet, welche Alternativen verloren haben und warum).
- Bei Unzulässigkeit: keine kaputte Roadmap, sondern eine klare Aussage, welche Grenze um wie viel gelockert werden müsste.
- Elemente ohne erfasste Optionen funktionieren weiter (implizite Option aus der bestehenden Kosten-Engine).

**Nicht-Ziele (v1)**
- Teilweise Überlappung innerhalb oder zwischen Wellen. Modell: Alle Elemente eines Planungsschritts starten gemeinsam, der nächste Schritt startet, wenn der vorige fertig ist.
- Anforderungen auf Reifegrad-Ebene („braucht Datenplattform ≥ D3"). Abhängigkeit heißt in v1: Vorgänger ist in einem früheren Planungsschritt fertig.
- KI-generierte Optionen, ArchiMate-Export der Optionen, Kohomologie.
- Das C-Level-Cockpit mit Hologramm aus dem Erklär-Artefakt in den Client übernehmen.

**Anti-Ziele (wäre ein Fehlschlag, selbst wenn es technisch läuft)**
- Nicht gewählte Optionen tauchen als echte Elemente in 3D-Ansicht, Compliance, Advisor, Kosten-Engine oder als Roadmap-Kandidaten auf.
- Der Generator liefert still eine Lösung, die eine harte Grenze verletzt.
- Die Empfehlung ist eine Blackbox ohne Begründung.
- Eine Näherungslösung wird als optimal ausgegeben.

## 4. Ist-Zustand (verifiziert im Code)

- **Graph:** Ein Knotenlabel `:ArchitectureElement`, eine Kantenart `:CONNECTS_TO` mit Eigenschaft `type` (ArchiMate + Legacy). Metadaten als `metadataJson`-String. Typen in `packages/shared/src/types/architecture.types.ts`. Felder `costOfDelayPerWeek`, PERT-Kosten (`costEstimateOptimistic/MostLikely/Pessimistic`) existieren bereits am Element.
- **Generator:** `packages/server/src/services/roadmap.service.ts`, `generateRoadmap` (Zeile 116). Pipeline: `fetchDependencyGraph` (Kanten `depends_on`, `data_flow`) → `identifyCandidates` → `sequenceWaves` (Kahn-Topsort, Zeile 668) → `enrichWaves` (Kosten, Stunden, Friktion, Dauer mit fester Parallelität 1/2/3 je Strategie, Zeile 942) → Empfehlungen → `calculateSummary` (Monte Carlo) → MongoDB `TransformationRoadmap`.
- **Kapazität heute:** nur als Kostenaufschlag `changeSaturationMultiplier` (`cost-engine.service.ts:996`) und in MiroFish-Personas. Keine harte Grenze.
- **Zyklen heute:** Kahn legt zyklische Knoten in die letzte Welle (`roadmap.service.ts:760`).
- **Rückbau-Kandidaten:** `sequenceWaves` behandelt `targetStatus === 'retired'` gesondert: Abhängigkeiten umgekehrt (Blätter zuerst), und alle Rückbau-Wellen kommen nach allen Migrations-Wellen.
- **Aufrufweg:** `POST /api/roadmaps/...` (`roadmap.routes.ts:36` und Regenerate `:324`) wartet synchron auf `generateRoadmap`. Der Client bricht nach 30 s ab (`client/src/services/api.ts:9`). Es gibt keine Worker-Threads. `maxWaves` ist per Zod auf 2–8 begrenzt (`roadmap.routes.ts:18`).
- **Client:** `packages/client/src/components/analytics/RoadmapPanel.tsx` (Strategie, `maxWaves`).
- **Tests:** `packages/server/src/__tests__/roadmap.test.ts` u. a.
- **Löschpfade, die Optionen betreffen:** Element-Löschroute `architecture.routes.ts:870`, `remediation-apply.service.ts:221`, `upload.service.ts:684`, `workspace.routes.ts:90`, `demo.routes.ts:421`, `workspace-integrity.service.ts:237`, `redundancyResolution.service.ts:117`, `wfcomp/persist.ts:45`, `policy-graph.service.ts:106`. Die Liste ist aus einem Scan entstanden und vor dem Bauen per `grep "DELETE"` erneut zu prüfen. `DETACH DELETE` auf ein Element entfernt die Kante, lässt aber verbundene Options-Knoten verwaist zurück.

## 5. Ansätze

| | Beschreibung | Pro | Contra |
|---|---|---|---|
| A | Erst Option wählen, dann bestehende Wellenbildung | kleiner Eingriff | trennt Optionswahl und Reihenfolge, übersieht Lösungen wie „B → X" |
| **B (gewählt)** | Option und Welle gemeinsam optimieren, in TypeScript, Pareto-Logik als reine Funktionen in `packages/shared` | findet die richtigen Lösungen, eine Planungswahrheit, erklärbar | größter Umbau, Dauer-Semantik ändert sich, Kombinatorik braucht Beschneiden |
| C | externer Constraint-Solver (z. B. OR-Tools, Python-Dienst) | robust, skaliert | neue Laufzeit im Docker-Stack, verliert Erklärbarkeit und Pareto-Fronten |

B wurde gewählt, weil nur B die Kopplung von Option und Reihenfolge abbildet und trotzdem erklärbar bleibt.

## 6. Design

### 6.1 Datenmodell (Neo4j)

Neues Label, **nicht** `:ArchitectureElement`, damit bestehende Abfragen Optionen nie sehen:

```
(:DesignOption {
  id, projectId, elementId,           // elementId redundant zur Kante, für schnelle Abfragen
  name, description,
  budget,          // EUR, einmalig für die Umsetzung
  fte,             // Spitzenbedarf während der Umsetzung
  months,          // Umsetzungsdauer
  provenance, createdBy, createdAt, updatedAt
})-[:OPTION_FOR]->(:ArchitectureElement)
```

- Optionen können an **jedes** Element hängen, das Roadmap-Kandidat werden kann (nicht nur Capabilities).
- Werte als Top-Level-Properties, nicht in `metadataJson`, damit sie abfragbar sind.
- Validierung: `budget ≥ 0`, `fte > 0`, `months ≥ 1` (ganze Monate in v1).
- **Lebenszyklus:** Jeder Pfad, der ein `:ArchitectureElement` löscht, löscht dessen Optionen mit. Bei Redundanz-Zusammenführung (`redundancyResolution`) werden Optionen der Quelle auf das Ziel umgehängt. Ein Integritäts-Check findet verwaiste `:DesignOption`-Knoten.

### 6.2 Implizite Option

Elemente ohne `:DesignOption` bekommen beim Generieren genau eine Option, berechnet aus der heutigen Logik in `enrichWaves`:
- `budget` = heutiges `estimatedCost` (inkl. Topologie- und Friktionsmultiplikator)
- `fte` = `min(config.defaultTeamFte, fteCapacity)` (Default-Teamgröße 2). Eine implizite Option ist dadurch nie allein wegen ihrer FTE unzulässig.
- `months` = `max(1, ceil(estimatedHours / (160 × fte)))`

Topologie- und Friktionsmultiplikator gelten **nur** für implizite Optionen. Erfasste Optionen sind Expertenschätzungen und werden nicht nachträglich verändert.

### 6.3 Konfiguration

`RoadmapConfig` (`packages/shared/src/types/roadmap.types.ts`) bekommt:

```ts
constraints?: {
  fteCapacity?: number;       // fehlt → Standard nach Strategie: 6 / 10 / 15
  deadlineMonths?: number;    // optional
  budgetCap?: number;         // optional, EUR
};
defaultTeamFte?: number;      // Default 2
```

Die Zod-Schemas in `roadmap.routes.ts` werden entsprechend erweitert. Regenerate und alte gespeicherte Konfigurationen ohne `constraints` nutzen die Standardwerte. Im Client ist die Kapazität ein Pflichtfeld, vorbelegt mit dem Standard der gewählten Strategie.

`strategy` steuert nicht mehr die Parallelität. Sie bleibt für die stochastischen Schwellen (`STRATEGY_THRESHOLDS`) und als letzter Tie-Break (konservativ: niedriges Risiko früher).

### 6.4 Modell und Zielfunktion

- Ein **Planungsschritt** ist eine Menge von Elementen mit je einer gewählten Option. Dauer des Schritts = Maximum der Monate. FTE des Schritts = Summe der FTE (parallel, ∥).
- **Schritte laufen nacheinander** (→). Ihre Zahl ist nicht begrenzt. Gesamtdauer = Summe der Schrittdauern. Spitzenlast = Maximum über die Schritte.
- **Abhängigkeit (Migration):** Hängt e von d ab (Kanten `depends_on`, `data_flow`, Richtung wie in `fetchDependencyGraph`), muss d in einem **früheren** Schritt liegen.
- **Rückbau (`targetStatus === 'retired'`):** Semantik wie heute: Abhängigkeiten umgekehrt (abhängige Elemente werden vor ihren Grundlagen zurückgebaut), und alle Rückbau-Schritte liegen nach allen Migrations-Schritten.
- **Zyklen:** Stark zusammenhängende Komponenten werden zu einem Block zusammengefasst. Alle Elemente eines Blocks landen im selben Schritt.
- **Abschlusszeit** eines Elements = Ende seines Schritts (in Monaten ab Start).
- **Darstellung als Wellen:** Nach der Planung werden aufeinanderfolgende Schritte zu höchstens `maxWaves` Wellen gebündelt. Die Bündelung ändert keine Kennzahl. Die konkrete Bündelungsregel (z. B. möglichst gleich lange Wellen) bleibt dem Builder überlassen.
- **Cost of Delay** = Σ über Elemente `costOfDelayPerWeek × Abschlusszeit in Wochen` (1 Monat = 52/12 Wochen). Elemente ohne `costOfDelayPerWeek` tragen 0 bei.
- **Gesamtwert (minimieren)** = Σ Budget + Cost of Delay.
- **Tie-Breaks:** kürzere Gesamtdauer, dann niedrigere Spitzenlast, dann Strategie-Regel.
- **Harte Grenzen:** Spitzenlast ≤ `fteCapacity`; Gesamtdauer ≤ `deadlineMonths`; Σ Budget ≤ `budgetCap`. Eine erfasste Option mit `fte > fteCapacity` ist von vornherein unzulässig.

### 6.5 Suche

Reines TypeScript-Modul `packages/shared/src/codesign/` ohne I/O:
- Typen für Option, Element, Plan, Ergebnis.
- `dominates`, `paretoFilter` über die Dimensionen (Budget, Dauer, Cost of Delay, Spitzenlast).
- `planRoadmap(items, constraints, maxWaves): PlanResult`.

Verfahren (Leitplanke, Details beim Builder):
- Schritte werden nacheinander aufgebaut. Ein Teilplan-Zustand ist (Menge fertiger Elemente, Budget, Dauer, Cost of Delay, Spitzenlast).
- Nach jedem Schritt werden unzulässige Zustände verworfen und unter Zuständen mit **gleicher** Menge fertiger Elemente die dominierten entfernt.
- Untere Schranken (z. B. Rest-Budget aus billigsten Optionen) erlauben Branch-and-Bound.
- Gibt es mehr Zustände als ein festes Limit, wird auf die besten nach Zielfunktion plus Schranke gekürzt. Dann wird das Ergebnis als **Näherung** markiert (`isApproximate = true`). Ohne Kürzung ist das Ergebnis exakt.
- Ergebnis enthält zusätzlich die **besten Alternativpläne** (Default: 3), jeweils mit Kennzahlen und dem Grund, warum sie verloren haben. Eine Alternative unterscheidet sich vom Gewinner in **mindestens einer gewählten Option**. Reine Umsortierungen derselben Optionen zählen nicht. Je Optionswahl wird der beste gefundene Ablauf gezeigt. Alternativen dürfen Näherungen sein und werden dann gekennzeichnet. Nur der Gewinner hat den Exaktheitsanspruch.

**Ausführung:** Die Suche läuft in einem `worker_threads`-Worker, damit Express und Socket.IO nicht blockieren. Der HTTP-Vertrag bleibt synchron wie heute. Harte Zeitgrenze 20 s (unter dem Client-Timeout von 30 s): Ist sie erreicht, wird der beste bisher gefundene Plan zurückgegeben und als Näherung markiert.

**Unzulässigkeit:** Findet die Suche keinen Plan, wird je Grenze ermittelt, auf welchen Wert man sie (bei unveränderten anderen Grenzen) mindestens lockern müsste, damit ein Plan existiert. Ergebnis heißt `relaxations`. Gibt es für keine einzelne Grenze eine Lockerung, wird das explizit gemeldet.

**Leistungsziel:** 200 Kandidaten mit bis zu 4 Optionen je Element in unter 10 Sekunden auf dem Produktions-VPS (Hostinger KVM 2).

### 6.6 Integration in `generateRoadmap`

1. Daten sammeln wie bisher, zusätzlich alle `:DesignOption` des Projekts laden.
2. Kandidaten wie bisher (inkl. Compliance-Kandidaten).
3. **Neu:** `planRoadmap` ersetzt `sequenceWaves`, `kahnSort`, `splitByArchitectureLayer` und `fitToWaveCount`.
4. `enrichWaves` bleibt für Risiko, Fatigue, Compliance-Wirkung und Texte, übernimmt Kosten und Dauer aber aus dem Plan. Die feste Parallelität (Zeile 942) und die Kettenstrafe entfallen.
5. Empfehlungen, Monte-Carlo-Zusammenfassung, Snapshot und Persistenz wie bisher. Monte Carlo rechnet auf den Wellenkosten des gewählten Plans.

Bei Unzulässigkeit wird die Roadmap mit `status: 'completed'`, leeren Wellen und gefülltem `summary.codesign` (inkl. `relaxations`) gespeichert, nicht als `failed`.

### 6.7 Persistenz (MongoDB `TransformationRoadmap`)

Additiv, gespeicherte Roadmaps bleiben unverändert lesbar:
- `WaveElement`: `optionId?`, `optionName`, `isImplicitOption`, `fte`, `months`, `stepIndex`, `completionMonth`, `costOfDelay`.
- `RoadmapWave`: `steps[]` (je Schritt: Index, Monate, FTE, Element-IDs), `peakFte` (Maximum über ihre Schritte), `estimatedDurationMonths` = Summe ihrer Schrittdauern.
- `RoadmapSummary.codesign`: `constraints`, `feasible`, `isApproximate`, `totalBudget`, `totalMonths`, `peakFte`, `costOfDelay`, `totalValue`, `bindingConstraints` (welche Grenze ausgeschöpft ist), `alternatives[]`, `relaxations?`.
- `config.engine = 'codesign-v1'`, damit Client und Reports alte und neue Roadmaps unterscheiden.

### 6.8 API

Nach bestehender Konvention in `architecture.routes.ts` (`/api/projects/:projectId/elements/:elementId/...`):
- `GET    /:projectId/elements/:elementId/design-options`
- `POST   /:projectId/elements/:elementId/design-options`
- `PUT    /:projectId/elements/:elementId/design-options/:optionId`
- `DELETE /:projectId/elements/:elementId/design-options/:optionId`

Middleware wie beim Element-Update (`architecture.routes.ts:698`): `requireProjectAccess('editor')`, `requirePermission(PERMISSIONS.ELEMENT_UPDATE)` und `audit(...)` für Schreibzugriffe; Lesen mit Viewer-Zugriff. Eingaben per Zod-Schema validiert.

### 6.9 Client

- **Element-Detail:** Abschnitt „Lösungsoptionen" mit Liste und Formular (Name, Budget, FTE, Monate, Beschreibung).
- **RoadmapPanel, Konfiguration:** Kapazität (Pflicht, vorbelegt), Deadline, Budgetrahmen, Default-Teamgröße.
- **RoadmapPanel, Ergebnis:**
  - Kopfzeile mit Gesamtwert, Budget, Cost of Delay, Dauer, Spitzenlast gegen Kapazität, Hinweis „Näherung", falls zutreffend.
  - Je Welle: ihre Schritte nacheinander, je Schritt ein FTE-Balken gegen die Kapazität, je Element die gewählte Option (implizit gekennzeichnet).
  - Liste der Alternativpläne mit Grund des Verlusts.
  - Bei Unzulässigkeit: Banner mit den Lockerungsvorschlägen statt Wellen.
- UI-Texte auf Englisch (Projektkonvention), Dark Theme mit bestehender Palette.

## 7. Tests

- **Unit (shared):** Omnichannel-Beispiel mit `costOfDelayPerWeek = 0`: bei 6 FTE / 10 Monaten → „B → X" (zwei Schritte); auf einen Schritt beschränkt → „C ∥ Y". Zahlen: K2-Optionen A (2,0 Mio. / 4 FTE / 12 M), B (1,8 / 6 / 6), C (2,4 / 3 / 9), D (2,5 / 5 / 13); T2-Optionen X (0,8 / 2 / 4), Y (0,5 / 3 / 8); keine Abhängigkeit zwischen K2 und T2. Rückbau-Reihenfolge wie heute. Dominanz und Pareto-Filter. Zyklus-Block landet in einer Welle. Unzulässigkeit liefert korrekte Lockerungen. Ein Fall, in dem Cost of Delay einen teureren, schnelleren Plan gewinnen lässt. Kürzung setzt `isApproximate`.
- **Server:** `generateRoadmap` mit gemischten Elementen (mit und ohne Optionen); unzulässige Grenzen ergeben `completed` mit `relaxations`; Löschen eines Elements entfernt seine Optionen; ein Projekt mit 100 Kandidaten ohne Optionen und Standard-Kapazität ergibt eine zulässige Roadmap mit höchstens `maxWaves` Wellen; Aufruf ohne `constraints` nutzt den Strategie-Standard; der Worker blockiert den Event-Loop nicht.
- **Regression:** bestehende `roadmap.test.ts` anpassen, wo sie die alte Dauer-Semantik prüft. Diese Änderungen sind gewollt und werden im PR benannt.
- **Last:** 200 Kandidaten × 4 Optionen unter 10 s.

## 8. Risiken und Unsicherheiten

- **Kombinatorik:** Ob 10 s bei 200 Kandidaten ohne Näherung erreichbar sind, ist unbewiesen. Darum früh einen Lasttest.
- **Standard-Kapazitäten 6/10/15 sind gesetzt**, nicht aus Daten abgeleitet.
- **Schrittmodell ist grob:** Keine Teilüberlappung. Kann bessere Pläne übersehen. Bewusst für v1 akzeptiert.
- **Implizite Optionen:** Die Umrechnung Stunden → FTE × Monate ist eine Konvention. Projekte ohne gepflegte Optionen bekommen Pläne, die nur so gut sind wie diese Schätzung.
- **Unbekannte Mitzähler:** Nicht alle Services und der 3D-Client wurden gelesen. Abfragen ohne Label könnten `:DesignOption` mitzählen. Im Repo-Scan gab es keine labellosen `MATCH` mit `projectId`, das ist aber nicht vollständig geprüft.
- **Monotonie-Annahme:** Brooks-Effekte sind nicht modelliert.

## 9. Entscheidungen des Autors (vom User noch zu prüfen)

Aus dem Builder-Check, ohne Rückfrage entschieden:
- Suche im Worker-Thread mit 20-s-Zeitgrenze statt asynchronem Polling. Hält den HTTP-Vertrag und den Client unverändert.
- Rückbau-Semantik bleibt wie heute (umgekehrte Abhängigkeiten, nach den Migrationen).
- „Alternative" = andere Optionswahl, nicht nur andere Reihenfolge. Alternativen dürfen Näherungen sein.
- Implizite FTE werden auf die Kapazität gekappt.
- Topologie- und Friktionsmultiplikatoren nur auf implizite Optionen.
- Eigenes Label `:DesignOption` statt `work_package`.

## 10. Dem Builder überlassen

- Konkretes Suchverfahren und Zustandslimit, solange Exaktheit ohne Kürzung und die Markierung bei Kürzung gelten.
- Konkrete untere Schranken für Branch-and-Bound.
- Struktur der Komponenten im Client und genaue Gestaltung im bestehenden Stil.
- Aufteilung in Commits und PRs.

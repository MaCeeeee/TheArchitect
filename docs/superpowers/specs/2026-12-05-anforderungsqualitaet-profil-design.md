# Qualitätsprofil je Anforderung (Stufe A) — Design-Spec

**Datum:** 2026-12-05 · **Status:** Entwurf, wartet auf PO-Entscheidungen (markiert **[PO]**) · **Commit-Basis:** `d3f572c`
**Rahmen:** ADR-0007 (Anforderungskette nach ISO 15288, E7 Singularität, Nachtrag E8), ADR-0008 (Strangler der Anforderungsgenerierung)
**Herkunft:** Formelbuch Anforderungsqualität (Band 2), Abgleich ISO/IEC/IEEE 29148:2018 gegen die Kette; Diskussion 2026-12-05 („Stufe A/B/C")

Markierungen: **[PO]** = fachliche Entscheidung offen · **[Builder-Call]** = Umsetzungsdetail, das der Builder entscheidet und im PR begründet.

---

## 1. Intent — warum

ISO/IEC/IEEE 29148:2018 nennt neun Eigenschaften einer einzelnen Anforderung (notwendig, implementierungsfrei, eindeutig, vollständig, singulär, machbar, verifizierbar, korrekt, konform) und fünf einer Menge (vollständig, konsistent, machbar, verständlich, validierbar). Die Kette prüft heute **zwei** davon mechanisch — Singularität (E7) und Implementierungsfreiheit (Lexikon) — und zwar **nur als Zähler im Lauf** (`ChainStatsView.splitCount`, `implFreedomViolations`). An der einzelnen Anforderung, die ein Mensch bestätigt, sieht man davon nichts.

Stufe A macht das sichtbar, was **ohne Modell und ohne Solver** entscheidbar ist: ein Qualitätsprofil je `StakeholderRequirement`, berechnet aus Feldern, die schon da sind. Das ist genau die Klasse, die ADR-0007 E8 ausdrücklich ausnimmt („deterministische Mechanik für mechanisch Entscheidbares"). Kein Spike-Protokoll nötig, weil nichts gemessen wird, was ein Modell beurteilt.

Was Stufe A **nicht** ist: eine Widerspruchs- oder Redundanzprüfung über Normen hinweg (das ist Stufe B und braucht eine Unverträglichkeits-Relation zwischen Handlungen, die es noch nicht gibt, siehe §8), und keine 29148-Bewertung durch ein LLM (in ADR-0007 verworfen).

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**

- **G1** — Jede abgeleitete `StakeholderRequirement` trägt ein Qualitätsprofil aus fünf mechanisch berechneten Merkmalen (§4). Jedes Merkmal ist `erfuellt | verletzt | nicht_bestimmbar`, mit einer kurzen Begründung, die auf das auslösende Feld zeigt.
- **G2** — Die Profilberechnung ist eine **reine Funktion** in `@thearchitect/shared` (gleiche Quelle wie `isSingular` und `deriveDeadline`), damit Harness, Server und Client dasselbe rechnen.
- **G3** — Im Vorschau-Review eines Abschnitts sieht der Mensch je Anforderung das Profil, bevor er bestätigt. Verletzte Merkmale sind sichtbar, blockieren aber nichts (§6, **[PO]**).
- **G4** — Je Norm eine Kennzahl „Anteil Anforderungen mit vollständigem Profil", mit Jeffreys-Intervall, wenn n klein ist (`jeffreysInterval`, schon vorhanden).
- **G5** — Die Profilfunktion steht als Tor-Suite in `jest.gate.config.ts` — mit Umkehrprobe (ein konstruiert schlechter Kandidat MUSS durchfallen).

**Nicht-Ziele (gehören in andere Stufen)**

- Widerspruch, tote Norm, Redundanz über mehrere Anforderungen (Stufe B, vorregistrierter Spike nach E8).
- SAT/SMT-Solver, Z3, Lean, OWL-Reasoner (Stufe B/C; E8).
- Machbarkeit, Notwendigkeit, Eindeutigkeit im semantischen Sinn — nicht mechanisch entscheidbar, siehe §5.
- Neue Ableitungsläufe, neue Prompts, Änderungen an der Chain-Extraktion.

**Anti-Ziele (dürfen nicht passieren)**

- **A1** — Kein Merkmal wird von einem Modell gesetzt. Wer „Eindeutigkeit" per LLM-Score einführt, reaktiviert die verworfene Rubrik.
- **A2** — Kein Gesamt-Score, keine Ampel aus gewichteter Summe. Fünf Merkmale bleiben fünf Merkmale; eine Summe würde Verschiedenes verrechnen und eine Präzision behaupten, die es nicht gibt.
- **A3** — `nicht_bestimmbar` wird nie stillschweigend zu `erfuellt`. „Nicht genannt" (`SLOT_UNSTATED`) ist ein gemessener Wert, eine fehlende Angabe ist keiner — dieselbe Regel wie bei `isSingular`.
- **A4** — Das Profil ersetzt kein Tor der Drei-Tore-Kette (`covered/enforced/attested`). Es beschreibt die Anforderung, nicht ihre Erfüllung.

## 3. Ist-Zustand (verifiziert im Code, Commit `d3f572c`)

| Baustein | Ort | Relevanz |
|---|---|---|
| Slots `handlung/empfaenger/modalitaet/bedingung`, `SLOT_UNSTATED = '—'` | `packages/shared/src/obligations/slots.ts` | Grundlage für Vollständigkeit |
| `isSingular(c)` — genau ein Wert je Slot | `packages/shared/src/obligations/reqtrace-prompt.ts:155` | Merkmal *singulär* |
| `splitByAction(c)` — Schnitt nur entlang der Handlung | `…/reqtrace-prompt.ts:175` | erklärt, warum nach dem Split noch Unsingularität bleiben kann |
| `IMPLEMENTATION_LEXICON`, `violatesImplementationFreedom(text)` | `…/reqtrace-prompt.ts:216`, `:232` | Merkmal *implementierungsfrei* |
| `deriveDeadline(text): Deadline \| null` (`dauer`, `bezugspunkt`, `stufe`) | `packages/shared/src/obligations/deadline.ts:101` | Merkmal *verifizierbar* |
| `StakeholderRequirement` mit `slots`, `clause`, `kind`, optional `deadline` (nur aus `deriveDeadline`) | `packages/server/src/models/StakeholderRequirement.ts:17`, `:38`, `:79` | Träger des Profils |
| Chain-Aufruf von `isSingular`/`splitByAction`/`deriveDeadline` | `packages/server/src/services/requirementChain.service.ts:116–119` | Stelle, an der das Profil entstehen kann |
| `ChainStatsView` (`splitCount`, `implFreedomViolations`, …) | `packages/shared/src/types/requirementStage.types.ts:12` | heute nur Laufzähler, nicht je Anforderung |
| `ClauseOutcome` (`requirements \| no_requirement \| unreadable`) | `…/requirementStage.types.ts:21` | **keine** menschliche Entscheidung je Anforderung |
| `SectionDerivation.lastDecision` / Status `all_rejected` | `packages/server/src/models/SectionDerivation.ts`, `services/sectionDerivation.service.ts:130–172` | menschliches Urteil nur **je Abschnitt** |
| `ComplianceRequirement.chain` (Klausel → Stakeholder → System) | `packages/server/src/models/ComplianceRequirement.ts:57` | Merkmal *rückverfolgbar* |
| `ComplianceRequirement.criticality` (HART/BEDINGT/WEICH), `priority` | `…/ComplianceRequirement.ts:69`, `:40` | Priorität existiert bereits als Attribut |
| `jeffreysInterval(k, n, alpha)` | `packages/server/src/evals/proportionInterval.ts:115` | Unsicherheit bei kleinen Zählungen (G4) |
| Feature-Flag `isPipelineReqStageEnabled()` | `packages/server/src/config/featureFlags.ts:7` | Muster für das neue Flag |
| Routen der Anforderungsstufe | `packages/server/src/routes/requirementStage.routes.ts` | Profil wird hier mit ausgeliefert |
| Review-UI | `packages/client/src/components/compliance/RequirementsStagePanel.tsx` | Anzeige (G3) |
| Tor-Liste | `packages/server/jest.gate.config.ts` | G5 |

**Befund, der die Spec prägt:** Es gibt kein menschliches Urteil je Anforderung, nur je Abschnitt. Ein Merkmal *korrekt* (29148: „gibt die Quelle richtig wieder") lässt sich deshalb heute nicht je Anforderung messen. Siehe §5 und **[PO-3]**.

## 4. Die fünf Merkmale

Jedes Merkmal ist eine reine Funktion `(req, ctx) → { state, reason, field }`. `ctx` enthält nur, was ohne Datenbank verfügbar ist (Klauseltext, Ontologie-Version).

| # | Merkmal (29148) | Regel | `verletzt`, wenn | `nicht_bestimmbar`, wenn |
|---|---|---|---|---|
| Q1 | **singulär** | `isSingular` auf den Slots der Anforderung | ein Slot hat ≠ 1 Wert | Slots fehlen (Altbestand) |
| Q2 | **implementierungsfrei** | `violatesImplementationFreedom(text)` | Lexikon-Treffer; `reason` nennt das Wort | — |
| Q3 | **vollständig** (einzeln) | Zahl der Slots mit `SLOT_UNSTATED` | `handlung` oder `modalitaet` ist `SLOT_UNSTATED` | — |
|    |  | — `empfaenger`/`bedingung` = `SLOT_UNSTATED` ist **Hinweis**, nicht Verletzung | | |
| Q4 | **verifizierbar** | Pflicht mit Handlung aus der Klasse „fristgebunden" braucht eine Frist (`deadline`) **oder** die Klausel nennt ausdrücklich keine (`deriveDeadline` = `null` und Klasse erlaubt das) | Handlung fristgebunden, `deadline` fehlt | Handlung keiner Klasse zugeordnet |
| Q5 | **rückverfolgbar** | Anforderung hat `clause.contentId`, und die zugehörige `ComplianceRequirement.chain` verweist auf sie | Kette bricht ab, oder `regulationVersionMismatch = true` | Anforderung noch nicht bestätigt (keine Systemanforderung) |

**Warum die Grenze bei Q3 so liegt:** gemessen sind `handlung` 219/219, `bedingung` 205/219, `empfaenger` 105/219 belegt. Ein fehlender Empfänger ist bei vielen Normen korrekt („der Verantwortliche" steht im Artikel davor). Würde er als Verletzung zählen, wäre die Hälfte des Bestands rot und das Merkmal wertlos. **[PO-1]** bestätigt oder verschiebt die Grenze.

**Q4 braucht Ontologie-Daten:** welche Handlungen fristgebunden sind („melden", „löschen", „benachrichtigen") steht heute nirgends. Vorschlag: ein Feld `deadlineExpected: boolean` an `CanonicalActionEntry` (`packages/shared/src/ontology/norm-ontology.schema.ts:33`), gepflegt als Daten, nicht als Code. **[Builder-Call]** zur genauen Form; **[PO-2]** für die erste Belegung der Liste. Solange die Liste leer ist, liefert Q4 für alle `nicht_bestimmbar` — ehrlich statt geraten.

## 5. Was bewusst nicht im Profil steht

| 29148-Merkmal | Warum nicht in Stufe A |
|---|---|
| eindeutig | Mehrdeutigkeit ist eine Eigenschaft der Lesarten, nicht des Textes. Messbar nur über Mensch-Übereinstimmung (κ) auf einer Stichprobe — gehört in eine Eval, nicht ins Profil. |
| notwendig | Formal: Weglassen ändert die Modellmenge. Braucht eine formalisierte Bedingung — genau der Engpass aus THE-744. Stufe B. |
| machbar | Braucht Wissen über das Unternehmen. Nicht aus dem Normtext ableitbar. |
| korrekt | Braucht ein menschliches Urteil je Anforderung, das es nicht gibt (§3). Ersatz in Stufe A: je Norm der Anteil verworfener Abschnitte (`all_rejected`) mit Jeffreys-Intervall — **ausdrücklich als Abschnitts-Kennzahl** beschriftet, nicht als Korrektheit der einzelnen Anforderung. **[PO-3]** |
| konform | Formvorgabe der Organisation — es gibt keine. |
| Mengen-Merkmale (konsistent, vollständig als Menge, …) | Stufe B. |

## 6. Verhalten

- **Berechnung:** im Chain-Lauf direkt nach Singularitäts-Split und Fristableitung (`requirementChain.service.ts`, nach `:119`). Das Profil wird an der `StakeholderRequirement` gespeichert (`quality`-Feld, additiv, ohne Default — Abwesenheit heißt „nie berechnet", wie bei `gates`).
- **Nachberechnung Altbestand:** ein idempotentes Skript rechnet das Profil für vorhandene Anforderungen nach. Kein LLM-Aufruf. **[Builder-Call]**: Migrationsskript oder Lazy-Berechnung beim Lesen.
- **Anzeige:** im `RequirementsStagePanel` je Anforderung fünf kleine Marken (erfüllt / verletzt / nicht bestimmbar), mit Begründung im Tooltip. Neben dem `RequirementGatesBadge` — klar getrennt beschriftet, damit niemand das Profil für einen Erfüllungsgrad hält (A4).
- **Bestätigen:** **[PO-4]** — Variante (a) Profil ist rein informativ; Variante (b) bei verletztem Q1 oder Q3 fragt der Bestätigen-Dialog einmal nach. Empfehlung (a) für die erste Auslieferung, damit die Messung in §7 nicht durch geänderte Bedienung verfälscht wird.
- **Feature-Flag:** `REQ_QUALITY_PROFILE`, Muster wie `isPipelineReqStageEnabled()`. Aus = keine Berechnung, keine Anzeige.

## 7. Messung und Kill-Kriterium

Stufe A ist mechanisch, aber nicht automatisch nützlich. Darum vorab festgelegt:

- **Frage:** Sagt ein verletztes Merkmal etwas über die spätere menschliche Entscheidung voraus?
- **Messung:** über alle Abschnitte mit menschlicher Entscheidung den Anteil `all_rejected` bei Abschnitten **mit** mindestens einem verletzten Q1–Q3 gegenüber Abschnitten **ohne**. Beide Anteile mit Jeffreys-Intervall.
- **Behalten, wenn** die Intervalle sich nicht überlappen (verletzte Profile gehen öfter verloren) **oder** ein Reviewer in der Rückfrage angibt, das Profil habe die Prüfung verkürzt.
- **Zurückbauen (Anzeige), wenn** nach 30 entschiedenen Abschnitten kein Unterschied sichtbar ist und kein Reviewer es nutzt. Die Tor-Suite bleibt in jedem Fall — sie schützt die Mechanik, nicht die Anzeige.
- **Ehrliche Grenze:** 30 Abschnitte sind wenig. Ein „kein Unterschied" ist dann ein schwaches Ergebnis, kein Beweis der Wirkungslosigkeit — die Spec sagt das in der Auswertung dazu.

## 8. Abgrenzung zu Stufe B (nur Merkposten, kein Auftrag)

Der Konflikt, den das Formelbuch als „geboten gegen verboten" modelliert, kommt im Bestand nicht vor (210 Pflichten, 9 Erlaubnisse, 0 Verbote). Echte Kollisionen sind **Pflicht gegen Pflicht mit unverträglichen Handlungen** — Aufbewahren gegen Löschen, KI-VO Art. 26 Abs. 6 gegen DSGVO Art. 17 Abs. 1. Dafür braucht es:

1. eine **Unverträglichkeits-Relation zwischen kanonischen Handlungen** als Ontologie-Daten (Vorschlag: `excludes: string[]` an `CanonicalActionEntry`, symmetrisch geprüft), z. B. `aufbewahrung-loeschfristen` ⟂ `loeschung-durchfuehren`;
2. eine Überschneidungsprüfung der Bedingungen — die heute Freitext sind (191 verschiedene Werte bei 205 belegten). Das ist der Engpass, an dem THE-744 gescheitert ist (κ 0,573 < 0,70);
3. Vorrangregeln, die es teilweise schon gibt (`DEROGATED_BY`, `PREVAILS_OVER`, Verdrängungs-Kante E6).

Stufe B läuft nach E8: vorregistriert, mit Graph-Abfrage als Pflicht-Baseline, Kill-Kriterium und frischem Gold. Ob die Relation in OWL (`owl:disjointWith`), als SHACL-Shape oder als Feld im bestehenden Zod-Schema lebt, entscheidet dieser Spike — nicht Stufe A.

## 9. Offene Entscheidungen

| ID | Frage | Vorschlag |
|---|---|---|
| **[PO-1]** | Ist ein fehlender Empfänger bzw. eine fehlende Bedingung Verletzung oder Hinweis? | Hinweis |
| **[PO-2]** | Welche kanonischen Handlungen sind fristgebunden (Erstbelegung für Q4)? | Start mit Melde-, Benachrichtigungs- und Löschhandlungen; Liste mit Fachseite abstimmen |
| **[PO-3]** | Soll die Abschnitts-Verwurfsquote als Ersatz für „korrekt" angezeigt werden? | Ja, aber nur auf Norm-Ebene und klar als Abschnitts-Kennzahl beschriftet |
| **[PO-4]** | Profil informativ oder mit Rückfrage beim Bestätigen? | informativ (Messung §7 nicht verfälschen) |
| **[Builder-Call]** | Form von `deadlineExpected`; Migrationsskript vs. Lazy-Berechnung; Name der Tor-Suite (Vorschlag `requirementQuality`) | — |

## 10. Abnahme

- Tor-Suite `requirementQuality` in `jest.gate.config.ts`, grün, mit Umkehrprobe je Merkmal (ein Kandidat, der Q1–Q5 jeweils verletzt, fällt genau an diesem Merkmal durch).
- Für jede Anforderung eines neu abgeleiteten Abschnitts existiert ein Profil; für Altbestand nach Nachberechnung ebenfalls.
- `nicht_bestimmbar` kommt in der Anzeige vor und ist von `erfuellt` unterscheidbar (A3), geprüft im Client-Test.
- Kein LLM-Aufruf im Profilpfad (statischer Scan wie `canonicalKey`, oder Test, der den Modell-Client mockt und Null-Aufrufe zusichert).
- Flag aus ⇒ keine Berechnung, keine Anzeige.

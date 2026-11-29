# RVTM: THE-503 — Die 3D-Szene rendert nur bei Bedarf

**Spec:** Linear THE-503 (Improvement) mit REQs THE-827, THE-828, THE-829, THE-830, THE-831
**Plan:** `docs/superpowers/plans/2026-11-29-the503-perf-pass.md`
**Created:** 2026-11-29
**Last Updated:** 2026-11-29 (blinde Prüfung 37/37 auf 43042f8)

## Pre-Flight

- **Prämisse:** gemessen. 27.11.2026, unveränderte `Scene.tsx` mit dem Self-Model (75 Elemente), 3456 × 2000, Apple M4 Max: 6,2 ms GPU je Bild bei rund 100 Bildern/s im Leerlauf; ohne EffectComposer 2,3 ms; 65 Punktlichter 370 ms. Nicht gemessen: echte App in Produktion (das ist das Kill-Kriterium).
- **PO-Entscheid 27.11.2026:** Option A, die Animationen frieren im Leerlauf ein. Verworfen: B (drosseln), C (Dauer-Animationen streichen), nichts tun.
- **WSJF:** 23/40 = **57,5** (Business Value 3 · Business Risk 3 · Implementation Challenges 3 · Chance of Success 4 · Compliance 0 · Relationship to Requirements 4 · Urgency 3 · Status 3).
- **Ousterhout:** Change Amplification niedrig · Cognitive Load mittel · Unknown Unknowns mittel · Abhängigkeiten mittel · Obscurity mittel. **Watch-Point:** Der Leerlauf-Regler ist der einzige Besitzer der Render-Schleife.
- **Loop-Kontrakt:** Kill = Messziele erreicht, aber der Lüfter heult in der echten App weiter (Stopp, Messung in der echten App); Re-Trigger für den Auflösungs-Teil = der PO lehnt das Bild bei jeder Einstellung ab, die die Kosten halbiert · Budget 3 · Impact (Soll) am 75-Elemente-Fixture bei 3456 × 2000: Leerlauf ≤ 1 Bild/s, in Bewegung ≤ 3 ms GPU je Bild, 600 Elemente mit 64 Hochrisiko ≤ 10 ms, PO-Urteil im echten Browser.

## Traceability Matrix

| ID | Requirement | Plan Task | Files Changed | Verification | Status | Evidence |
|----|-------------|-----------|---------------|--------------|--------|----------|
| R-001 | THE-827: 3 s nach der letzten Eingabe ≤ 1 Bild/s (Vorher rund 100) | Task 10, Task 11 | — | `perf:measure -- table`, Spalte `fps at rest` ≤ 1 (Task 12 Step 1) | PASS | Nachher S2 + Endstand: `fps at rest` 0 in allen vier Zeilen; blinde Prüfung: 0 Bilder in 3 s nach 4 s Ruhe |
| R-002 | THE-827: Mausbewegung, Mausrad, Taste, Klick rendern das nächste Bild sofort | Task 11 | — | Messaufbau `wakeLatency()`: Mausbewegung, Mausrad, Klick, Taste je unter 50 ms bis zum ersten Bild; `awakeFps` > 30 (Task 12); echte App (Task 14 Step 3) | PASS | `wakeLatency` 7–10 ms je Eingabe; blinde Prüfung: echtes Mausereignis erstes Bild nach 1,9 ms, 120 Bilder/s; echte App: 7.488 Draw-Calls in 0,5 s nach Mausbewegung |
| R-003 | THE-827: Eine Store-Änderung rendert sofort, auch ohne Mausbewegung | Task 11 | — | Messaufbau `storeWake()`: Bilder > 30, Auswahl-Skalierung erreicht 1,15 (Task 12 Step 2) | PASS | `storeWake` 179 Bilder, Skalierung 1,15; blinde Prüfung: Auswahl über Store ohne Eingabe → 118 Bilder in 1 s |
| R-004 | THE-827: Eine Kamerafahrt läuft bis zum Ende und hält die Schleife wach | Task 11 | — | Vitest „starting a flight wakes the scene“; Messaufbau `flight()` (Task 12 Step 2) | PASS | Vitest „starting a flight wakes the scene“ grün; `flight` Abstand 0; blinde Prüfung: Fahrt ohne Eingabe bis zum Ziel, 300 Bilder |
| R-005 | THE-827: Genau ein Leerlauf-Regler; keine andere Komponente setzt `frameloop` oder weckt auf eigenem Weg | Task 9, Task 11 | — | `grep` aus Task 11 Step 8: genau drei Zeilen | PASS | grep genau drei Zeilen (SceneIdleGovernor.tsx:79, :129; Scene.tsx:95), von Review und blinder Prüfung bestätigt |
| R-006 | THE-827: Unit-Test des Reglers (wach nach Signal, ruht nach 3 s, bleibt wach bei Signalen) | Task 10 | — | Vitest `idleGovernor.test.ts` (8 Tests, darunter Signale alle 16 ms über 5 s) | PASS | `idleGovernor.test.ts` 8/8 grün |
| R-007 | THE-828: GPU-Zeit je Bild ≤ 3 ms am Fixture (Vorher 6,2 ms) | Task 5, Task 6 | — | `perf:measure -- table`, Zeile `default` (Task 8 Step 1, Task 12 Step 1) | PASS | Endstand mit SMAA `default` 2,22 ms Median aus 3 Läufen (vorher 6,17); ohne SMAA 1,99 ms; blinde Prüfung (vor SMAA) Median 2,2–2,4 ms, einzelne Läufe 4,6–5,9 ms |
| R-008 | THE-828: Gewählte Werte für dpr und Multisampling mit Messung in der Tabelle; Multisampling und Bloom einzeln gemessen | Task 5 | — | `docs/evals/the503/messung.md`, Abschnitt „Auflösung und Multisampling einzeln“ | PASS | messung.md „Auflösung und Multisampling einzeln“: 13 Kombinationen, Regel, Wahl dpr 1,5 / msaa 0, drei Wiederholungen 1,89/1,99/1,95 |
| R-009 | THE-828: Der PO vergleicht Vorher und Nachher im echten Browser an einem Demo-Projekt und nimmt das Bild ab | Task 8 Step 4 (Vorschau), Task 14 Step 4 (bindend) | — | datierte Abnahme des PO | PASS | PO-Abnahme 29.11.2026 im echten Browser am Demo-Projekt (Vorher origin/master 191f074 auf :3000, Nachher Branch auf :3001): erstes Urteil „Kanten zu treppig“ (dpr 1,5 ohne Glättung) → SMAA eingebaut (91fb419) → „Bild abgenommen“ |
| R-010 | THE-828: Lehnt der PO jede Einstellung ab, die die Kosten halbiert, greift das Kill-Kriterium | Task 8 Step 4 | — | Ablauf im Plan; nur bei Ablehnung relevant | N/A | PO lehnte das Bild einmal ab (Kanten); keine MSAA-Option hielt die Schwelle, SMAA hält sie (2,22 ms) — Kill nicht ausgelöst |
| R-011 | THE-829: Zahl der Lichter gleich bei 0 und 64 Hochrisiko-Elementen | Task 7 | — | Messaufbau `frameInfo().lights` in vier Läufen (Task 8 Step 1) | PASS | `lights` 3 in allen Zeilen bei 0, 8 und 64 Hochrisiko (vorher 3/11/67) |
| R-012 | THE-829: 600 Elemente mit 64 Hochrisiko ≤ 10 ms (Vorher 370 ms) | Task 7 | — | `perf:measure -- table`, Zeile `8 copies, 10% high risk` (Task 8, Task 12) | PASS | 600/64 mit SMAA 7,66 ms (vorher 399,65 ms) |
| R-013 | THE-829: 75 Elemente, Unterschied zwischen 0 und 8 Hochrisiko ≤ 0,5 ms (Vorher 1,6 ms) | Task 7 | — | Messaufbau, zwei Läufe (Task 8 Step 1) | PASS | 0 → 8 Hochrisiko mit SMAA 0,07 ms (vorher 1,55 ms) |
| R-014 | THE-829: Ein Hochrisiko-Element ist im Bild sichtbar anders (PO-Urteil) | Task 7 | — | Vitest `riskIndicator.test.ts`; Bilder Vorher/Nachher; PO-Abnahme | PASS | `riskIndicator.test.ts` grün; deckender Ring an allen 13 Hochrisiko-Elementen in der echten App sichtbar; PO-Abnahme 29.11.2026 |
| R-015 | THE-830: Ein Befehl startet den Messaufbau; Self-Model als Fixture, ohne Server und Anmeldung | Task 2, Task 3 | — | `npm --prefix packages/client run perf:measure -- table` druckt die Tabelle mit 75 Elementen (Task 3 Step 8, Task 4 Step 1) | PASS | `perf:measure -- table` aus frischem Klon nach `npm ci`: baut `shared` selbst (43042f8) und druckt 75 Elemente; 0 Anfragen an :4000 (blinde Prüfung 3, S-017) |
| R-016 | THE-830: Je Lauf Bildrate im Leerlauf, GPU-Zeit, CPU-Zeit, Draw-Calls, Lichter; einstellbar Kopien, Anteil Hochrisiko, Pixelverhältnis | Task 2, Task 3 | — | Tabelle aus `perf:measure -- table` und `-- matrix`; Vitest `perfFixture.test.ts` (Task 4, Task 5) | PASS | Tabelle mit allen Spalten; `n`, `risk`, `dpr` wirken (blinde Prüfung) |
| R-017 | THE-830: Keine absoluten Pfade im Repo; `vite build` enthält den Aufbau nicht | Task 3 | — | Task 13 Step 3 (Build und `grep` in `dist`), Task 13 Step 5 (Suche nach `/Us[e]rs/` (Muster, damit die Suche sich nicht selbst findet)) | PASS | `vite build` ohne Messaufbau (grep exit 1); keine absoluten Home-Pfade |
| R-018 | THE-830: Tabelle unter `docs/evals/the503/` mit Vorher-Stand vom 27.11.2026 und Nachher je Slice, Hardware, Fenstergröße | Task 4, Task 8, Task 12 | — | `docs/evals/the503/messung.md` | PASS | `docs/evals/the503/messung.md` mit Vorher 27.11., Nachher S1, S2, Endstand, Hardware, Fenster |
| R-019 | THE-830: Anleitung nennt die Fallen (Seite sichtbar; Resize setzt das Pixelverhältnis zurück) | Task 3 Step 5 | — | `packages/client/perf/README.md`, Abschnitt „Pitfalls“ | PASS | README „Pitfalls“ nennt sichtbare Seite und Resize |
| R-020 | THE-831: Kamerafahrten in beiden Tempi enden am selben Ziel; `flyToStation.test.ts` grün | Task 11 | — | Vitest; Messaufbau `flight()` und `instantFlight()` (Task 12); echte App (Task 14 Step 3) | PASS | `flyToStation.test.ts` 8/8; `flight`/`instantFlight`; echte App: Stationswechsel kinematisch und sofort |
| R-021 | THE-831: Salienz-Übergänge laufen bis zum Endwert | Task 11 | — | Messaufbau `salience()`: Deckkraft 0,18 (Task 12 Step 2) | PASS | `salience` 0,18; blinde Prüfung 0,18 nach 1 s ohne Eingabe |
| R-022 | THE-831: Labels sitzen nach jeder Kamerabewegung am Element | Task 11 | — | Messaufbau `labelSync()`: Abstand < 8 px (Task 12 Step 2) | PASS | `labelSync` 0 px; blinde Prüfung 0,0008 px nach 6 s Ruhe |
| R-023 | THE-831: Nach WebGL-Kontextverlust zeichnet die Szene von selbst neu; Kommentar angepasst | Task 4a (Absturz behoben), Task 11 Step 7 (Wecken, Kommentar) | — | Messaufbau `contextLoss()` (Task 12 Step 2); Kommentar in `Scene.tsx` | PASS | `contextLoss` besteht (vorher Absturz); Kommentar in Scene.tsx angepasst |
| R-024 | THE-831: Verbindungsmodus, Plateau-Ansicht, Activity-Ansicht und X-Ray reagieren ohne Hänger | Task 11 | — | nur echte App lokal (Task 14 Step 3); kein automatischer Beleg | PASS | echte App (Playwright, Demo-Projekt): Verbindungsmodus, X-Ray inkl. Unteransicht, Plateau, Activity-Ansicht reagieren; blinde Prüfung S-031/S-032 |
| R-025 | THE-831: `prefers-reduced-motion` verhält sich wie vorher | — (keine Änderung) | — | `stationTempo.ts` unverändert im Diff; `stationTempo.test.ts` grün (Task 13 Step 5). Kein Browser-Beleg möglich | PASS | journey/ unverändert im Diff; `stationTempo.test.ts` 5/5 |
| C-001 | Zieh-Handler in `NodeObject3D.tsx` unberührt (THE-813, THE-832) | Task 7 | — | Diff der Datei zeigt nur Import, `riskColor` und Ring-Block (Task 13 Step 5) | PASS | Diff NodeObject3D: Import, `riskColor`, Ring-Block; Zieh-Handler unberührt |
| C-002 | Branch ohne Ticketnummer; Commit-Titel nur THE-827 bis THE-831, nie THE-503 | Task 0, alle Commit-Steps | — | `git log --format=%s origin/master..` (Task 13 Step 4) | PASS | `THE-503` in Commit-Titeln: 0; Branch `perf/scene-idle-render` |
| C-003 | Bau im Worktree `<worktree>` auf `origin/master`, eigene `node_modules` | Task 0 | — | `git worktree list`; `readlink node_modules/@thearchitect/shared` | PASS | Worktree `<worktree>` auf origin/master 191f074, eigene node_modules |
| NF-001 | Ganze Client-Suite grün, kein vorher grüner Test rot | Task 13 Step 1 | — | `npx vitest run` in `packages/client` gegen die Ausgangslage aus Task 0 | PASS | 86 Dateien / 773 Tests grün (Ausgangslage 81 / 744) |
| NF-002 | Client-Typen grün, kalt gebaut | Task 13 Step 2 | — | `tsc --noEmit` nach frischem Bau von `shared` | PASS | `tsc` kalt exit 0 |
| IMP-001 | Impact (Ist): Leerlauf ≤ 1 Bild/s, in Bewegung ≤ 3 ms, 600/64 ≤ 10 ms, PO-Urteil im echten Browser (5 Minuten Leerlauf, Lüfter ruhig) | Task 12, „Nach dem Bau“ | — | `messung.md` Abschnitt „Nachher S2“; PO-Urteil nach Deploy | OFFEN | Messziele erreicht (messung.md „Ergebnis“); PO-Urteil im echten Browser nach Deploy steht aus |

## Coverage Summary

- **Total Requirements:** 31
- **Verified (PASS):** 29
- **Failed (FAIL):** 0
- **Pending:** 1 (IMP-001: Impact nach Deploy) · N/A: 1 (R-010)
- **Coverage:** 29/30 = 97 %

## Change Log

| Date | Change | Affected IDs | Author |
|------|--------|-------------|--------|
| 2026-11-29 | Initial RVTM created | R-001..R-025, C-001..C-003, NF-001..NF-002, IMP-001 | Plan phase |
| 2026-11-29 | Plan-Review eingearbeitet: Messung per `perf:measure` (Chromium ohne Fenster), Task 4a behebt den Absturz bei Kontextverlust, Ring als Torus, Regler-Komponente heißt `SceneIdleGovernor.tsx` | R-002, R-015, R-016, R-017, R-023, R-025, C-001 | Plan phase |
| 2026-11-29 | Bau abgeschlossen (Branch perf/scene-idle-render bis 04bd294); Belege aus Task-Reviews, Probe in echter App, blinder Prüfung (36/37; S-011 = fehlende PO-Abnahme) | alle | Orchestrator |
| 2026-11-29 | PO-Urteil „Kanten zu treppig“ → SMAA statt MSAA (91fb419, 9fd6e2f, 568e044); PO-Abnahme „Bild abgenommen“ | R-007, R-009, R-010, R-012, R-013, R-014 | Orchestrator |
| 2026-11-29 | Blinde Prüfung 2 auf 568e044: 36/37, S-017 FAIL (frischer Klon ohne `shared/dist`) → Fix 43042f8. Blinde Prüfung 3 (frisch, alle Szenarien) auf 43042f8: 37/37 PASS | R-015, alle | Orchestrator |

# Stufe B0 — Ergebnis: Prävalenz von Pflichtkonflikten

**Stand:** 2026-12-05 · **Status:** Teil 1 (mechanisch) abgeschlossen · Teil 2 (menschliches Urteil) **vom PO am 05.12. abgelehnt** — damit gibt es **kein Urteil** zu Prävalenz und Polyeder (ADR-0012: ohne Gold-Ausgang keine Aussage). Der Maschinen-Schlüssel bleibt versiegelt und wird nicht als Ersatz-Gold ausgewertet.
**Vorregistrierung:** `docs/evals/2026-12-05-stufe-b0-praevalenz-vorregistrierung.md`, SHA-256 `51727b0865c8e8676d9158e13ff87dfe00fa8055deb0be4473194f24dc69b76e`, eingefroren in Commit `b33c7aa` und gepusht, **bevor** `b0.py` den Pool gelesen hat.

Ein Urteil (Prävalenz / Polyeder) gäbe es erst, wenn alle 62 Paare menschlich beurteilt wären. Dieser Bericht hält fest, was mechanisch feststeht. Der Bogen bleibt liegen; er ist wiederverwendbar, solange niemand den Maschinen-Schlüssel geöffnet hat.

## Teil 1 — Lauf und Kontrollen

| Größe | Wert |
|---|---|
| Durchsuchte Dateien | 55 (alle JSON unter `packages/server/src/evals/golden/**`) |
| Deutsche Artikel im Pool | 283, aus 12 Familien: CRA, Data Act, DORA, DSGVO, eIDAS, ePrivacy, KI-VO, LkSG, MDR, NIS2, PSD2, Normungs-VO |
| Absätze (Einheiten) | 1.186 |
| Absätze je Pol | AUFBEWAHREN 14 · LOESCHEN 23 · OFFENLEGEN 207 · VERTRAULICH 68 |
| **Kandidatenpaare (Baseline)** | **1.063** — AUFBEWAHREN × LOESCHEN 84 · OFFENLEGEN × VERTRAULICH 979 |
| Stichprobe | 30 + 30, Seed 20261205, dazu 2 eingepflanzte Kontrollen = 62 Paare |
| Pipeline-Positivkontrolle (KI-VO 26(6) × DSGVO 17(1) ist Kandidat) | **bestanden im ersten Lauf** — keine Parser-Korrektur nötig |
| Pipeline-Negativkontrolle (DSGVO 32(1) × NIS2 21(1) ist Kandidat?) | **nein** |

**Abweichungen von der Vorregistrierung:** keine.

### Was die Zahlen schon zeigen (berichtet, nicht entscheidend)

1. **Die Pole sind sehr ungleich besetzt.** Aufbewahren und Löschen kommen zusammen in 37 Absätzen vor, Offenlegen in 207. Das Polpaar OFFENLEGEN × VERTRAULICH erzeugt deshalb 92 % der Kandidaten. Eine einfache Abfrage über dieses Polpaar ist vor allem Rauschen; ob darunter echte Konflikte sind, entscheidet erst das Urteil.
2. **Aufbewahren × Löschen ist von einem Gesetzespaar geprägt:** 33 der 84 Kandidaten sind DSGVO × KI-VO, 12 DORA × DSGVO, 12 DSGVO × eIDAS. Das passt zum bekannten Fall aus THE-744.
3. **Ein Viertel der Kandidaten hängt an neun übergroßen Einheiten** (291 von 1.063, in der Stichprobe 13 von 62): sechs Begriffsbestimmungs-Artikel (CRA Art. 3, Data Act Art. 2, DORA Art. 3, DSGVO Art. 4, KI-VO Art. 3, NIS2 Art. 6), deren Nummerierung „1. 2. …" der Absatz-Schnitt nicht trennt, und drei Schlussartikel (DORA Art. 64, KI-VO Art. 113, NIS2 Art. 46), deren `fullText` den Fußnotenblock des ganzen Rechtsakts mitträgt (17.900–20.000 Zeichen). Beides sind keine Pflichten; im Urteil sollten sie als **Np** enden. Für eine spätere Baseline heißt das: Wer die Provision-Typisierung (`provisionKind: definition`) als Filter nutzt, verliert ein Viertel der Fehlalarme ohne jede Geometrie. Der Fußnotenblock in Schlussartikeln ist ein Befund über die Eval-Golds selbst — ob der Live-Korpus ihn auch trägt, ist **nicht geprüft**.

## Teil 2 — Menschliches Urteil (abgelehnt, Material liegt bereit)

- **Bogen:** Bewertungsseite (privat, nur der Eigentümer liest und schreibt die Antworten): https://claude.ai/artifact/1vyhnvAirmahBqKcntSKp9 — gleicher Inhalt wie `docs/evals/stufe-b0/bogen.md` (SHA-256 `9895690f…6732`), nur dass lange Absätze zuerst gekürzt erscheinen und sich aufklappen lassen. Antworten liegen in der Datenbank der Seite (`antworten/P01 … P62`); Rückfall: CSV kopieren nach `docs/evals/stufe-b0/antworten.csv`.
- **Maschinen-Schlüssel:** `docs/evals/stufe-b0/maschinen-schluessel.VERSIEGELT.json`, blind erzeugt (siehe unten). Erst nach der letzten menschlichen Antwort öffnen.
- **Auswertung:** `python3 packages/server/scripts/stufe-b0-praevalenz/auswertung.py docs/evals/stufe-b0 docs/evals/stufe-b0/antworten.csv docs/evals/stufe-b0/maschinen-schluessel.VERSIEGELT.json`

## Prüfsummen

| Datei | SHA-256 |
|---|---|
| `docs/evals/stufe-b0/units.json` (nicht eingecheckt, deterministisch aus `b0.py` + Golds) | `4946f52d65ca2918d7516d3e4c9e6c0a8c609f1c8b28e4360e5afbe01d2a056c` |
| `docs/evals/stufe-b0/candidates.json` | `4c4b53583c41ff9e31c43c5610ceadd8afbde6def698252eda705b984320ec62` |
| `docs/evals/stufe-b0/sheet-key.json` (Schlüssel: Stratum und Kontrollen je Paar — nicht vor dem Urteil öffnen) | `9499eaf89f1ac71a64a9fa8c9ddf0a14732ee414e59d6de61f3b0b628f090d76` |
| `docs/evals/stufe-b0/bogen.md` | `9895690f504862f3789a7c5ca5ccba38f6e8e2387f4b3eecdb64746a6de66732` |
| `pairs.json` der Bewertungsseite | `9fe91c549a7cb195c036c83af57f55c60cb9743e28e12647f95048ba8d916a74` |
| `docs/evals/stufe-b0/maschinen-schluessel.VERSIEGELT.json` (Modell-Agent, blind: las nur `bogen.md`) | `bfdfa226e0bb482fadca9d97df23f9027b8cbbfb6245d0d6e720382206296627` |

# KI-VO 26(6) × DSGVO 17(1) — Lesarten, Kollision, Einfluss, Banzhaf

Ein vollständig formalisierter Fall in Lean 4 (nur Kern, kein Mathlib). Er beweist, was im Daily vom 07.11. und in THE-744 ein Z3-Lauf im Scratchpad gezeigt hat, und ergänzt zwei Maße: **Einfluss** und **Banzhaf**. Sie sagen, welche Auslegungsfrage die Rechtsfolge tatsächlich kippt.

> **Status: kompiliert und geprüft am 05.12.2026** mit Lean 4.12.0 (offizielles Release, `lean-4.12.0-linux.zip`, SHA-256 `3dbc390c…831e`): keine Fehler, keine Warnungen, kein `sorry`, Laufzeit rund 1 s.
>
> - **Axiome:** Die Kernsätze (`einziges_robustes_design`, `keine_eindeutige_folge`, `pseudonym_robust_gdw_J`, `inf_pseudo_J`, `kovarianz_null`) hängen von **keinem** Axiom ab. Nur `alle_vollstaendig` nutzt `propext`, ein Standardaxiom. Kein `native_decide`, also kein Vertrauen in kompilierten Code.
> - **Gegenprobe:** Zwei absichtlich falsche Aussagen (Einfluss von J auf die Rechtsfolge = 1/16; „Löschen ist robust") werden von Lean abgelehnt.
> - **Gegenrechnung:** `pruefe.py` rechnet jede Zahl unabhängig nach (32/32).

## Prüfen

```bash
npm run lean:check           # aus der Repo-Wurzel; ruft check.sh
```

`check.sh` holt Lean in der Version aus `lean-toolchain` als offizielles Release-Archiv. Es prüft die SHA-256 gegen `lean-release.sha256` und legt Lean unter `~/.cache/thearchitect-lean` ab; Ort änderbar mit `LEAN_CACHE`. Ein `lean` im PATH mit passender Version wird bevorzugt. Danach vier Stufen, jede bricht hart ab:

1. **Kompilieren:** keine Fehler und **keine Ausgabe**, also auch keine Warnung und kein `sorry`.
2. **Axiome:** Kein Satz hängt an `sorryAx` oder `Lean.ofReduceBool` (`native_decide`). Erlaubt sind nur `propext`, `Classical.choice` und `Quot.sound`.
3. **Gegenprobe:** Drei absichtlich falsche Aussagen müssen scheitern.
4. **Gegenrechnung:** `pruefe.py` rechnet jede Zahl unabhängig nach.

Mit leerem Cache dauert der Lauf rund 25 s (Download ca. 390 MB, entpackt 1,3 GB), mit Cache rund 2 s. Getestet am 05.12.: grün auf dem echten Beweis, rot bei einem eingeschmuggelten `sorry` (Stufe 1) und bei `native_decide` (Stufe 2).

**Tor im Docker-Build:** Stufe 0 `lean-proof` im `Dockerfile` (Debian, weil Lean glibc braucht) fährt dieselbe Prüfung. Der Builder kopiert ihr Prüf-Log. Ist der Beweis rot, entsteht kein Image und es gibt keinen Deploy. Lean selbst kommt nicht ins Production-Image. Der Download liegt in einer eigenen Schicht und bleibt im Build-Cache, eine Änderung am Beweis fährt nur die Prüfschicht neu. `scripts/deploy-vps.sh` holt `formal/konflikt-lesarten` mit auf den VPS.

**CI:** `.github/workflows/lean.yml` läuft bei Änderungen unter `formal/`. Seit 05.12.2026 laufen die Actions wieder; das Docker-Build bleibt trotzdem das wirksame Tor.

**Öffentliche Kopie:** Das Haupt-Repo ist privat. Damit Außenstehende den Beweis nachprüfen können, liegt er unter [github.com/MaCeeeee/konflikt-lesarten](https://github.com/MaCeeeee/konflikt-lesarten), mit eigener CI und MIT-Lizenz. `KonfliktLesarten.lean`, `check.sh`, `pruefe.py`, `lean-toolchain` und `lean-release.sha256` sind dort **byte-gleich**; nur die README ist für Leser von außen geschrieben. Wer hier etwas am Beweis ändert, spiegelt danach mit `bash formal/konflikt-lesarten/spiegeln.sh <pfad-zur-kopie>`; das Skript kopiert die fünf Dateien und zeigt die SHA-256, die in beiden Repos gleich sein müssen.

## Das Modell

**Vier Auslegungsfragen**, jede eine Lesart-Koordinate:

| | Frage |
|---|---|
| **V** | Greift die Öffnungsklausel in KI-VO 26(6) („sofern … Unionsrecht über den Schutz personenbezogener Daten … nichts anderes bestimmt") zugunsten der DSGVO? |
| **A** | Erfasst DSGVO 17(3)(b) („rechtliche Verpflichtung nach Unionsrecht") die Aufbewahrungspflicht aus 26(6)? |
| **T** | Wenn beide Normen einander weichen (Zirkel): setzt sich die KI-VO durch? |
| **J** | Zählt das Löschen der Zuordnung Pseudonym → Person als Löschung i. S. v. Art. 17? |

**Rechtsfolge** (`folge`): weder V noch A → *Konflikt*; nur V → *löschen*; nur A → *aufbewahren*; beide → Zirkel, T entscheidet.

**Designs:** Klartext aufbewahren · löschen · Pseudonym im Protokoll mit getrennter, löschbarer Zuordnung.

**Zulässige Lesarten:** V und A wahr. Beide Klauseln stehen im Text, sie zu überlesen ist keine Auslegung.

## Was bewiesen wird

| Satz | Aussage |
|---|---|
| `woertlich_kollision` | Überliest man beide Klauseln, kollidieren die Pflichten. |
| `zulaessig_keine_kollision` | Unter jeder zulässigen Lesart bleibt kein ungelöster Konflikt. |
| `zwei_lesarten`, `keine_eindeutige_folge` | Es bleiben genau zwei Rechtsfolgen (aufbewahren / löschen). Keine gilt unter allen zulässigen Lesarten: Der Vorrang ist aus dem Text nicht bestimmbar. |
| `klartext_nicht_robust`, `loeschen_nicht_robust` | Beide naheliegenden Designs scheitern an je einer zulässigen Lesart. |
| `pseudonym_robust_gdw_J` | Die Pseudonym-Trennung hält unter allen zulässigen Lesarten **genau dann**, wenn J gilt. |
| `einziges_robustes_design` | Unter J ist sie das **einzige** robuste Design. Die Juristenfrage schrumpft von „wer gewinnt?" auf „gilt J?". |

## Einfluss und Banzhaf

Einfluss von Merkmal k auf g: Inf_k(g) = Anteil der Lesarten, bei denen Umdrehen von k das Ergebnis von g ändert. Für Ja/Nein-Ergebnisse ist das der Banzhaf-Wert (Formelbuch Band 1, Formel 17). Normiert: β_k = Inf_k / Σ Inf.

**Über alle 16 Lesarten** (jede gleich gewichtet; das ist eine Annahme):

| Ergebnis g | V | A | T | J |
|---|---|---|---|---|
| Rechtsfolge | 3/4 | 3/4 | 1/4 | **0** |
| Kollision | 1/2 | 1/2 | **0** | **0** |
| Pseudonym-Design trägt | 1/8 | 3/8 | 1/8 | **5/8** |
| *Banzhaf normiert, Rechtsfolge* | 3/7 | 3/7 | 1/7 | 0 |
| *Banzhaf normiert, Pseudonym-Design* | 1/10 | 3/10 | 1/10 | 1/2 |

**Nur zulässige Lesarten** (V = A = wahr; gemessen nur T und J, weil Umdrehen von V oder A die Menge verließe):

| Ergebnis g | T | J |
|---|---|---|
| Rechtsfolge | **1** | 0 |
| Kollision | 0 | 0 (Varianz 0) |
| Pseudonym-Design trägt | 1/2 | 1/2 |

**Lesart der Tabellen:**
- Ob es überhaupt kollidiert, entscheiden nur V und A.
- Was zu tun ist, entscheidet unter den zulässigen Lesarten allein T, die eigentliche Vorrangfrage.
- Für das Design ist J die wichtigste Frage, obwohl J die Rechtsfolge gar nicht berührt. Dasselbe Merkmal kann für eine Frage gleichgültig und für die nächste entscheidend sein.

## Warum PCA hier nichts sieht (`randverteilung`, `kovarianz_null`)

Über alle 16 Lesarten ist jedes Merkmal in genau 8 wahr, je zwei gemeinsam in genau 4. Die Kovarianzmatrix ist also ¼·I: isotrop, ohne Hauptachse. PCA findet keine ausgezeichnete Richtung. Der Einfluss dagegen trennt scharf: T hat dieselbe Varianz wie V, aber Einfluss 0 auf die Kollision. **Varianz misst die Streuung der Lesarten, Einfluss misst, ob sie zählt.**

## Annahmen (nicht bewiesen, nicht beweisbar)

1. Die vier Fragen V, A, T, J erfassen die Auslegungsspielräume des Falls. Ein fünfter Spielraum würde Zahlen und Sätze ändern.
2. Die Rechtsfolge-Tabelle `folge` gibt das Zusammenspiel der Normen richtig wieder.
3. **P:** Ein pseudonymisiertes Protokoll erfüllt die Aufbewahrungspflicht aus 26(6).
4. Zulässig sind genau die Lesarten mit V und A (THE-744, Stufe 2).
5. Für die Würfel-Zahlen: alle 16 Lesarten gleich gewichtet.

Das sind Rechtsfragen. Der Beweis sagt: *Wenn* diese Annahmen gelten, dann gelten die Sätze. Ob sie gelten, entscheidet eine juristische Prüfung (THE-656, DoD 4), nicht Lean.

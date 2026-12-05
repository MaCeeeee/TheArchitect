# Stufe B0 — Vorregistrierung: Gibt es genug Pflichtkonflikte, damit sich eine Bedingungs-Geometrie lohnt?

**Datum:** 2026-12-05 · **Art:** Entscheidung (Messung vor Bau) · **Bezug:** ADR-0007 E8, THE-744, THE-626, THE-556, THE-780, Spec `docs/superpowers/specs/2026-12-05-anforderungsqualitaet-profil-design.md` §8
**Eingefroren VOR dem ersten Lauf auf den Daten.** Eingefroren heißt: Diese Datei und die drei Skripte sind im selben Commit, bevor `b0.py` den Pool je gelesen hat. Danach ändert sich hier nichts mehr; Abweichungen stehen im Ergebnisbericht als „Abweichung von der Vorregistrierung".

| Skript | SHA-256 |
|---|---|
| `packages/server/scripts/stufe-b0-praevalenz/b0.py` | `de15f924e10ae43e674dd6e426624a267fd5ed4ec0fafbbcc2a700185487fb85` |
| `packages/server/scripts/stufe-b0-praevalenz/bogen.py` | `b0466902b5193809dd8f5a36e78fec45014a81ceae36a49a7f036f4ffbaf3da4` |
| `packages/server/scripts/stufe-b0-praevalenz/auswertung.py` | `f6d5f2e6af7e6dfcab72d19ae95c2953d468be2e4c043ea38b7c52e19e192551` |

---

## 1. Warum B0 vor allem anderen

Der Vorschlag vom 05.12. war: Bedingungen als Merkmals-Polyeder (Grenze als Halbraum, „ReLU"), Kollision als nichtleerer Schnitt, Homologie des Nervs als Prüfinstrument. Der Pre-Flight hat das umgeschnitten. Bevor irgendeine Geometrie gebaut wird, muss eine billigere Frage beantwortet sein:

> **Gibt es im Korpus überhaupt Pflichtkonflikte in nennenswerter Zahl — und scheitern die Fehlalarme einer einfachen Abfrage an sich ausschließenden Bedingungen (das, was eine Geometrie filtern könnte) oder an etwas anderem?**

Ist die Antwort auf den ersten Teil „nein", hat jede Schicht darüber nichts zu tun. Ist die Antwort auf den zweiten Teil „an etwas anderem", filtert die Geometrie das Falsche.

## 2. Pre-Flight-Befund (Stufen 1–3)

**Stufe 1 — Linear:**

| Ticket | Stand | Was es für B0 heißt |
|---|---|---|
| THE-744 (Done, Option C) | Ausnahme-Slot mit Rechtsgattung **gekillt** (κ 0,573 an 200 frischen Sätzen); Prämisse P1 „Konflikte treten in relevanter Zahl auf" stand dort als **geglaubt** (1 konstruiert, 2 im Eigenbestand) | B0 misst genau dieses P1, das nie gemessen wurde. B0 baut den gekillten Ausnahme-Klassifikator **nicht** nach. Re-Trigger von B (Formex-Struktur oder kalibrierbares Gold) ist nicht erfüllt. |
| THE-626 (Done, teilweise) | Deklaratives Prädikat über Merkmalswerten trägt Schwellen als Datenzeile; ODER, Einheiten und „unbestimmt" fehlen | Die Ausdrucksform für ein Merkmals-Polyeder existiert (`PolicyDraftRule`). Was fehlt, ist der Weg vom Gesetzestext dorthin. |
| THE-556 (Backlog, Entscheidung) | „Sind Art.-2/3-Prädikate strukturiert extrahierbar?" — Lexikon-Parser zuerst, κ-Doppelkodierung | Das wäre B1. Ein eigener B1-Spike wäre ein Duplikat; B1 schließt an THE-556 an. |
| THE-656 (In Progress) | Entschieden B (löschen als Default); „keiner der Streitfälle ist ein Konflikt zwischen zwei Normen" (Daily 07.11.) | Der Eigenbestand liefert **kein** Konfliktgold. B0 muss es aus dem Korpus ziehen. |
| THE-780 (Done) | Mathematik = Prüfinstrument, nicht Weg | B0 ist eine Abfrage plus menschliches Urteil — keine Mathematik. |
| THE-607 (Backlog) | SHACL-Shape-Set v0 | Nicht berührt; wäre der Ort für eine spätere Unverträglichkeits-Shape. |

**Stufe 2 — Code:** Die Unverträglichkeits-Relation lässt sich **nicht** an den kanonischen Handlungen festmachen: `aufbewahrung-loeschfristen` (`norm-ontology.v1.ts`) bündelt Aufbewahren und Löschen in **einer** Handlung, eine Gegenhandlung „aufbewahren" gibt es nicht, ebenso wenig „vertraulich behandeln" gegenüber `vorfall-melden-behoerde`. Unverträglichkeit braucht eine **Polarität** der Handlung am selben Objekt, nicht ein Paar von Katalog-IDs. B0 arbeitet deshalb mit Polen am Text, nicht mit dem Katalog.

**Stufe 3 — Prämissen:**

| Prämisse | Einordnung |
|---|---|
| **P1** Konflikte zwischen Pflichten verschiedener Rechtsakte kommen im Korpus in nennenswerter Zahl vor | **geglaubt** → B0 misst sie |
| **P2** Ein großer Teil der Fehlalarme einer einfachen Abfrage scheitert an sich ausschließenden Bedingungen | **geglaubt** → B0 misst sie |
| **P3** Bedingungen lassen sich in Merkmale zerlegen, κ ≥ 0,70 je Merkmal | geglaubt → **nicht B0**, sondern B1 (THE-556), nur wenn B0 trägt |
| **P4** Homologie des Nervs zeigt etwas, das ein Mensch deuten kann | geglaubt → **nicht B0**, frühestens B2 |

## 3. Offenlegung: Was vorher bekannt ist

- Aus THE-744 und dem Daily vom 07.11.: KI-VO Art. 26 Abs. 6 (Betreiber, Protokolle ≥ 6 Monate, „sofern im geltenden Unionsrecht, insbesondere im Unionsrecht über den Schutz personenbezogener Daten, … nichts anderes bestimmt ist") gegen DSGVO Art. 17 Abs. 1; der Text von 26(6) wurde in dieser Session aus `relations.v5.json` gelesen. Zwei gleichwertige Lesarten.
- Der Pool besteht aus Texten, die in **anderen** Evals schon verwendet wurden (Relationen, Typisierung, Discovery, Reqtrace). Für **diese** Frage (Konflikt ja/nein, Grund) wurde auf ihnen nie gerechnet und nie geurteilt. Außer Art. 26 KI-VO wurde in dieser Session kein Pooltext gelesen; die Pole und Objektklassen sind ohne Blick in den Pool geschrieben.
- Der Rater kennt das Positivkontroll-Paar aus THE-744. Die Positivkontrolle prüft deshalb nur, ob der Bogen verstanden wird, nicht ob blind geurteilt wird.

## 4. Daten und Kandidaten (mechanisch, `b0.py`)

- **Pool:** alle Datensätze mit `fullText` unter `packages/server/src/evals/golden/**`. Nur Deutsch (Quelle mit `-en` fällt raus; sonst entscheidet eine Stoppwort-Zählung). Familie = Quelle ohne `-de`, `ai-act` → `ki-vo`. Je (Familie, Artikel) der längste Text.
- **Einheit:** Absatz, geschnitten an „(1) … (2) …" mit lückenlos steigender Nummer; ohne Marken ist der Artikel eine Einheit.
- **Pole** (Regex, Kleinschreibung, Unicode-Wortgrenzen): AUFBEWAHREN, LOESCHEN, OFFENLEGEN, VERTRAULICH — exakt wie in `b0.py`. Die Sicherheits-Triade „Vertraulichkeit, Integrität, Verfügbarkeit" ist vor dem VERTRAULICH-Test entfernt (Schutzziel, keine Geheimhaltungspflicht).
- **Objektklassen:** PERS (personenbezogene Daten, betroffene Person), LOG (Protokolle, Aufzeichnungen), DOK (Unterlagen, Dokumentation, Verzeichnis, Nachweis), VORF (Vorfall, Verletzung des Schutzes), GEH (Geschäftsgeheimnis, vertrauliche Informationen).
- **Kandidat (die Baseline):** Absatzpaar aus **verschiedenen** Familien, eines am Pol, eines am Gegenpol, mit **mindestens einer gemeinsamen Objektklasse**. Polpaare: AUFBEWAHREN × LOESCHEN, OFFENLEGEN × VERTRAULICH. Keine Prüfung von Adressat, Modalität oder Bedingung — das ist Absicht: Genau das soll das menschliche Urteil sortieren.
- **Bewusste Grenze:** Konflikte **innerhalb** eines Rechtsakts zählen nicht (der Gesetzgeber koordiniert dort meist selbst; DSGVO 17(1) gegen 17(3) ist Ausnahmestruktur). Weitere unverträgliche Polpaare (z. B. Zugang gewähren gegen beschränken) sind nicht dabei — B0 misst eine Untergrenze.

## 5. Stichprobe und Bogen

- Je Polpaar alle Kandidaten, wenn ≤ 30, sonst 30 zufällig (Seed **20261205**).
- Dazu zwei **eingepflanzte Kontrollen**: positiv KI-VO Art. 26 Abs. 6 × DSGVO Art. 17 Abs. 1, negativ DSGVO Art. 32 Abs. 1 × NIS2 Art. 21 Abs. 1 (Harmonisierungspaar, gleiche Handlung). Reihenfolge gemischt, Kontrollen im Bogen nicht gekennzeichnet.
- Der Bogen (`bogen.py`) zeigt nur die beiden Absatztexte und die Fragen — keine Pol- oder Objekttreffer, kein Stratum.
- **Urteilskategorien:** K1 echter Konflikt, im Text nicht aufgelöst · K2 Konflikt, im Text aufgelöst (Vorrang/Öffnungsklausel) · Na Bedingungen schließen sich aus · No verschiedene Objekte · Nd verschiedene Adressaten · Np keine Pflicht des Unternehmens · Nh Handlungen gar nicht unvereinbar · Ns sonstiges · U unklar. Dazu frei: welche Merkmale es entscheiden.
- **Rater:** der PO. Juristische Bestätigung ist für B0 **nicht** nötig: B0 fragt nach Prävalenz und Fehlerursache, nicht nach verbindlicher Auslegung (Gold-Domänengrenze wie THE-656 DoD 4 gilt erst, wenn ein Befund in ein Produkt geht).

## 6. Pipeline-Kontrollen (vor dem Bogen)

- **Positivkontrolle Pipeline:** Das Paar KI-VO 26(6) × DSGVO 17(1) muss unter den Kandidaten sein. Wenn nicht, darf **nur der Parser** (Pool, Absatz-Schnitt, Familien-Normalisierung) korrigiert werden — nie Pole, Objektklassen oder Stichprobe. Höchstens 3 Parser-Hypothesen, sie zählen nicht gegen das Loop-Budget; danach Stopp und Befund.
- **Negativkontrolle Pipeline:** Ob DSGVO 32(1) × NIS2 21(1) Kandidat ist, wird berichtet. Ist es Kandidat, ist das **kein** Stopp — es ist ein Fehlalarm der Baseline, und den soll B0 gerade zählen.
- **Leere Messung ist kein Bestehen:** 0 Kandidaten in einem Stratum wird als Befund berichtet, nicht als „keine Konflikte".

## 7. Urteil (`auswertung.py`)

Gezählt wird nur die Stichprobe ohne Kontrollen. k = Zahl der K1 + K2. N = alle N-Kategorien, na = Zahl der Na.

**Rater-Kontrolle:** Positivkontrolle muss K1 oder K2 sein, Negativkontrolle eine N-Kategorie. Sonst kein Urteil — Fragen klären, neu beurteilen.

| Urteil | Bedingung | Folge |
|---|---|---|
| **Prävalenz TRÄGT** | k ≥ 3 | weiter zu „Polyeder" |
| **Prävalenz RUHT** | k = 2 | Stufe B ruht. Re-Trigger: ein Kunde nennt einen Konflikt, oder der Korpus wächst um ≥ 3 Rechtsakte |
| **Prävalenz KILL** | k ≤ 1 | Stufe B geschlossen. Polyeder, ReLU-Grenzen, Homologie werden **nicht** gebaut |
| **Polyeder TRÄGT** | na ≥ 5 **und** na/N ≥ 0,25 | B1 im Rahmen von THE-556: Merkmalsvokabular aus den `merkmale`-Antworten der Na-Paare, κ je Merkmal ≥ 0,70 auf frischem Gold |
| **Polyeder ZWISCHENZONE** | weder TRÄGT noch KILL | B1 nur für die Merkmale, die in Na-Paaren tatsächlich genannt wurden |
| **Polyeder KILL** | na ≤ 2 **oder** na/N < 0,10 | Geometrie filtert das Falsche; sie wird nicht gebaut |

U zählt nicht als Konflikt (konservativ gegen Stufe B). Berichtet, nicht entscheidend: Anteil K2 an k (Wert einer Vorrang-Schicht — THE-744-Gebiet), Verteilung aller Kategorien, je Stratum die Konfliktquote mit Jeffreys-Intervall und hochgerechnet auf alle Kandidaten.

## 8. Optionen und Folgen (die möglichen Ausgänge, vorab)

| Ausgang | Was er kostet | Was er verbaut oder eröffnet | Rückholbarkeit |
|---|---|---|---|
| **A — Prävalenz trägt, Polyeder trägt** | B1-Messung (Doppelkodierung) im Rahmen von THE-556 | eröffnet Merkmals-Polyeder, später Nerv/Homologie als Prüfinstrument | billig |
| **B — Prävalenz trägt, Polyeder Kill** | kein Bau | Produkt wäre die **Baseline selbst**: Kandidatenliste + menschliche Prüfung. Ist K2 ≥ k/2: Vorrang-Schicht ist der Hebel → Re-Trigger von THE-744 über Formex (THE-685) | billig |
| **C — Prävalenz ruht oder Kill** | kein Bau | Stufe B geschlossen; Stufe A (Qualitätsprofil) bleibt der Ausbau | billig |
| **nichts tun (B0 nicht fahren)** | 0 | Stufe B bliebe auf geglaubten Prämissen; jede Geometrie wäre Bau ohne Beleg | kostenlos — der Fehlbau nicht |

**Wenn A:** *Sofort:* THE-556 um die Na-Merkmale erweitern, κ-Doppelkodierung, Spec B1. *Entblockt:* Polyeder-Schnitt als exakte Prüfung (lineare Arithmetik), Homologie als Prüfinstrument mit Gold-Ausgang. *Neue Pflicht:* Merkmalsvokabular als Ontologie-Daten pflegen.
**Wenn B:** *Sofort:* Befund an E8; Kandidaten-Abfrage als mögliche Prüfliste. *Entfällt:* Polyeder, ReLU, Homologie. *Neue Pflicht:* keine.
**Wenn C:** *Sofort:* Befund schreiben, Stufe B schließen. *Entfällt:* alles aus Stufe B. *Neue Pflicht:* keine. *Re-Trigger:* siehe Tabelle §7.
**Wenn nichts tun:** *Sofort:* nichts. *Entfällt:* die Möglichkeit, Stufe B belegt zu verwerfen. *Neue Pflicht:* keine.

**Zielwirkung:** A ↑G2 (Konflikte vor der Entscheidung sichtbar) · ↓G4 (Vokabularpflege). B ↑G1 (Konflikte belegt statt behauptet), G4 neutral. C ↑G4 (kein Bau), ↓G5 (kein Mathe-Burggraben — wie in E8 bereits bezahlt).

## 9. Maschinen-Schlüssel (nur berichtet)

Nach dem Bogen beurteilt ein Modell-Agent dieselben Paare blind (nur Bogen + Kategorien, ohne Kontrollen-Kennzeichnung, ohne diese Vorregistrierung). Seine Datei wird mit SHA-256 im Ergebnisbericht notiert und **erst nach** Abgabe der menschlichen Antworten geöffnet. κ (Mensch, Maschine) auf vier Klassen (K, Na, N-Rest, U) wird berichtet, **entscheidet nichts** — er ist die erste Zahl für die spätere Frage, ob sich die Sortierung automatisieren ließe (dann mit Attest-Pflicht, THE-605).

## 10. Loop-Kontrakt

- **Budget:** 1 Zyklus. Kein Nachschärfen der Pole nach Sicht der Kandidaten — ein zweiter Zyklus bräuchte eine neue Vorregistrierung und einen neuen Pool.
- **Impact-Soll:** „k Konflikte (davon K2) in n beurteilten Paaren, Konfliktquote je Polpaar mit Intervall, Anteil Na an den Fehlalarmen, Urteil Prävalenz/Polyeder." Nicht „Spike gelaufen".

## 11. Artefakte

- Code: `packages/server/scripts/stufe-b0-praevalenz/` (eingefroren, SHA oben).
- Lauf-Ausgaben, Bogen, Antworten, Maschinen-Schlüssel: `docs/evals/stufe-b0/`.
- Bericht: `docs/evals/2026-12-05-stufe-b0-praevalenz-ergebnis.md`.

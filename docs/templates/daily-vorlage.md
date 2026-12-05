---
date: {{date:YYYY-MM-DD}}
tags: [daily]
status: open
geliefert: false
ziele: []
offene_schleifen: 0
frust_signale: 0
quellen: ""
---
%%
VORLAGE DAILY — Regeln für die Session, die das Daily schreibt (werden in Obsidian nicht angezeigt)

Ablauf
1. Gestriges Daily lesen: Abschnitt „Morgen zuerst" → „Vorgenommen vs. passiert"; offene Schleifen übernehmen.
2. Quellen sammeln: Sitzungsprotokolle, git, PRs, Linear, Memory. Zählung in `quellen` und in die Kopfzeile.
3. Frustrationssignale: Cloud-Sitzungen per Session-Tools sichern (scripts/daily-reflexion/README.md), dann
   `python3 scripts/daily-reflexion/frust_signale.py --md --events <Ordner>` (Tag: `--date JJJJ-MM-TT`).
4. Schreiben, dann Frontmatter-Zahlen setzen (offene_schleifen = Anzahl `- [ ]`, frust_signale = Zeilen der Tabelle).

Beleg-Pflicht
- Jede Aussage hat einen Beleg: Commit-Hash, PR-/Ticket-Nummer, Sitzung + Uhrzeit oder Messwert.
- Ohne Beleg: weglassen oder unter „Quellen & Lücken" nennen. Selbst Berichtetes als _(selbst berichtet)_ markieren.

Offene Schleifen (Task-Syntax, damit Dataview sie findet)
- Neu:          - [ ] Was offen ist [seit:: JJJJ-MM-TT] [beleg:: PR #123] [ziel:: Z1]
- Übernommen:   im GESTRIGEN Daily auf - [>] setzen, hier mit UNVERÄNDERTEM `seit` neu eintragen.
- Erledigt:     - [x] nur mit Beleg (Merge, Ticket-Status, eigene Antwort). Sonst offen lassen.
- Verworfen:    - [-] … [grund:: …]  — bewusst streichen ist erlaubt und erwünscht.
- Unklar:       offen lassen und [status:: unklar] ergänzen.

Missionsziele
- Kürzel Z1–Z3 aus der Notiz [[Missionsziele]]. Fehlt sie oder ist sie älter als 30 Tage: Bezug als _Annahme_ markieren.

Frustrationssignale
- Nur aus MEINEN Nachrichten an Claude. Es sind Signale, keine Diagnose — keine Deutung meiner Stimmung.
- „Auslöser" sachlich: Was hat Claude getan oder unterlassen? (z. B. ohne Rückfrage gepusht, Kontext ignoriert)
- „Wie ich reagiert habe": präzisiert · Kontext nachgereicht · Aufgabe zerlegt · abgebrochen und neu begonnen ·
  selbst übernommen · Regel festgehalten · nichts (weitergemacht).
- „Wirkung" aus der Skript-Spalte „Danach": ruhig / weitere Signale / Sitzung endete.
- Wiederholt sich ein Auslöser an 2+ Tagen: Regel für CLAUDE.md oder Memory VORSCHLAGEN, nicht selbst eintragen.
- Keine Signale: Abschnitt bleibt mit „Keine Signale (n Sitzungen)" stehen — eine Null ist auch ein Befund.
%%

# {{date:YYYY-MM-DD}} — <Titel: die Pointe des Tages in einem Satz>

_Quellen: <n> Sitzungen · <n> Commits · <n> PRs · <n> Tickets · Lücken: <keine | siehe unten>_

## ↩︎ Vorgenommen vs. passiert

| Vorgenommen (gestern „Morgen zuerst") | Passiert | Warum abgewichen |
|---|---|---|
| | ✅ / ⏸ / ❌ | _Abweichen ist kein Fehler, wenn der Umweg begründet ist._ |

## Die Geschichte in drei Sätzen

<Drei Sätze: Ausgangspunkt, Wendung, Ergebnis.>

---

## 🆕 Feature & Fähigkeit

1. **<Was jetzt geht>** `[Z1]` — <ein, zwei Sätze> (Beleg: <PR/Commit/Ticket>)

## 📌 Learnings heute

1. **<Erkenntnis als Satz>** — <warum, woran gemessen> (Beleg: …)

## 😤 Frustrationssignale & mein Umgang

| Zeit | Signal | Auslöser (sachlich) | Wie ich reagiert habe | Wirkung | Beleg |
|---|---|---|---|---|---|
| | | | | | Sitzung <id>, „<Zitat ≤ 15 Wörter>" |

**Muster heute:** <ein Satz, z. B. „Beide Signale nach Aktionen ohne Rückfrage" — oder „keines erkennbar">
**Was mir geholfen hat:** <welche Reaktion den Fluss wiederhergestellt hat>
**Regel-Vorschlag:** <nur wenn ein Auslöser sich wiederholt; sonst weglassen>

---

## <Freie Abschnitte: Ablauf des Tages, Tabellen, Messungen>

---

## 🔁 Offene Schleifen

- [ ] <Was offen ist> [seit:: {{date:YYYY-MM-DD}}] [beleg:: <PR/Ticket>] [ziel:: Z1]

## 🔜 Morgen zuerst

1. <höchstens drei Punkte, der wichtigste zuerst>

## Quellen & Lücken

- <z. B. „Cloud-Sitzungen nur über Commits belegt", „Testzahlen nicht selbst nachgerechnet">

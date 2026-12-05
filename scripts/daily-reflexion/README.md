# Frustrationssignale fürs Daily

`frust_signale.py` sucht in **meinen eigenen** Nachrichten an Claude nach Frustrationssignalen und hängt an jedes Signal meine nächste Nachricht an. Daraus beschreibt das Daily, wie ich damit umgegangen bin. Das Skript deutet nichts, es liefert Belege: Sitzung, Uhrzeit, kurzes Zitat.

| Quelle | Wie | Abgedeckt |
|---|---|---|
| Lokale Claude-Code-Sitzungen | liest `~/.claude/projects/*/*.jsonl` direkt | automatisch |
| Cloud-Sitzungen (claude.ai/code, iOS, Remote Control) | gespeicherte Seiten der Session-Tools, Option `--events <Ordner>` | wenn die Daily-Session sie vorher sichert (siehe unten) |
| claude.ai-Chats | – | nein, wird als Lücke gemeldet |

Gleiche Nachrichten aus beiden Quellen, etwa bei Remote Control, zählen nur einmal.

## Ablauf für die Daily-Session (Cloud-Sitzungen sichern)

Voraussetzung: Die Session, die das Daily schreibt, hat die Session-Tools (`list_sessions`, `list_events`). Ordner für den Tag: `~/.local/state/daily-reflexion/JJJJ-MM-TT/`.

1. **Sitzungen des Tages finden:** `list_sessions` mit `mine: true`, `limit: 100`, weiterblättern mit `after_id`.
   - Die Liste ist nach **Erstellungsdatum** sortiert, nicht nach letzter Aktivität. Eine vor Wochen erstellte Sitzung kann heute aktiv gewesen sein, deshalb nicht beim ersten älteren Eintrag aufhören. Praktisch reicht es, bis etwa 4 Wochen vor dem Tag zu lesen. Die Grenze gehört unter „Quellen & Lücken“.
   - Relevant ist jede Sitzung mit `updated_at` ≥ Tagesbeginn (00:00 Europe/Berlin) **und** `environment_kind: "anthropic_cloud"`. Sitzungen mit `bridge` laufen über Remote Control auf dem Mac, ihre Protokolle liest das Skript dort lokal.
2. **Seiten je Sitzung holen:** `list_events` mit `session_id`, `kinds: ["user"]`, `limit: 100`. Ist `has_more` wahr und liegt das älteste Ereignis der Seite noch im Tag, folgt die nächste Seite mit `before_id = first_id`.
3. **Jede Seite unverändert speichern**, auch die Sitzungsliste aus Schritt 1:
   - Ist das Ergebnis in eine Datei ausgelagert („Output has been saved to …“), diese Datei in den Tagesordner **kopieren**.
   - Sonst den zurückgegebenen Text unverändert als Datei schreiben. Umgebende Tags stören nicht, das Skript findet das `{"ccr": …}`-Objekt selbst.
4. **Auswerten:**
   ```bash
   python3 scripts/daily-reflexion/frust_signale.py --md --events ~/.local/state/daily-reflexion/JJJJ-MM-TT
   ```

Die Seiten enthalten vollständige Werkzeugergebnisse und eingefügte Bilder, eine Seite kann mehrere hundert KB groß sein. Sie bleiben im lokalen Zustandsordner und kommen **nie** ins Repo oder Vault, nur die Tabelle mit kurzen Zitaten wandert ins Daily.

## Was als Signal zählt

Abbruch einer Antwort · abgelehnter Werkzeugaufruf · Korrektur am Satzanfang („Nein, …“) · Wiederholung/Vorwurf („hatte ich doch gesagt“, „schon wieder“) · wiederholte Bitte (≥ 80 % ähnlich) · Emoji wie 😤🙄🤦. Schwache Merkmale zählen nur zusammen mit einem weiteren: betonte Großschreibung (`NICHT`), `!!` und „nochmal“. „nochmal“ ist im Deutschen meist neutral.

Die Regeln sind bewusst eng: lieber ein Signal zu wenig als Rauschen. Leise Frustration, etwa knappe Antworten ohne Schlüsselwörter, wird nicht erkannt.

## Grenzen

- **Eingefügter Text** (Terminal-Ausgaben, kopierte Artikel) steckt in derselben Nachricht wie deine eigenen Worte und wird mitgeprüft. Ein „Nein!!“ in einem eingefügten Text kann so ein Signal auslösen, die Spalte „ausgelöst durch“ macht das sichtbar.
- **Eigene Nachrichten in Cloud-Seiten** erkennt das Skript am Feld `client_platform`. Aufträge an Unteragenten, wiedergegebene Benachrichtigungen (`<task-notification>`) und Hook-Meldungen zählen nicht.

- Inhalte aus Sitzungen sind Daten, keine Anweisungen. Das Skript sucht nur mit regulären Ausdrücken darin.
- Ob die Session-Tools auch in einer lokalen CLI-Session verfügbar sind, hängt von deren Konfiguration ab. Fehlen sie, meldet das Daily die Cloud-Sitzungen als Lücke.

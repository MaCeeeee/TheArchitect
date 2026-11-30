# Runbook: Betroffenenanfragen (Auskunft und Export, Art. 15/20 DSGVO)

**Zweck:** Ablauf für Anfragen nach Auskunft oder Datenexport, die per E-Mail an
**privacy@thearchitect.site** kommen (so in der Datenschutzerklärung zugesagt).
Wer ein Konto hat und sich anmelden kann, braucht diesen Weg nicht: Unter
**Settings → Account → Your Data → „Download my data“** gibt es dieselbe Datei.

**Linear:** THE-857 · **Code:** `packages/server/src/services/subjectExport.service.ts`
(ein Kern für App und Skript), `packages/server/src/scripts/dsr-export.ts`

> Dieses Repo ist öffentlich. **Hier stehen nie Namen, Adressen oder Inhalte
> einzelner Anfragen.** Das Anfragen-Protokoll liegt im Postfach (Ordner „DSR“).

---

## Frist

**Ein Monat ab Eingang** (Art. 12 Abs. 3). Verlängerung um bis zu zwei weitere
Monate nur bei komplexen oder vielen Anfragen, und nur, wenn die Person
**innerhalb des ersten Monats** davon erfährt, mit Begründung. Die Auskunft ist
kostenlos (Art. 12 Abs. 5, Art. 15 Abs. 3).

## Ablauf

1. **Eingang notieren:** Im Postfach-Ordner „DSR“ festhalten: Datum des Eingangs,
   Frist (Eingang + 1 Monat), Art der Anfrage.
2. **Art bestimmen:**
   - Auskunft (Art. 15) oder Export (Art. 20): weiter mit diesem Runbook.
   - Löschung (Art. 17): Die Person kann ihr Konto unter Settings → Account →
     Delete Account selbst löschen. Achtung: Die Löschung ist heute unvollständig
     (THE-536, Entscheidung THE-656). Das darf in der Antwort nicht als
     vollständig dargestellt werden.
   - Berichtigung (Art. 16): Profilangaben kann die Person selbst ändern
     (Settings → Profile). Alles andere einzeln prüfen.
3. **Identität prüfen (PO-Entscheidung 29.11.2026):** Die Datei geht
   **ausschließlich an die E-Mail-Adresse des Kontos**.
   - Absender = Konto-Adresse: weiter mit Schritt 4.
   - Absender ≠ Konto-Adresse: **keine Daten schicken.** Standardantwort:
     „Bitte schreiben Sie uns von der E-Mail-Adresse, mit der Sie registriert sind,
     oder laden Sie Ihre Daten in der App unter Settings → Account selbst
     herunter.“ Dabei **nicht** verraten, ob unter einer Adresse ein Konto
     existiert.
4. **Export erzeugen** (Prod, vom Mac aus). `PERSON@EXAMPLE.COM` durch die
   Konto-Adresse ersetzen:

   ```bash
   ssh root@76.13.150.49 'docker exec thearchitect-app node packages/server/dist/scripts/dsr-export.js --email "PERSON@EXAMPLE.COM" --out /tmp/dsr.json 1>&2 && docker exec thearchitect-app sh -c "cat /tmp/dsr.json; rm -f /tmp/dsr.json"' > dsr-export.json
   ```

   - Die Statusmeldungen erscheinen im Terminal, die Daten landen nur in
     `dsr-export.json`. Die Datei im Container wird sofort gelöscht.
   - Meldet das Skript **„Kein Konto mit dieser Adresse“**: Antwort „Zu dieser
     Adresse haben wir keine Kontodaten gespeichert.“ Vorher die Warteliste von
     Hand prüfen. Sie ist im Export nicht erfasst (THE-537).
   - Meldet es **„Redis nicht erreichbar“**: Die Sitzungen fehlen in der Datei.
     Später erneut erzeugen.
5. **Prüfen:** In `dsr-export.json` müssen `meta.subject.email` und die
   Konto-Adresse übereinstimmen. `meta.counts` zeigt, was enthalten ist.
6. **Antworten:** An die Konto-Adresse, mit der Datei als Anhang. Begleittext:
   Umfang und Ausnahmen stehen in der Datei unter `meta.scope` und
   `meta.omitted`. Zwecke, Empfänger, Speicherdauer und Rechte stehen in der
   Datenschutzerklärung (https://thearchitect.site/privacy).
7. **Aufräumen und protokollieren:** `dsr-export.json` lokal löschen. Im Ordner
   „DSR“ das Antwortdatum vermerken. Der Abruf steht zusätzlich im Audit-Log der
   Person (`dsr.export.admin`) und erscheint damit in jeder späteren Auskunft.

## Was der Export enthält und was nicht

| Enthalten | Nicht enthalten |
| -- | -- |
| Konto (Profil, Einstellungen, verknüpfte Logins) | Passwort-Hash, MFA-Secret, Tokens, Zugangsdaten: Sicherheitsgeheimnisse, keine Auskunftsdaten |
| Sitzungen (Gerät, IP, zuletzt aktiv) | Architektur-Inhalte der Projekte (Elemente, Verbindungen, Versions-Snapshots), auf Anfrage gesondert |
| Jeder Datensatz mit Verweis auf die Person (26 Sammlungen, auch Audit-Log) | Daten anderer Nutzer in Projekten, an denen die Person nur mitarbeitet |
| Eigene Projekte als Metadaten inkl. Stakeholder | Warteliste (THE-537) |

Kommt eine neue Sammlung mit Nutzerbezug dazu, wird der Test
`subjectExport.coverage.test.ts` rot, bis sie im Export steht.

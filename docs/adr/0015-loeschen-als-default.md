# ADR-0015: Löschen ist der Normalfall, Ausnahmen stehen in einer Tabelle

- **Status:** Accepted, fachlich noch nicht abgezeichnet (2026-11-30, Matthias Ganzmann). Die Grundsatzentscheidung und drei Einzelentscheidungen hat der PO am 30.11. getroffen. Jede Zeile der Tabelle bleibt `proposed`, bis eine fachlich qualifizierte Person sie abzeichnet.
- **Datum:** 2026-11-30
- **Entscheidet:** THE-656
- **Baut darauf:** THE-536 (Lösch-Kaskade), THE-655 (geteilte Snapshots), THE-537 (Warteliste), THE-855 (Verzeichnis der Verarbeitungstätigkeiten)
- **Tabelle:** `packages/server/src/compliance/retention-classes.v1.json` · Form: `retentionClasses.ts` · Wächter: `__tests__/retentionClasses.test.ts`

## Kontext

Die Löschpfade waren unvollständig. `DELETE /api/settings/account` löscht nur `User` und `ApiKey`; Projekte, Stakeholder, Zugangsdaten und Sitzungen überleben. Ob eine Datenklasse gelöscht, anonymisiert oder aufbewahrt werden muss, war nirgends festgelegt. Eine Kaskade, die zu viel löscht, zerstört den Nachweis nach Art. 5 Abs. 2 DSGVO. Eine, die zu wenig löscht, verletzt Art. 17.

Die Bestandsaufnahme vom 30.11. (aus dem Code abgeleitet) ergab:

- **8 Speicher, nicht 6.** Es sind MongoDB, Neo4j, Qdrant, Redis, Arbeitsspeicher und MinIO. Dazu kommen **NocoDB** (Warteliste) und die **Hostinger-Backups**, außerdem die Auftragsverarbeiter (Resend, Anthropic, OpenAI).
- **MongoDB:** 43 Sammlungen, davon 28 mit Nutzerbezug und 37 mit Projektbezug. Nur 2 haben eine Ablaufzeit (TTL).
- **Kopierte Klarnamen** stehen neben Nutzer-IDs: `ApprovalRequest.requesterName/approverName` und `Template.authorName`. Wer nur die ID ersetzt, lässt den Namen stehen.
- **Qdrant-Vektoren** tragen den Elementnamen im Payload und sind damit personenbezogen.
- **MinIO:** Laut Code schreibt nichts hinein.

## Entscheidung

**Option B — Löschen ist der Normalfall, mit dokumentierten Ausnahmen.** Jede Datenklasse aller Speicher steht in einer Tabelle, die **Konfiguration** ist, nicht Code. Für die Auslöser *Kontolöschung* und *Projektlöschung* legt sie fest, was mit der Klasse passiert:

| Aktion | Bedeutung |
| -- | -- |
| `delete` | vollständig entfernen |
| `anonymize` | Personenbezug ersetzen, Inhalt bleibt |
| `retain` | bewusst aufbewahren, nur mit Rechtsgrundlage und Frist |
| `block` | den Auslöser verweigern, bis eine Bedingung erfüllt ist |
| `via_project` | wird mit dem Projekt gelöscht |
| `expires` | läuft über eine Ablaufzeit (TTL) ohnehin ab |
| `none` | nicht betroffen |

Die Kaskade (THE-536) liest die Tabelle. Sie ist keine handgepflegte Liste.

**Einzelentscheidungen (PO, 30.11.2026):**

1. **Audit-Log:** Die Einträge werden pseudonymisiert, nicht gelöscht.
   - Die Nutzer-ID wird durch ein HMAC-Pseudonym ersetzt.
   - Die IP wird gekürzt (IPv4 auf /24, IPv6 auf /48).
   - Der User-Agent wird entfernt, ebenso Name und E-Mail der Person aus `before`/`after`.
   - Jeder Eintrag läuft **12 Monate nach dem Ereignis** ab.
   - Rechtsgrundlage: Art. 6 Abs. 1 lit. f i. V. m. Art. 5 Abs. 2.
2. **Eigene Projekte, in denen andere mitarbeiten:**
   - Die Kontolöschung wird **blockiert**, bis das Projekt übertragen ist oder die Person allein darin ist.
   - Projekte ohne weitere Mitglieder werden mitgelöscht.
   - In fremden Projekten wird die Mitgliedschaft entfernt, und Verweise auf die Person werden anonymisiert.
3. **Warteliste:** Ein Eintrag wird auf Wunsch sofort gelöscht, sonst automatisch **12 Monate nach dem Eintrag**. Rechtsgrundlage ist die Einwilligung.

**Vorarbeit (THE-744, Solver-Spike):**
- Kein Streitfall ist ein Konflikt zweier Normen.
- Beim **Audit-Log** hängt alles an der Frage, ob Art. 17 Abs. 3 lit. e (Rechtsansprüche) oder Art. 5 Abs. 2 eine Aufbewahrung trägt. Der Wortlaut enthält keinen Aufbewahrungsbefehl, deshalb ist das die Frage an den Juristen.
- Robust unter beiden Lesarten war Pseudonymisierung mit einer getrennten, löschbaren Zuordnung. Hier ist das der `PSEUDONYM_KEY`.
- Beim **Ops-Register** ist es eine Designfrage, keine Rechtsfrage.
- Bei den **Vektoren** hängt es allein an „personenbezogen?“. Aus dem Code: Der Payload trägt den Elementnamen, deshalb werden sie vorsorglich als personenbezogen behandelt. Die rechtliche Einordnung bestätigt der Jurist.

**Abgeleitet, nicht eigens entschieden:** Das Ops-Register (`RegisterEntry`, WORM) wird wie das Audit-Log behandelt. Die Frist für Backups (P1M ab Löschung) ist eine Annahme. Beides steht in der Tabelle als eigens zu prüfen.

**Was B nicht löst:** Versehentliche Projektlöschungen bleiben ohne Rückweg. Am 17.11.2026 wurden in Prod drei Projekte in 32 Minuten gelöscht, mindestens eines davon versehentlich. Ein Papierkorb nur für Projekte (C, additiv auf B) wäre die Antwort darauf. Das ist eine eigene, kleinere Entscheidung.

## Verworfen

- **A — vollständig löschen, Audit pseudonymisiert:** Verworfen, weil bei einem Sicherheitsvorfall die Spur fehlt und der Bestand teuer und kaum rückholbar migriert werden müsste. *Kommt zurück,* wenn eine Prüfung die Aufbewahrung des Audit-Logs nicht trägt. Die Tabelle lässt sich dann auf `delete` umstellen.
- **C — vorläufiges Löschen mit Frist:** Verworfen, weil ein zusätzlicher Zustand in über 40 Sammlungen jede Abfrage zur Fehlerquelle macht. *Kommt zurück,* wenn Kunden ein Wiederherstellungsfenster verlangen. C lässt sich additiv auf B setzen, ohne B zu revidieren.
- **D — nichts tun:** Verworfen, weil es Art. 17 verletzt, die Danger Zone etwas Falsches verspricht und jeden Enterprise-Datenschutz-Fragebogen blockiert.

## Preis

- Die Tabelle muss gepflegt werden. Dagegen schützt ein Wächter-Test, der rot wird, sobald ein Mongo-Modell fehlt, eine Nutzer-Referenz unbehandelt ist oder ein kopierter Klarname nicht mit anonymisiert wird.
- Eine fachlich qualifizierte Person muss die Tabelle bei jeder Erweiterung abzeichnen.
- Die Kaskade wird aufwendiger als „alles weg“: Pseudonymisieren, Blockieren und Übertragen müssen gebaut werden. Eine Übertragungsfunktion gibt es heute nicht.
- Für die Pseudonyme wird ein `PSEUDONYM_KEY` nötig.
- Backups machen jede Löschung erst mit der Rotation endgültig. Nach einer Wiederherstellung müssen frühere Löschungen erneut angewendet werden. Dafür braucht es ein Lösch-Register mit pseudonymen IDs.

## Zielwirkung

- ↑ **G6:** Art. 17 und die Rechenschaftspflicht gelten nebeneinander.
- ↑ **G3:** Datenschutz-Fragebögen werden bestehbar. Das Verzeichnis der Verarbeitungstätigkeiten (THE-855) fällt als Nebenprodukt ab.
- leicht ↓ **G4:** Pflege der Tabelle und der Wächter-Test.

## Kontrollen

- **Positiv:** Stakeholder (namentlich benannte Dritte) werden mit dem Projekt gelöscht, im Dokument, als Graph-Element, als Vektor und als geteilter Snapshot.
- **Negativ:** Audit-Einträge überleben, pseudonymisiert, befristet und mit Rechtsgrundlage.

Beide sind heute auf Ebene der Tabelle getestet. Den Beweis zur Laufzeit („in keinem Speicher mehr auffindbar“ bzw. „in minimaler Form vorhanden“) liefert die Kaskade in THE-536.

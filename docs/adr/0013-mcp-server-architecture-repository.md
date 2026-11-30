# ADR-0013: MCP-Server — das Architektur-Repository als geprüfte Wissensquelle für fremde KI-Clients

- **Status:** Proposed — gegrillt 2026-11-30 (Matthias Ganzmann, 12 Fragen einzeln entschieden); **Bau erst beim Auslöser** (siehe E0)
- **Datum:** 2026-11-20 (Entwurf) · 2026-11-30 (Grill)
- **Entscheider:** Matthias Ganzmann (Enterprise Architect), im Grill-Verfahren
- **Normbezug:** [Model Context Protocol, Spezifikation](https://modelcontextprotocol.io/specification) (Transport „Streamable HTTP", Authorization, Tool-Annotations `readOnlyHint`/`destructiveHint`)
- **Baut auf:** Bewertung von [`gogoymh/auto-ontology-mcp`](https://github.com/gogoymh/auto-ontology-mcp) (2026-11-14, nur README gelesen, Code nicht geprüft) · ADR-0004 (Norm-Ontologie als versionierte Referenzdaten) · ADR-0010 (Metamodell = ArchiMate + Spezialisierung) · **ADR-0012 (Konfidenz nur mit Gold-Ausgang** — beschrieben in `docs/daily-2026-09-20.md`; die ADR-Datei liegt auf diesem Branch nicht vor) · `packages/shared/src/constants/archimate-rules.ts` · `packages/server/src/middleware/{auth,rbac,projectAccess,audit,rateLimit}.middleware.ts`
- **Ticket:** — (wird erst beim Auslöser angelegt)
- **Nummer:** ursprünglich als ADR-0012 entworfen; umnummeriert, weil 0012 bereits an „Konfidenz nur mit Gold-Ausgang" vergeben ist

## Kontext

Kunden-Architekten arbeiten zunehmend in fremden KI-Clients (Claude, ChatGPT, Copilot, Cursor). Fragen
wie „Welche Anwendungen hängen am Kundenstamm?" oder „Welche Normen gelten für dieses Projekt?"
beantwortet dort heute ein Modell **ohne** Zugriff auf unser Repository — es rät aus dem Gespräch.
Unser eigener Copilot (`POST /:projectId/ai/chat`) erreicht nur Nutzer, die in TheArchitect sitzen.

Was wir haben, ist genau das, was einem fremden Modell fehlt: ein **typisiertes** Modell (ArchiMate +
Spezialisierung, ADR-0010), deterministische Regeln (`isValidRelationship`, `getValidRelationships`),
eine versionierte Norm-Ontologie (`ontologyVersion`, ADR-0004) und Provenance mit Zertifizierung
(`Provenance = 'user' | 'import' | 'ai_generated' | 'mcp_discovered'`). Ein MCP-Server macht diese
Prüfbarkeit für fremde Modelle nutzbar.

**Befund aus `auto-ontology-mcp`** (2026-11-14): Das Projekt zeigt ein übertragbares Muster —
*das Modell macht die Sprachschritte, der Server alles Prüfbare* (Antwortbarkeit vorab prüfen,
Abfragen gegen die Ontologie validieren, „nicht abgedeckt" ausdrücklich sagen). Es ist selbst aber
**nicht** einsetzbar: Python + SQLite, Einzelplatz, kein RBAC, Datenbank-Passwörter im Klartext,
nur relationale Quellen. Wir übernehmen das Muster, nicht den Code.

**Bestandsaufnahme im Code** (2026-11-20):
- Kein MCP-Server, keine Abhängigkeit auf `@modelcontextprotocol/sdk`.
- API-Keys existieren bereits: `ta_`-Präfix, SHA-256, `permissions[]` als Scope
  (`auth.middleware.ts`), `rbac.middleware.ts` kennt eine `READ_PERMISSIONS`-Menge.
- Neo4j-Abfragen sind durchgängig über `projectId` gescoped (`MATCH (e:ArchitectureElement {projectId: $projectId})`).
- Der Provenance-Wert `mcp_discovered` wird in `certification.routes.ts` **gezählt, aber nirgends gesetzt**.

**Bedarfslage, offen benannt:** Es gibt **keine Kundenstimme** für diese Fähigkeit, und sie liegt
außerhalb der Korridore vom 2026-09-20 (WIP=2). Deshalb ist dieser ADR ein geparktes Zielbild mit
Auslöser (E0), kein Bau-Auftrag.

## Grill-Protokoll (2026-11-30)

| # | Frage | Entscheid |
|---|---|---|
| 0 | Nummer | **ADR-0013** — 0012 ist vergeben |
| 1 | Status ohne Kundenstimme | **Proposed + Auslöser**, kein Bau-Ticket |
| 2 | Konfidenz nach außen (ADR-0012) | **Zahl nur mit Kalibrierstatus**, Klasse B/C nie |
| 3 | Auslöser | **Eigenbedarf** — „wenn ich es brauche" |
| 4 | Ort (E1) | **In-Process, zustandslos**, Feature-Flag |
| 5 | Auth (E4) | **`ta_`-Key in v1, OAuth 2.1 in v2** |
| 6 | `check_answerable` | **Lexikalisch** wie `auto-ontology-mcp` |
| 7 | E2 / E3 / E8 unverändert? | nur **E8** bestätigt; E2 und E3 nachgegrillt (10, 11) |
| 8 | Opt-in (E5) | **Projekt-Owner** schaltet frei |
| 9 | Kill-Kriterium für `check_answerable` | **Ja, mit Rückfall** auf Typ-Abdeckung |
| 10 | Schreiben (E2) | **Direkt schreiben für Owner-Keys**, ohne Queue |
| 11 | Cypher (E3) | **Typisiert + Cypher-Notausgang** nur auf Ein-Mandanten-Instanz |

## Entscheidungen

**E0 — Geparkt bis Eigenbedarf.** Ein Bau-Ticket entsteht erst, wenn der Entscheider den Server
für die eigene Arbeit braucht. Erster Nutzer ist damit der Entscheider selbst — voraussichtlich aus
Claude Code, das eigene Header setzen kann (relevant für E4). **Ehrliche Grenze:** Eigenbedarf ist
kein Marktbeleg. Ob Kunden das wollen, beantwortet dieser Auslöser nicht.

**E1 — Eigener MCP-Server in TypeScript, im bestehenden Express-Server, zustandslos.** Ein Router
unter `/api/mcp` mit Transport „Streamable HTTP" (offizielles TypeScript-SDK) **ohne Server-Sessions**,
abschaltbar per Feature-Flag. Die Tools sind **dünne Adapter auf bestehende Services** — keine zweite
Fachlogik. Begründung: Authentifizierung, Projekt-Zugriff, RBAC, Audit und Rate-Limit existieren als
Middleware und gelten damit per Konstruktion auch für MCP. Ohne Sessions bleibt kein Zustand im
Prozess hängen.

**E2 — Lesen für alle freigeschalteten Keys, direktes Schreiben für Owner-Keys.** Lese-Tools tragen
`readOnlyHint: true`. Schreib-Tools (`create_element`, `update_element`, `create_connection`,
`update_connection`) stehen nur Keys zur Verfügung, deren Inhaber **Owner des Projekts** ist und
die den passenden Schreib-Scope tragen. Jedes so geschriebene Objekt trägt
`provenance: 'mcp_discovered'` und ist **sofort live, aber unbestätigt** — es erscheint in der
Zertifizierungsübersicht als nicht bestätigt, wird von dort aber nicht gegated. Jede neue Beziehung
läuft serverseitig durch `isValidRelationship`; eine ArchiMate-ungültige Kante wird abgewiesen.
**Löschen ist nicht Teil dieser Entscheidung** und bleibt ausgeschlossen, bis es gesondert
entschieden ist. Damit bekommt der bisher tote Provenance-Wert `mcp_discovered` seinen Erzeuger.

**E3 — Typisierte Tools als Standard, Cypher nur als Notausgang auf Ein-Mandanten-Instanzen.**
Normalfall: Das Modell schickt Parameter, nie Abfragetext; `projectId` wird bei jedem Aufruf gegen
die Projektmitgliedschaft geprüft (Logik aus `requireProjectAccess`) und als Parameter gebunden.
Zusätzlich gibt es ein Tool `run_cypher_readonly` mit drei Sperren:
1. Es ist nur aktiv, wenn ein eigenes Feature-Flag gesetzt ist.
2. Vor jedem Aufruf prüft der Server, dass die Instanz **genau einen** Mandanten enthält
   (`count(DISTINCT projectId) = 1`); sonst wird das Tool abgelehnt. Damit ist es auf Prod
   (13 Projekte) per Konstruktion tot, auch wenn das Flag versehentlich gesetzt ist.
3. Die Abfrage läuft in einer Neo4j-Lesetransaktion (Access Mode `READ`).

Begründung: Ein Nachfilter auf `projectId` reicht in einer Mehrmandanten-Datenbank nicht —
`RETURN count(n)` liefert eine Zahl über alle Mandanten, ohne dass ein Knoten zurückkommt. Die
Mandanten-Garantie entsteht deshalb nicht durch Prüfen der Abfrage, sondern dadurch, dass es auf
der Instanz nur einen Mandanten gibt.

**E4 — Authentifizierung v1 über die bestehenden `ta_`-API-Keys, OAuth 2.1 in Stufe 2.** Ein Key
für MCP trägt Lese-Scopes aus `READ_PERMISSIONS` (`project:read`, `element:read`,
`connection:read`, `analytics:view`, `governance:view` — **ohne** `admin:view_audit`, das zwar
lesend, aber kein Architekturinhalt ist). Für E2 kommen bei Owner-Keys `element:create`,
`element:update`, `connection:create`, `connection:update` hinzu. Keys mit Lösch- oder
Admin-Rechten werden am MCP-Endpunkt abgewiesen. **OAuth 2.1 nach MCP-Authorization-Spec ist
Stufe 2** — Voraussetzung für Clients, die nur OAuth-Connectoren kennen (siehe Offene Fragen).

**E5 — Opt-in je Projekt, Standard aus, Schalter beim Projekt-Owner.** Ein Projekt ist erst über MCP
erreichbar, wenn sein Owner (die Rolle mit `project:manage_collaborators`) es freischaltet; das
Umschalten erzeugt einen Audit-Eintrag. Begründung: Über MCP fließen Architekturdaten an den
LLM-Anbieter des **Kunden-Clients**, nicht an unseren. Wer über den Zugriff entscheidet, entscheidet
auch über diesen Datenabfluss.

**E6 — Antworten tragen ihre Belastbarkeit mit, Konfidenz nur nach ADR-0012.** Jedes zurückgegebene
Element enthält `provenance` und Zertifizierungsstatus; jede Norm-Antwort die `ontologyVersion`.
Eine Konfidenz-Zahl geht **nur zusammen mit `calibration: 'calibrated' | 'uncalibrated'`** nach
außen. Aussagen der Klassen B (Verhaltensprognose) und C (Variantenwahl) aus ADR-0012 bekommen
**nie** eine Zahl. Die `confidence` bei `ai_generated` ist heute Selbstauskunft und geht deshalb
als `uncalibrated` hinaus. Die Arbeitsregeln — erst `check_answerable`, Beziehungen mit
`validate_relationship` prüfen, Provenance und Kalibrierstatus nennen — sendet der Server beim
Verbindungsaufbau als MCP-Instructions.

**E7 — Tool-Gruppen statt eines großen Katalogs; `check_answerable` lexikalisch mit Kill-Kriterium.**
Standard ist die Gruppe `answer`; weitere Gruppen schaltet der Key frei. Begründung: Jede
Tool-Beschreibung wird bei jeder Anfrage des Clients mitgeschickt. `auto-ontology-mcp` berichtet für
eine solche Aufteilung eine Reduktion von rund 52.000 auf rund 12.000 Zeichen — **deren Messung,
nicht unsere**.

`check_answerable` gleicht die Begriffe der Frage lexikalisch gegen Elementnamen, Typnamen,
Spezialisierungen und Glossar ab (Muster aus `auto-ontology-mcp`). **Kill-Kriterium:** Gemessen am
Golden-Set der Abnahme; liegt die Trefferquote für „abgedeckt / nicht abgedeckt" unter einer **vor
dem Bau fixierten Schwelle**, fällt das Tool auf **reine Typ-Abdeckung** zurück: Das fremde Modell
übergibt die benötigten ArchiMate-Typen und Beziehungen als Parameter, der Server antwortet
deterministisch (zulässig laut Metamodell? wie viele im Projekt?). Hintergrund: Bei THE-744
konvergierte ein Lexikon über drei Zyklen nicht.

| Gruppe | Tool | Kapselt (bestehend) |
|---|---|---|
| `answer` | `list_projects` | Projekt-Mitgliedschaften des Key-Inhabers, nur freigeschaltete Projekte |
| `answer` | `describe_metamodel` | ArchiMate-Typen, Spezialisierungen (ADR-0010), `getValidRelationships` |
| `answer` | `search_elements` (Name, Typ, Ebene) | Element-Suche je `projectId` |
| `answer` | `get_element` (inkl. Beziehungen, Provenance) | Element- und Connection-Lesepfad |
| `answer` | `get_neighbors` / `find_path` (Tiefe ≤ 3) | Graph-Abfragen in Neo4j |
| `answer` | `validate_relationship` | `isValidRelationship` |
| `answer` | `check_answerable` | neu, lexikalisch; Rückfall auf Typ-Abdeckung (Kill) |
| `compliance` | `get_applicable_regulations` | `regulationApplicability` / `legalApplicability` |
| `compliance` | `get_norm` (mit `ontologyVersion`) | `norm.service`, Governed Retrieval |
| `write` | `create_element`, `update_element`, `create_connection`, `update_connection` | bestehende Schreibpfade; nur Owner-Keys (E2) |
| `cypher` | `run_cypher_readonly` | nur Ein-Mandanten-Instanz (E3) |

Die Tabelle ist ein **Zuschnitt**, kein fertiger Vertrag; Namen und Parameter entstehen in der
Umsetzung. Die Service-Zuordnungen stammen aus Dateinamen; ihre Schnittstellen sind nicht im
Detail geprüft.

**E8 — Audit und Grenzen wie jede andere API.** Jeder Tool-Aufruf erzeugt einen Audit-Eintrag
(Tool, `projectId`, Key-Präfix, IP, User-Agent) über `createAuditEntry`; Schreib-Tools
protokollieren zusätzlich die Objekt-IDs. Eigenes Rate-Limit je Key über `rateLimit({ name: 'mcp' })`;
Ergebnislisten haben eine feste Obergrenze, Graph-Traversierung eine Maximaltiefe von 3.

## Abnahme — Messung, keine Meinung

- **Mandanten-Trennung:** Eine Testsuite ruft jedes Tool mit einer fremden `projectId` auf.
  Erwartung: **0** Treffer aus fremden Projekten, ohne Ausnahme. Das ist ein Release-Gate.
- **Cypher-Sperre:** Auf einer Testinstanz mit zwei Mandanten wird `run_cypher_readonly` trotz
  gesetztem Flag abgewiesen. Release-Gate.
- **Schreibrechte:** Ein Key eines Nicht-Owners erhält keinen Zugriff auf Schreib-Tools; ein Key mit
  Lösch- oder Admin-Rechten wird am Endpunkt abgewiesen; eine ArchiMate-ungültige Kante wird
  abgewiesen. Tests.
- **Antwortqualität:** Golden-Set mit EA-Fragen aus einem Demo-Projekt (Umfang festzulegen),
  einmal mit und einmal ohne MCP-Server beantwortet; gemessen werden korrekte Antworten und korrekt
  verweigerte („nicht abgedeckt"). Bewertung nach dem Rubrik-Verfahren aus `server/src/evals/RUBRIC.md`.
  Dasselbe Set liefert die Messung für das Kill-Kriterium aus E7.

## Preis, offen benannt

- **Unzertifizierte Inhalte sind sofort live (E2).** Ein fremdes Modell kann Elemente und Kanten
  anlegen, die jede Auswertung sieht, bevor ein Mensch sie bestätigt hat. Gegenmittel sind nur
  Provenance `mcp_discovered`, der Status „unbestätigt" und das Audit — kein Gate.
- **Prompt-Injection wird zum Schreibrisiko.** Elementbeschreibungen, Importe und Normtexte sind für
  den fremden Client nicht vertrauenswürdige Daten. Eine eingeschleuste Anweisung kann über die
  Schreib-Tools ins Repository zurückwirken. Wir können das kennzeichnen und auf Owner-Keys
  begrenzen, nicht im fremden Client verhindern.
- **Zwei Betriebsmodi (E3):** Das Cypher-Tool gibt es nur auf Ein-Mandanten-Instanzen. Was dort
  geht, geht auf Prod nicht.
- **Lexikon-Risiko (E7):** Ein stilles „nicht abgedeckt", wo eigentlich etwas abgedeckt wäre, ist
  dieselbe Fehlerklasse wie THE-627. Das Kill-Kriterium fängt es nur, wenn das Golden-Set vor dem
  Livegang existiert.
- **Neue Angriffsfläche** nach außen: ein weiterer authentifizierter Endpunkt mit eigenem Rate-Limit,
  eigenem Audit und eigener Testsuite.
- **Datenabfluss an fremde LLM-Anbieter** — deshalb Opt-in je Projekt (E5). Für regulierte
  Kunden ist das trotzdem ein Gesprächspunkt im Vertrieb.
- **Spezifikations-Drift:** MCP entwickelt sich schnell (Transporte, Auth). Das SDK muss gepflegt werden.
- **Eigenbedarf ist kein Marktbeleg (E0).**

## Verworfene Alternativen

| Verworfen | Warum |
|---|---|
| **`auto-ontology-mcp` integrieren** | Python + SQLite, Einzelplatz, kein RBAC, Klartext-Passwörter, nur relationale Quellen; passt weder zum Stack noch zum Mehrmandanten-Betrieb |
| **Jetzt bauen (v1 sofort)** | Keine Kundenstimme, außerhalb der WIP=2-Korridore (Grill-Frage 1) |
| **Freies Cypher mit Parser-Guard auf Prod** | Mandanten-Garantie hinge an einem Cypher-Parser; ob es einen belastbaren TS-Parser gibt, ist ungeprüft (Grill-Frage 11) |
| **Nur lesend in v1** | Für den Eigenbedarf zu eng: Nach dem Lesen bliebe jede Änderung Handarbeit (Grill-Frage 10) |
| **Schreiben nur als Vorschlag über die Zertifizierungs-Queue** | Bremst den Arbeitsfluss beim Eigenbedarf; bewusst gegen das Gate entschieden, Preis siehe oben (Grill-Frage 10) |
| **Eigenes Paket / separater Prozess über REST** | Bessere Isolation, aber Auth, Audit und Rate-Limit doppelt oder über einen zusätzlichen Hop (Grill-Frage 4) |
| **Freischaltung nur durch Admin** | Engpass; wer über Zugriff entscheidet, soll auch über den Datenabfluss entscheiden (Grill-Frage 8) |
| **Konfidenz ohne Kalibrierstatus ausgeben** | Widerspricht ADR-0012 (Grill-Frage 2) |
| **Nur lokaler stdio-Server** | Passt zum Desktop-Einzelplatz, nicht zu einem SaaS mit zentralem Repository |

## Offene Fragen (beim Auslöser im Pre-Flight zu klären)

1. **Client-Kompatibilität der Auth:** Welche Clients akzeptieren einen statischen Bearer-Key,
   welche verlangen OAuth? Nicht verifiziert. Für den Eigenbedarf über Claude Code vermutlich
   unkritisch; für Kunden in den Chat-Apps entscheidet es, wann Stufe 2 nötig wird.
2. **SDK-Stand:** Unterstützt das TypeScript-SDK Streamable HTTP ohne Sessions mit Express stabil?
   Nicht geprüft.
3. **Kill-Schwelle und Golden-Set:** Wert der Schwelle für `check_answerable` und Umfang des
   Golden-Sets — beides vor dem Bau fixieren.
4. **Löschen:** Bleibt es dauerhaft ausgeschlossen, oder bekommt es eine eigene Entscheidung?
5. **Plan-Zuordnung:** Ist MCP an einen Billing-Plan gebunden (heute rollenbasiert:
   `chief_architect` = enterprise)?

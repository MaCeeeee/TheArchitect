# TheArchitect — Domain Language

The shared vocabulary for TheArchitect. This is a glossary, not a spec: it defines what
terms *mean*, so code, UI copy, ADRs, and conversations use one language. Implementation
details do not belong here.

## The Journey (spatial UI redesign)

The redesign presents the whole tool as **one persistent 3D world** you move through, rather
than a set of separate pages. These terms fix that model.

**Phase**:
One of the six canonical TOGAF ADM stations that form the backbone of a project's journey.
The Phase is the unit of progress; it owns completion logic and the current-Phase pointer. Its
ADM identity is the engine; the surface shows a plain-language name with the ADM reference as a
badge:

| Station (surface) | ADM badge | Job |
|---|---|---|
| **Vision** | Phase A | Scope, stakeholders, principles |
| **Model** | Phases B–D | Business, data, application, technology |
| **Explore** | Phase E | Options, gaps, standards |
| **Plan** | Phase F | Simulation, cost, roadmap |
| **Govern** | Phase G | Policies, approvals |
| **Track** | Phase H | Audit, snapshots, change |

_Avoid_: Act, Step, Stage

**Station**:
The spatial manifestation of a Phase — a camera position in the World plus one primary
call-to-action plus whatever Sheets belong to it. A Phase is *what* you are doing; a Station
is *where* you stand to do it. Navigating to a Station moves the camera; it does not unmount
the World.
_Avoid_: Scene, View, Screen

**On-ramp**:
An entry mechanism that fills the early Phases quickly — e.g. the public landing ("Arrival")
or AI-generation of a first model ("Genesis"). An On-ramp is *not* a Phase and never appears
on the Rail as one; it is how you arrive at or populate the first Stations.
_Avoid_: Act, Onboarding step

**World**:
The single persistent 3D canvas that holds the architecture and never unmounts. Route changes
re-aim the camera within the World rather than replacing it.
_Avoid_: Stage (collides with pipeline stage), Canvas, Scene (that is the React component)

**Rail**:
The visible Phase navigator — the spine that shows where you are, what is done, and lets you
jump between Phases. It shows the path; it is not where tools live.
_Avoid_: Stepper, Tab bar, Sidebar nav

**Sheet**:
A DOM overlay panel that slides in *over* the World to hold dense, non-spatial data (matrices,
tables, property editing) and slides away again. Opening a Sheet never changes route and never
unmounts the World.
_Avoid_: Modal, Drawer, Page

## Places, Concerns and Lenses (ISO/IEC/IEEE 42010)

Who looks at the World, what they ask, and what the World then shows. The chain follows
ISO/IEC/IEEE 42010: a **Stakeholder** has **Concerns**; a **Viewpoint** frames Concerns and
governs a **View**. We name the Viewpoint **Lens**. Decided with the PO on 2026-12-05; the
reasons are in the design doc `docs/superpowers/specs/2026-11-29-eine-welt-ein-rahmen-design.md`,
section 18.

**Place**:
One of six fixed views top right, the same in every project: CEO, CFO, CTO, CIO, Architect,
Compliance. A Place is a view you take, not who is logged in, and not a permission. A
Stakeholder occupies it; an empty Place stays visible.
_Avoid_: Persona (the five simulation presets it replaces), Role (that is the user role and
its permissions), Seat (licensing)

**Stakeholder**:
A person or group in the project, with a role, a type and interests (ISO 42010). An internal
Stakeholder can occupy a Place; the AI suggests who, a human confirms. Stakeholders without a
Place, customers and externals (regulators, law firms) are listed below the Places.

**Concern**:
A question a Place asks of the architecture. Every Place carries **Standard Concerns** (for
example the CFO's "What does it cost to run, and what does a change cost?") plus the own
Concerns of the Stakeholder who occupies it. Each Concern shows where it comes from.
_Avoid_: Interest (the stored field), Question (UI copy only)

**Lens**:
The Viewpoint of ISO 42010. It frames Concerns and decides what lights up and how the World
is arranged. Which Lens frames a Concern is a suggestion a human confirms. In the UI it is
always "Lens".
_Avoid_: Viewpoint in the UI (in code, the 15 ArchiMate viewpoints are type filters, not
Lenses), Filter, Mode

**Not framed**:
A Concern that no Lens frames. It stays visible, so a gap in the Lenses is never silent.

**View**:
The World as it looks under one Lens: what lights up, plus the Arrangement.
_Avoid_: Screen, Page

**Arrangement**:
How a Lens cuts the World into fields: by capability, by law, by source. The cut belongs to
the Lens, not to the model; the model holds no "area".
_Avoid_: Area as a property of an element, Cluster

**Strip**:
How you choose a Place: the World is cut into three vertical windows side by side, each
colouring the same World with its Place's first Lens. More than three Places turn as a ring
when you swipe. Same form on desktop and phone, in any orientation.
_Avoid_: Band, Dropdown

**Ownership** (data ownership):
The data a Place is accountable for, as data owner in the sense of data governance — for
example the CFO for costs, Compliance for duties. Ownership is not a write permission: anyone
with write access may change anything, but a change in another Place's data stays a
suggestion until that Place confirms it ("owner confirms"). For an empty Place the Architect
confirms.
_Avoid_: Permission, Lock, Business owner / technical owner (per-element fields)

**Simulated reaction**:
What a Place would probably say about a change, from Oracle or MiroFish. Always marked
"simulated" and with the Concerns it spoke from. It lives in the "Reactions" section of the
"Change" Lens, never next to the facts of the World.
_Avoid_: Opinion, Vote, Feedback

## Requirements (ISO/IEC/IEEE 15288:2023, §6.4.2 / §6.4.3)

The chain from a law to a measure. These terms come from the standard, not from us — so
that a Systems Engineer, an auditor and the code use one language.

**System of Interest**:
The customer's **enterprise as a socio-technical system** — processes, people, methods,
tools, data, facilities. Not "the IT landscape": most legal duties bind the organisation,
not a server, and it is the organisation an auditor assesses.
_Avoid_: The platform, The app, The customer (that is a party, not a system)

**Stakeholder Need**:
What a stakeholder demands, **as they express it**. For a regulator, the Need *is* the legal
text — verbatim, unnormalised, with all its nesting and ambiguity. A Need is never edited by
us; it is quoted and traced to.
_Avoid_: Requirement (a Need has not passed any quality gate), Obligation

**Stakeholder Requirement**:
One demand of one stakeholder, restated so it is **singular, unambiguous, verifiable and
implementation-independent** (ISO/IEC/IEEE 29148). Produced by transforming a Need — this
transformation is where our quality gate hangs, because it is the first artefact we control.
Every Stakeholder Requirement traces back to the Need it came from.
_Avoid_: Pflicht, Obligation, Compliance Requirement (all three blur Need and Requirement)

**Constraint**:
A Stakeholder Requirement that **restricts the solution space** instead of demanding a
capability — the deontic mode is prohibition. Projected to ArchiMate `constraint`, whereas
duties and permissions become `requirement`.
_Avoid_: Limitation, Restriction

**System Requirement**:
What the System of Interest must be able to do, stated **implementation-free** and singular
(§6.4.3.1). Derived from one or more Stakeholder Requirements. A statement carrying two
different deadlines or two different recipients is not one System Requirement but two —
singularity is the test, not a matter of taste.
_Avoid_: Maßnahme, Control, Measure (those realise it, they are not it)

**Measure**:
The **process, method or tool** that realises one or more System Requirements — the PMT
element in the architecture layers, linked by ArchiMate `realization`. This is where the
work happens and where effort is shared across laws.
_Avoid_: Requirement, Control (ambiguous: catalogues call both the demand and its realisation
a "control")

**Business Capability**:
**What** the enterprise is able to do, named **noun + verb** — the noun being a business
object, "a single, persistent thing that is of interest to the business" (TOGAF G233 §6.1.1).
A Capability is what gets "managed and developed together as a single, autonomous unit"
(ArchiMate Cookbook §8.2.9), which makes it the unit on which sharing across laws is decided.
A Measure is a Capability **instantiated** — with people, processes and tools. Two System
Requirements may share a Measure only if they call for the same Capability; the same verb on
a different business object is a different Capability.
_Avoid_: Function, Feature, Fähigkeit-as-skill (a Capability belongs to the enterprise, not to
a person or a component)

**Harmonisation**:
Two Stakeholder Requirements from different legal acts collapse into **one** System
Requirement **only if** protected interest, obliged party, trigger and evidence are identical
— i.e. the System Requirement can be worded identically. Otherwise they remain two System
Requirements sharing **one** Measure. Sharing is decided at the **Capability** level: same
business object *and* same action. The shared Measure is the normal case; the collapse is
the exception and is tested, never assumed. Measured 2026-08-01: `equal` occurred in 0 of 120
pairs.
_Avoid_: Merge, Deduplication (both suggest one of the two demands disappears — it does not;
each keeps its own legal basis and its own evidence)

**Displacement**:
One provision **rules another out** for a given class of obliged parties — *lex specialis*.
For a financial entity, DORA Art. 6 displaces NIS2 Art. 21 (DORA Art. 1(2); NIS2 Art. 4 and
recital 28). Displacement is a **fact about the law**, recorded as a typed edge with its
citation; whether it bites for a given customer is **computed**, never stored. Two Stakeholder
Requirements whose applicability never overlaps cannot share a Measure — the question of
harmonisation does not arise.
_Avoid_: Exception, Override, Priority

## Conformance (established in ADR-0003)

**Conformance**:
The activity of checking whether a Subject satisfies a Norm, and surfacing the gaps. The
umbrella for the three gates (internally: COVER · ENFORCE · ATTEST).
_Avoid_: Comply, Compliance check (as a navigation label)

**Subject**:
*What* is being assessed in a Conformance check — the EA **model** (COVER/ENFORCE) or an
**imported artefact** such as a workflow (ATTEST).

**Norm**:
*What* a Subject is assessed against — an external standard, an internal policy, or the
mandatory fields of a law.

**Conformance Hub**:
The plain-language router (a Sheet) that scopes a Conformance check by asking, in everyday
words, "what do you want to check?" — i.e. which Subject against which Norm. There is exactly
one Hub, reachable from any compliance Phase, pre-scoped to the current Phase but able to cross
over. Division of labour: the **Hub** handles entry/scoping, the **World** shows results (where
the gaps are), a **Matrix** Sheet holds the dense detail behind a finding.
_Avoid_: Compliance landing, Assess page

**Auftragsverarbeiter-Knoten**:
Ein Dienstleister, der einen Dienst *trägt*, als eigenes Element statt als Merkmal —
`business_actor` «Auftragsverarbeiter», mit Kante auf die Elemente, die er bedient. Macht die
Lieferkette **traversierbar**, wo sie heute nur *auswertbar* ist: `ops.op` beantwortet „wird
dieses Element fremdbetrieben?", der Knoten beantwortet „was hängt alles an *diesem* Anbieter?"
(ADR-0011 E3). Umfasst nur ICT-Dienstleister; Materiallieferanten sind kein Subjekt (Typ/Instanz-Grenze).
_Avoid_: Lieferant (zu weit — schließt Materiallieferanten ein), Vendor

## Information Architecture (BSH-Scharnier, 2026-08-07)

Die drei Ebenen stammen aus dem BSH-EAM-Wiki und decken sich mit unseren Typdefinitionen.
Sie sind das Scharnier, an dem eine fremde Produktarchitektur andockt, ohne dass wir sie
selbst führen.

**Business Object**:
Ein Artefakt, das Eingabe oder Ausgabe eines Geschäftsprozesses ist. Trägt Prozess-Kontext,
keinen Eigentümer. Unser Typ: `business_object`.

**Informationsobjekt**:
Die *implementierungsfreie* Abstraktion eines oder mehrerer Business Objects, mit
dokumentierten fachlichen Attributen aus der Nutzungssicht — ausdrücklich ohne Aussage über
Anwendung, Programmiersprache oder Datenbank. Es hat **zwingend einen Data Owner**, der für
seine Spezifikation einsteht, und es muss durch mindestens ein Data Object realisierbar sein.
Beziehung zu Business Object ist **M:N**. Bei uns: `business_object` mit Profil
**«Information Object»** (Spezialisierung, ADR-0010).
_Nicht zu verwechseln mit_: Business Object (hat keinen Eigentümer), Data Object (ist
system-spezifisch).
_Avoid_: `data_entity` — abgelöst (ADR-0010).

**Data Owner**:
Die Rolle, die für die Spezifikation eines Informationsobjekts einsteht — nicht für seine
Speicherung. Modelliert als `business_role —assignment→ business_object «Information Object»`.

**Data Object**:
Die Realisierung eines Informationsobjekts in *einer bestimmten* Anwendung (z. B. `SAP
Material`, `Teamcenter Part Item`). Ein Informationsobjekt kann mehrere haben. Unser Typ:
`data_object` (Application-Layer).

**Reifizierte Beziehung**:
Ein Informationsobjekt, das selbst eine Beziehung darstellt — weil die Beziehung Information
trägt, die verwaltet werden muss. Der Ort für alles, was weder dem einen noch dem anderen
Ende gehört: bei einer Tag-Zuordnung etwa, ob sie **direkt oder abgeleitet** ist und woraus
sie abgeleitet wurde.

**Scharnier**:
Das Informationsobjekt als einzige Berührungsfläche zwischen Unternehmens- und
Produktarchitektur. Begriffe und Eigentümerschaft liegen hier; die Instanzen (Stücklisten,
Teilesätze) liegen im PLM und werden nicht übernommen.

**Spezialisierung**:
Der ArchiMate-eigene Erweiterungsmechanismus (§4.5): ein Element trägt ein Profil in
Guillemet-Notation («Information Object») und **ist** weiterhin sein Grundtyp — jede
Beziehungsregel und jede Auswertung des Grundtyps gilt mit. Unser einziger Weg, den Typraum zu
erweitern; eigene und kundeneigene Grundtypen gibt es nicht (ADR-0010).

**Typ/Instanz-Grenze**:
Wir führen Informationsobjekte auf der **Typ-Ebene** — „Component" als *ein* Begriff mit
Attributen, Eigentümer und Beziehungen. Die **Instanz-Ebene** (Teilestämme, Stücklisten — die
400 Teile eines Kühlschranks) liegt im PLM; ihre Auswertung gegen ein Geltungsbereichs-Prädikat
ist Zuständigkeit des Instanz-Halters, nicht TheArchitects. „Keine Stückliste" ist damit
prüfbar: kein Element unterhalb der Typ-Ebene — außer als Probe.

**Probe**:
Eine markierte Stichprobe echter Instanzen (drei, vier Bauteile), importiert allein für eine
Verprobung — nie synchronisiert, nie als Bestand behauptet, als Probe gekennzeichnet.

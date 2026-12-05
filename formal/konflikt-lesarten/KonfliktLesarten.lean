/-
  KI-VO Art. 26 Abs. 6 × DSGVO Art. 17 Abs. 1 — Lesarten, Kollision, Einfluss, Banzhaf

  Reines Lean 4 (Kern, kein Mathlib). Jede Aussage ist eine endliche Rechnung über
  16 Lesarten und wird mit `decide` bzw. Fallunterscheidung bewiesen.

  WAS BEWIESEN WIRD — und was nicht:
  Bewiesen wird, was aus dem MODELL folgt. Ob das Modell die Normen richtig
  wiedergibt, ist keine mathematische Frage (Validierungslücke). Die Annahmen
  stehen unten ausdrücklich als `Annahme` in den Kommentaren.

  Normtexte (geprüft am Korpus, siehe THE-744 und relations.v5.json):
  * KI-VO 26(6): Betreiber bewahren die automatisch erzeugten Protokolle … mindestens
    sechs Monate auf, „sofern im geltenden Unionsrecht, insbesondere im Unionsrecht über
    den Schutz personenbezogener Daten, oder im geltenden nationalen Recht nichts anderes
    bestimmt ist".
  * DSGVO 17(1): Pflicht zur unverzüglichen Löschung, wenn ein Grund vorliegt.
  * DSGVO 17(3)(b): 17(1) gilt nicht, soweit die Verarbeitung zur Erfüllung einer
    rechtlichen Verpflichtung nach Unionsrecht erforderlich ist.

  Sachverhalt: Ein Betreiber eines Hochrisiko-KI-Systems hält Protokolle mit
  personenbezogenen Daten; innerhalb der sechs Monate verlangt eine betroffene
  Person Löschung, und ein Löschgrund nach 17(1) liegt vor.
-/

/-! ## 1. Lesarten -/

/-- Eine Lesart legt vier offene Auslegungsfragen fest. -/
structure Lesart where
  /-- V: Die Öffnungsklausel in KI-VO 26(6) greift zugunsten der DSGVO
      („das Datenschutzrecht bestimmt etwas anderes"). -/
  v : Bool
  /-- A: DSGVO 17(3)(b) erfasst die Aufbewahrungspflicht aus KI-VO 26(6). -/
  a : Bool
  /-- T: Wenn beide Normen einander weichen (Zirkel), setzt sich die KI-VO durch. -/
  t : Bool
  /-- J: Das Löschen der Zuordnung Pseudonym → Person zählt als Löschung i. S. v.
      Art. 17 (J1 aus THE-744). -/
  j : Bool
  deriving DecidableEq, Repr

/-- Die 16 Lesarten, Bit für Bit aus 0 … 15. -/
def lesart (n : Nat) : Lesart :=
  ⟨n % 2 == 1, n / 2 % 2 == 1, n / 4 % 2 == 1, n / 8 % 2 == 1⟩

def alle : List Lesart := (List.range 16).map lesart

theorem alle_laenge : alle.length = 16 := by decide

theorem alle_vollstaendig (x : Lesart) : x ∈ alle := by
  cases x with
  | mk v a t j => cases v <;> cases a <;> cases t <;> cases j <;> decide

/-- Zulässig sind die Lesarten, die beide Vorrangklauseln ernst nehmen: Beide stehen
    im Text, sie zu überlesen ist keine Auslegung (Annahme aus THE-744, Stufe 2). -/
def zulaessig (x : Lesart) : Bool := x.v && x.a

def zulaessige : List Lesart := alle.filter zulaessig

theorem zulaessige_laenge : zulaessige.length = 4 := by decide

/-! ## 2. Rechtsfolge, Kollision, Design -/

inductive Folge
  | aufbewahren
  | loeschen
  | konflikt  -- beide Pflichten gelten zugleich, keine weicht
  deriving DecidableEq, Repr

/-- Was das Unternehmen mit den Protokolldaten tun muss. -/
def folge (x : Lesart) : Folge :=
  match x.v, x.a with
  | false, false => .konflikt                          -- keine Norm weicht
  | true,  false => .loeschen                          -- KI-VO weicht, 17(1) gilt
  | false, true  => .aufbewahren                       -- 17(3)(b) greift, 26(6) gilt
  | true,  true  => if x.t then .aufbewahren else .loeschen  -- Zirkel, T entscheidet

def Folge.istKonflikt : Folge → Bool
  | .konflikt => true
  | _ => false

def Folge.istAufbewahren : Folge → Bool
  | .aufbewahren => true
  | _ => false

def Folge.istLoeschen : Folge → Bool
  | .loeschen => true
  | _ => false

def kollision (x : Lesart) : Bool := (folge x).istKonflikt

inductive Design
  | klartextAufbewahren  -- Protokolle unverändert sechs Monate halten
  | loeschen             -- Protokolle auf Antrag löschen
  | pseudonymTrennung    -- Pseudonym im Protokoll, Zuordnung getrennt und löschbar
  deriving DecidableEq, Repr

/-- Erfüllt das Design die Rechtsfolge unter dieser Lesart?
    Annahme P: Ein pseudonymisiertes Protokoll erfüllt die Aufbewahrungspflicht aus 26(6).
    Das Löschen der Zuordnung erfüllt die Löschpflicht genau dann, wenn J gilt. -/
def erfuellt : Design → Lesart → Bool
  | .klartextAufbewahren, x => (folge x).istAufbewahren
  | .loeschen, x => (folge x).istLoeschen
  | .pseudonymTrennung, x => (folge x).istAufbewahren || x.j

/-! ## 3. Kollision und Lesarten — die Sätze aus THE-744, jetzt bewiesen -/

/-- Wörtlich gelesen (beide Klauseln überlesen) kollidieren die Pflichten,
    gleich wie T und J stehen. -/
theorem woertlich_kollision : ∀ t j : Bool, kollision ⟨false, false, t, j⟩ = true := by
  intro t j; cases t <;> cases j <;> rfl

/-- Unter jeder zulässigen Lesart gibt es keinen ungelösten Konflikt. -/
theorem zulaessig_keine_kollision : ∀ t j : Bool, kollision ⟨true, true, t, j⟩ = false := by
  intro t j; cases t <;> cases j <;> rfl

/-- … aber genau zwei verschiedene Rechtsfolgen. -/
theorem zwei_lesarten (j : Bool) :
    folge ⟨true, true, true, j⟩ = .aufbewahren ∧ folge ⟨true, true, false, j⟩ = .loeschen := by
  cases j <;> exact ⟨rfl, rfl⟩

/-- Der Vorrang ist aus dem Text nicht bestimmbar: Keine Rechtsfolge gilt unter allen
    zulässigen Lesarten. -/
theorem keine_eindeutige_folge : ¬ ∃ o : Folge, ∀ t j : Bool, folge ⟨true, true, t, j⟩ = o := by
  intro ⟨o, h⟩
  exact absurd ((h false false).trans (h true false).symm) (by decide)

/-! ## 4. Robustes Design -/

/-- Klartext aufbewahren scheitert an der Lesart „DSGVO setzt sich durch". -/
theorem klartext_nicht_robust (j : Bool) :
    erfuellt .klartextAufbewahren ⟨true, true, false, j⟩ = false := by
  cases j <;> rfl

/-- Löschen scheitert an der Lesart „KI-VO setzt sich durch". -/
theorem loeschen_nicht_robust (j : Bool) :
    erfuellt .loeschen ⟨true, true, true, j⟩ = false := by
  cases j <;> rfl

/-- Pseudonym + getrennte Zuordnung hält unter beiden Lesarten — genau dann, wenn J gilt. -/
theorem pseudonym_robust_gdw_J (j : Bool) :
    (∀ t : Bool, erfuellt .pseudonymTrennung ⟨true, true, t, j⟩ = true) ↔ j = true := by
  cases j with
  | false =>
    constructor
    · intro h; exact absurd (h false) (by decide)
    · intro h; cases h
  | true =>
    constructor
    · intro _; rfl
    · intro _ t; cases t <;> rfl

/-- Unter J ist die Pseudonym-Trennung das EINZIGE Design, das unter allen zulässigen
    Lesarten hält. Die Juristenfrage schrumpft damit von „wer gewinnt?" auf „gilt J?". -/
theorem einziges_robustes_design (d : Design) :
    (∀ t : Bool, erfuellt d ⟨true, true, t, true⟩ = true) ↔ d = .pseudonymTrennung := by
  cases d with
  | klartextAufbewahren =>
    constructor
    · intro h; exact absurd (h false) (by decide)
    · intro h; cases h
  | loeschen =>
    constructor
    · intro h; exact absurd (h true) (by decide)
    · intro h; cases h
  | pseudonymTrennung =>
    constructor
    · intro _; rfl
    · intro _ t; cases t <;> rfl

/-! ## 5. Einfluss und Banzhaf

  Einfluss eines Merkmals k auf eine Funktion g über einer Lesartenmenge S:
    Inf_k(g) = |{x ∈ S : g x ≠ g (x mit umgedrehtem k)}| / |S|
  Das ist die Wahrscheinlichkeit, dass Umdrehen von k das Ergebnis kippt — für
  Boolesches g genau der (nicht normierte) Banzhaf-Wert aus Formelbuch Band 1, Formel 17.
  Normierter Banzhaf-Index: β_k = Inf_k / Σ_l Inf_l.

  Hier als Zählerpaar (Kipper, |S|), damit alles in Nat bleibt.
-/

inductive Merkmal
  | V | A | T | J
  deriving DecidableEq, Repr

def umdrehen : Merkmal → Lesart → Lesart
  | .V, x => { x with v := !x.v }
  | .A, x => { x with a := !x.a }
  | .T, x => { x with t := !x.t }
  | .J, x => { x with j := !x.j }

def wert : Merkmal → Lesart → Bool
  | .V, x => x.v
  | .A, x => x.a
  | .T, x => x.t
  | .J, x => x.j

def kippt {β : Type} [DecidableEq β] (g : Lesart → β) (k : Merkmal) (x : Lesart) : Bool :=
  !(decide (g x = g (umdrehen k x)))

def einfluss {β : Type} [DecidableEq β] (g : Lesart → β) (k : Merkmal) (S : List Lesart) :
    Nat × Nat :=
  ((S.filter (kippt g k)).length, S.length)

def zaehle (p : Lesart → Bool) (S : List Lesart) : Nat := (S.filter p).length

/-! ### 5a. Über alle 16 Lesarten (a priori, jede gleich gewichtet — eine Annahme) -/

-- Rechtsfolge: V und A tragen je 3/4, T 1/4, J nichts. Banzhaf normiert 3/7 · 3/7 · 1/7 · 0.
theorem inf_folge_V : einfluss folge .V alle = (12, 16) := by decide
theorem inf_folge_A : einfluss folge .A alle = (12, 16) := by decide
theorem inf_folge_T : einfluss folge .T alle = (4, 16) := by decide
theorem inf_folge_J : einfluss folge .J alle = (0, 16) := by decide

-- Kollision = ¬V ∧ ¬A: V und A je 1/2, T und J 0. Banzhaf normiert 1/2 · 1/2 · 0 · 0.
theorem inf_kollision_V : einfluss kollision .V alle = (8, 16) := by decide
theorem inf_kollision_A : einfluss kollision .A alle = (8, 16) := by decide
theorem inf_kollision_T : einfluss kollision .T alle = (0, 16) := by decide
theorem inf_kollision_J : einfluss kollision .J alle = (0, 16) := by decide

-- Erfolg der Pseudonym-Trennung: hier trägt J am meisten (5/8). Banzhaf normiert
-- V 1/10 · A 3/10 · T 1/10 · J 1/2.
theorem inf_pseudo_V : einfluss (erfuellt .pseudonymTrennung) .V alle = (2, 16) := by decide
theorem inf_pseudo_A : einfluss (erfuellt .pseudonymTrennung) .A alle = (6, 16) := by decide
theorem inf_pseudo_T : einfluss (erfuellt .pseudonymTrennung) .T alle = (2, 16) := by decide
theorem inf_pseudo_J : einfluss (erfuellt .pseudonymTrennung) .J alle = (10, 16) := by decide

-- Varianz der Kollision: q = 4/16, Var = q(1−q) = 3/16.
theorem kollisionen_alle : zaehle kollision alle = 4 := by decide

/-! ### 5b. Nur zulässige Lesarten (V = A = wahr; T und J frei)

  Hier sind nur T und J frei; Umdrehen von V oder A verließe die zulässige Menge,
  deshalb werden nur T und J gemessen. -/

theorem kollisionen_zulaessig : zaehle kollision zulaessige = 0 := by decide

-- Die Rechtsfolge hängt ganz an T (Einfluss 1), gar nicht an J.
theorem inf_folge_T_zul : einfluss folge .T zulaessige = (4, 4) := by decide
theorem inf_folge_J_zul : einfluss folge .J zulaessige = (0, 4) := by decide

-- Ob die Pseudonym-Trennung trägt, hängt je zur Hälfte an T und J (Banzhaf 1/2 · 1/2).
theorem inf_pseudo_T_zul : einfluss (erfuellt .pseudonymTrennung) .T zulaessige = (2, 4) := by decide
theorem inf_pseudo_J_zul : einfluss (erfuellt .pseudonymTrennung) .J zulaessige = (2, 4) := by decide

/-! ## 6. Warum PCA hier nichts sieht

  Über alle 16 Lesarten ist jedes Merkmal in genau 8 wahr (Varianz 1/4), und je zwei
  Merkmale sind gemeinsam in genau 4 wahr (Kovarianz 16·4 − 8·8 = 0). Die
  Kovarianzmatrix ist also (1/4)·I: isotrop, ohne Hauptachse. PCA findet keine
  ausgezeichnete Richtung — während der Einfluss oben scharf trennt
  (z. B. T: Varianz 1/4, Einfluss auf die Kollision 0; V: Varianz 1/4, Einfluss 1/2).
-/

theorem randverteilung :
    [Merkmal.V, .A, .T, .J].all (fun k => zaehle (wert k) alle == 8) = true := by decide

def paare : List (Merkmal × Merkmal) :=
  [(.V, .A), (.V, .T), (.V, .J), (.A, .T), (.A, .J), (.T, .J)]

theorem kovarianz_null :
    paare.all (fun p => 16 * zaehle (fun x => wert p.1 x && wert p.2 x) alle
                          == zaehle (wert p.1) alle * zaehle (wert p.2) alle) = true := by
  decide

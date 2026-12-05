#!/usr/bin/env bash
# Prüft den Lean-Beweis KonfliktLesarten.lean — lokal und in CI gleich.
#
#   bash formal/konflikt-lesarten/check.sh      (oder: npm run lean:check)
#   bash formal/konflikt-lesarten/check.sh --nur-laden   (nur Lean holen; Docker-Schicht)
#
# Vier Stufen, jede bricht hart ab:
#   1. Kompilieren — keine Fehler, KEINE Ausgabe (auch keine Warnung, kein `sorry`).
#   2. Axiome — kein Satz hängt an `sorryAx` oder `Lean.ofReduceBool` (native_decide);
#      erlaubt sind nur die Standardaxiome propext, Classical.choice, Quot.sound.
#   3. Gegenprobe — absichtlich falsche Aussagen MÜSSEN scheitern. Sonst prüft Lean nichts.
#   4. Gegenrechnung — pruefe.py rechnet jede Zahl unabhängig nach.
#
# Lean kommt als offizielles Release-Archiv (kein Installationsskript, kein elan),
# Version aus `lean-toolchain`, SHA-256 aus `lean-release.sha256`. Zwischenspeicher:
# $LEAN_CACHE (Standard ~/.cache/thearchitect-lean). Ein `lean` im PATH mit passender
# Version wird bevorzugt.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FILE="$HERE/KonfliktLesarten.lean"
VERSION="$(sed -E 's#^leanprover/lean4:v##' "$HERE/lean-toolchain" | tr -d '[:space:]')"
EXPECTED_SHA="$(tr -d '[:space:]' < "$HERE/lean-release.sha256")"
CACHE="${LEAN_CACHE:-$HOME/.cache/thearchitect-lean}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

say() { printf '%s\n' "$*"; }
fail() { printf 'FEHLER: %s\n' "$*" >&2; exit 1; }

# ── Lean beschaffen ──────────────────────────────────────────────────────────
LEAN=""
if command -v lean >/dev/null 2>&1 && lean --version | grep -q "version $VERSION,"; then
  LEAN="$(command -v lean)"
else
  HOME_DIR="$CACHE/lean-$VERSION-linux"
  if [ ! -x "$HOME_DIR/bin/lean" ]; then
    case "$(uname -s)-$(uname -m)" in
      Linux-x86_64) ;;
      *) fail "Automatischer Download nur für Linux x86_64. Bitte Lean $VERSION selbst in den PATH legen." ;;
    esac
    mkdir -p "$CACHE"
    ZIP="$CACHE/lean-$VERSION-linux.zip"
    say "Lade Lean $VERSION …"
    curl -sSfL -o "$ZIP" "https://github.com/leanprover/lean4/releases/download/v$VERSION/lean-$VERSION-linux.zip"
    ACTUAL_SHA="$(sha256sum "$ZIP" | cut -d' ' -f1)"
    [ "$ACTUAL_SHA" = "$EXPECTED_SHA" ] || { rm -f "$ZIP"; fail "Prüfsumme des Lean-Archivs stimmt nicht: $ACTUAL_SHA ≠ $EXPECTED_SHA"; }
    python3 -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$ZIP" "$CACHE"
    rm -f "$ZIP"
    chmod +x "$HOME_DIR/bin/"*
  fi
  LEAN="$HOME_DIR/bin/lean"
fi
say "Lean: $("$LEAN" --version)"

# `--nur-laden`: nur Lean beschaffen und prüfen, dass es startet. Für die eigene
# Docker-Schicht, damit eine Änderung am Beweis den 390-MB-Download nicht neu auslöst.
if [ "${1:-}" = "--nur-laden" ]; then exit 0; fi

# ── 1. Kompilieren ───────────────────────────────────────────────────────────
OUT="$("$LEAN" "$FILE" 2>&1)" || { printf '%s\n' "$OUT" >&2; fail "Kompilieren fehlgeschlagen."; }
[ -z "$OUT" ] || { printf '%s\n' "$OUT" >&2; fail "Lean hat Ausgaben erzeugt (Warnung oder sorry) — erwartet ist Stille."; }
THEOREMS="$(grep -oE '^theorem [A-Za-z_][A-Za-z0-9_]*' "$FILE" | awk '{print $2}')"
N="$(printf '%s\n' "$THEOREMS" | grep -c .)"
say "1/4 Kompiliert: $N Sätze, keine Ausgabe."

# ── 2. Axiome ────────────────────────────────────────────────────────────────
cp "$FILE" "$WORK/Axiome.lean"
printf '\n' >> "$WORK/Axiome.lean"
for t in $THEOREMS; do printf '#print axioms %s\n' "$t" >> "$WORK/Axiome.lean"; done
AX="$("$LEAN" "$WORK/Axiome.lean" 2>&1)" || { printf '%s\n' "$AX" >&2; fail "Axiom-Abfrage fehlgeschlagen."; }
[ "$(printf '%s\n' "$AX" | grep -c "axioms")" -eq "$N" ] || { printf '%s\n' "$AX" >&2; fail "Nicht für jeden Satz eine Axiom-Auskunft."; }
BAD="$(printf '%s\n' "$AX" | grep 'depends on axioms' | sed -E 's/.*\[(.*)\]/\1/' | tr ',' '\n' | tr -d ' ' \
       | grep -vxE 'propext|Classical\.choice|Quot\.sound' || true)"
[ -z "$BAD" ] || { printf '%s\n' "$AX" >&2; fail "Unzulässige Axiome: $BAD"; }
FREE="$(printf '%s\n' "$AX" | grep -c 'does not depend on any axioms' || true)"
say "2/4 Axiome: $FREE von $N Sätzen axiomfrei, Rest nur Standardaxiome."

# ── 3. Gegenprobe ────────────────────────────────────────────────────────────
probe() {  # $1 Name, $2 falsche Aussage samt Beweis
  cp "$FILE" "$WORK/Falsch.lean"
  printf '\n%s\n' "$2" >> "$WORK/Falsch.lean"
  if "$LEAN" "$WORK/Falsch.lean" >/dev/null 2>&1; then fail "Gegenprobe '$1' wurde akzeptiert — Lean prüft nicht, was es soll."; fi
}
probe "Einfluss J auf Rechtsfolge = 1/16" \
  'theorem falsch_inf : einfluss folge .J alle = (1, 16) := by decide'
probe "Löschen ist robust" \
  'theorem falsch_robust : ∀ t : Bool, erfuellt .loeschen ⟨true, true, t, true⟩ = true := by
  intro t; cases t <;> rfl'
probe "Kollision unter zulässiger Lesart" \
  'theorem falsch_koll : kollision ⟨true, true, false, false⟩ = true := by decide'
say "3/4 Gegenprobe: 3 falsche Aussagen abgelehnt."

# ── 4. Gegenrechnung ─────────────────────────────────────────────────────────
python3 -I "$HERE/pruefe.py" > "$WORK/pruefe.out" 2>&1 || { cat "$WORK/pruefe.out" >&2; fail "pruefe.py meldet Abweichungen."; }
say "4/4 Gegenrechnung: $(tail -1 "$WORK/pruefe.out")"
say "Lean-Beweis geprüft."

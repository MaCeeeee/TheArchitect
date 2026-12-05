#!/usr/bin/env bash
# Spiegelt den Beweis in die öffentliche Kopie (github.com/MaCeeeee/konflikt-lesarten).
#
#   bash formal/konflikt-lesarten/spiegeln.sh <pfad-zum-checkout-der-kopie>
#
# Kopiert nur die fünf Prüfdateien — die README der Kopie ist eigenständig und
# bleibt unberührt. Committet und pusht NICHT: das bleibt eine bewusste Handlung.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ZIEL="${1:?Pfad zum Checkout der öffentlichen Kopie angeben}"
[ -d "$ZIEL/.git" ] || { echo "FEHLER: $ZIEL ist kein git-Checkout." >&2; exit 1; }
DATEIEN=(KonfliktLesarten.lean check.sh pruefe.py lean-toolchain lean-release.sha256)
for f in "${DATEIEN[@]}"; do cp "$HERE/$f" "$ZIEL/$f"; done
( cd "$ZIEL" && shasum -a 256 "${DATEIEN[@]}" )
echo "Gespiegelt. Prüfen: cd $ZIEL && git diff — dann selbst committen und pushen."

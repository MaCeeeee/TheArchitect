#!/usr/bin/env python3
"""Frustrationssignale aus den eigenen Claude-Code-Sitzungen eines Tages.

Deterministischer Vorfilter fuer das Daily: liest die Sitzungsprotokolle
(~/.claude/projects/*/*.jsonl), sucht in den EIGENEN Nachrichten nach
erkennbaren Signalen und haengt an jedes Signal die naechste eigene Nachricht
an -- daraus beschreibt die Daily-Session, wie ich damit umgegangen bin.

Es wird nichts gedeutet: Das Skript meldet Signale mit Beleg (Sitzung, Uhrzeit,
kurzes Zitat). Die Interpretation macht das Daily -- und auch dort nur als
"Signal", nie als Diagnose.

Aufruf:
  python3 frust_signale.py                    # heute (Europe/Berlin), JSON
  python3 frust_signale.py --date 2026-12-04  # bestimmter Tag
  python3 frust_signale.py --md               # Markdown-Tabelle fuer das Daily

Nur Python-Standardbibliothek. Sitzungen ausserhalb dieses Rechners (Cloud-
Sitzungen, claude.ai-Chats) sind NICHT enthalten -- das Skript meldet das als Luecke.
"""
from __future__ import annotations

import argparse
import difflib
import json
import re
import sys
from dataclasses import dataclass
from datetime import date, datetime, time, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Berlin")
ZITAT_WOERTER = 15

# --- Signal-Regeln (bewusst eng, lieber ein Signal zu wenig als Rauschen) ---

UNTERBRECHUNG = "[Request interrupted by user"
ABLEHNUNG = re.compile(
    r"doesn't want to proceed|user rejected|was rejected|permission.*denied|"
    r"The user doesn't want",
    re.IGNORECASE,
)
KORREKTUR_ANFANG = re.compile(
    r"^\s*(nein|nee|stop+|halt|falsch|no|wrong|moment)\b", re.IGNORECASE
)
VORWURF = re.compile(
    r"schon wieder|immer noch|noch ?mal|zum \w+ mal|wie (oft|gesagt)|"
    r"hab(e)? ich (doch|schon|bereits|dir)|hatte ich (doch|schon|bereits|dir)|"
    r"(doch|schon|bereits) (gesagt|geschrieben|erkl(ä|ae)rt)|"
    r"(warum|wieso|weshalb) hast du|das war nicht|habe? ich nicht (gesagt|gefragt|verlangt)|"
    r"nicht gefragt|du sollst|du solltest doch|h(ö|oe)r auf|lass das|bitte nicht|"
    r"verstehst du|ohne r(ü|ue)ckfrage|nicht das,? was ich|"
    r"\bagain\b|i (already|just) (said|told)|why did you|that'?s not what",
    re.IGNORECASE,
)
BETONUNG_CAPS = re.compile(
    r"\b(NICHT|KEIN|KEINE|KEINEN|NIE|NIEMALS|IMMER|NUR|BITTE|STOP|STOPP|NEIN|"
    r"FALSCH|NOCHMAL|ALLE|SOFORT|NOT|NEVER|ONLY|STOP)\b"
)
SATZZEICHEN = re.compile(r"!{2,}|\?{2,}|\?!|!\?")
EMOJI = re.compile(r"[😤😡😠🙄😩😫🤦😑😒💢😞😕🤬]|:-?\(|>:\(")

SYSTEM_BLOCK = re.compile(r"<system-reminder>.*?</system-reminder>", re.DOTALL)
PFAD_ERWAEHNUNG = re.compile(r'@"[^"]+"|@\S+')


@dataclass
class Nachricht:
    zeit: datetime
    text: str
    sitzung: str
    projekt: str
    art: str = "text"  # text | unterbrechung | ablehnung


@dataclass
class Signal:
    zeit: str
    sitzung: str
    projekt: str
    arten: list[str]
    zitat: str
    danach: str | None = None
    signale_in_naechsten_3: int = 0
    sitzung_weitergefuehrt: bool = False


def tagesfenster(tag: date) -> tuple[datetime, datetime]:
    start = datetime.combine(tag, time.min, TZ).astimezone(timezone.utc)
    ende = datetime.combine(tag, time.max, TZ).astimezone(timezone.utc)
    return start, ende


def zitat(text: str, n: int = ZITAT_WOERTER) -> str:
    woerter = " ".join(text.split()).split(" ")
    kurz = " ".join(woerter[:n])
    return kurz + (" …" if len(woerter) > n else "")


def bereinigen(text: str) -> str:
    text = SYSTEM_BLOCK.sub("", text)
    text = PFAD_ERWAEHNUNG.sub("", text)
    return text.strip()


def eigene_nachrichten(datei: Path, start: datetime, ende: datetime) -> list[Nachricht]:
    """Liest nur Nachrichten, die ich selbst geschrieben habe (plus Abbrueche/Ablehnungen)."""
    out: list[Nachricht] = []
    projekt = datei.parent.name
    with datei.open(encoding="utf-8", errors="replace") as fh:
        for zeile in fh:
            try:
                d = json.loads(zeile)
            except json.JSONDecodeError:
                continue
            if d.get("type") != "user" or d.get("isMeta") or d.get("isSidechain"):
                continue
            ts = d.get("timestamp")
            if not ts:
                continue
            zeit = datetime.fromisoformat(ts.replace("Z", "+00:00"))
            if not (start <= zeit <= ende):
                continue
            sitzung = d.get("sessionId", datei.stem)
            inhalt = (d.get("message") or {}).get("content")
            teile = [{"type": "text", "text": inhalt}] if isinstance(inhalt, str) else (inhalt or [])
            for t in teile:
                if not isinstance(t, dict):
                    continue
                if t.get("type") == "tool_result":
                    roh = t.get("content")
                    roh = roh if isinstance(roh, str) else json.dumps(roh, ensure_ascii=False)
                    if t.get("is_error") and ABLEHNUNG.search(roh or ""):
                        out.append(Nachricht(zeit, "(Werkzeugaufruf abgelehnt)", sitzung, projekt, "ablehnung"))
                    continue
                if t.get("type") != "text":
                    continue
                text = t.get("text") or ""
                if text.startswith(UNTERBRECHUNG):
                    out.append(Nachricht(zeit, "(Antwort abgebrochen)", sitzung, projekt, "unterbrechung"))
                    continue
                if text.lstrip().startswith(("<command-", "<local-command", "Caveat:")):
                    continue
                text = bereinigen(text)
                if text:
                    out.append(Nachricht(zeit, text, sitzung, projekt))
    return out


def regeln_fuer(n: Nachricht, vorher: list[Nachricht]) -> list[str]:
    if n.art == "unterbrechung":
        return ["Abbruch"]
    if n.art == "ablehnung":
        return ["Ablehnung"]
    t = n.text
    treffer: list[str] = []
    if KORREKTUR_ANFANG.search(t):
        treffer.append("Korrektur")
    if VORWURF.search(t):
        treffer.append("Wiederholung/Vorwurf")
    if BETONUNG_CAPS.search(t):
        treffer.append("Betonung")
    if SATZZEICHEN.search(t):
        treffer.append("Satzzeichen")
    if EMOJI.search(t):
        treffer.append("Emoji")
    if len(t) > 25:
        for alt in vorher[-6:]:
            if alt.art == "text" and difflib.SequenceMatcher(None, alt.text.lower(), t.lower()).ratio() >= 0.8:
                treffer.append("Bitte wiederholt")
                break
    return treffer


def auswerten(nachrichten: list[Nachricht]) -> list[Signal]:
    nach_sitzung: dict[str, list[Nachricht]] = {}
    for n in sorted(nachrichten, key=lambda x: x.zeit):
        nach_sitzung.setdefault(n.sitzung, []).append(n)

    signale: list[Signal] = []
    for sitzung, liste in nach_sitzung.items():
        regeln = [regeln_fuer(n, liste[:i]) for i, n in enumerate(liste)]
        for i, (n, r) in enumerate(zip(liste, regeln)):
            if not r:
                continue
            # "Betonung" oder "Satzzeichen" allein sind zu schwach -- nur zusammen mit etwas anderem.
            if set(r) <= {"Betonung", "Satzzeichen"} and len(r) < 2:
                continue
            folgende = [m for m in liste[i + 1:] if m.art == "text"]
            naechste = folgende[0] if folgende else None
            signale.append(
                Signal(
                    zeit=n.zeit.astimezone(TZ).strftime("%H:%M"),
                    sitzung=sitzung[:8],
                    projekt=n.projekt,
                    arten=r,
                    zitat=zitat(n.text),
                    danach=zitat(naechste.text, 25) if naechste else None,
                    signale_in_naechsten_3=sum(1 for rr in regeln[i + 1:i + 4] if rr),
                    sitzung_weitergefuehrt=naechste is not None,
                )
            )
    return signale


def als_markdown(signale: list[Signal], sitzungen: int, nachrichten: int) -> str:
    kopf = (
        f"_Grundlage: {sitzungen} Sitzungen, {nachrichten} eigene Nachrichten (nur dieser Rechner)._\n\n"
        "| Zeit | Sitzung | Signal | Zitat | Meine nächste Nachricht | Danach |\n"
        "|---|---|---|---|---|---|\n"
    )
    if not signale:
        return kopf + "| – | – | keine Signale | – | – | – |\n"
    zeilen = []
    for s in signale:
        if not s.sitzung_weitergefuehrt:
            danach = "Sitzung endete"
        elif s.signale_in_naechsten_3:
            danach = f"weitere Signale: {s.signale_in_naechsten_3}"
        else:
            danach = "ruhig"
        zeilen.append(
            f"| {s.zeit} | {s.sitzung} | {', '.join(s.arten)} | „{s.zitat}“ | "
            f"{('„' + s.danach + '“') if s.danach else '–'} | {danach} |"
        )
    return kopf + "\n".join(zeilen) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--date", help="Tag JJJJ-MM-TT (Europe/Berlin), Standard: heute")
    ap.add_argument("--dir", default=str(Path.home() / ".claude" / "projects"), help="Ordner der Sitzungsprotokolle")
    ap.add_argument("--md", action="store_true", help="Markdown-Tabelle statt JSON")
    args = ap.parse_args()

    tag = date.fromisoformat(args.date) if args.date else datetime.now(TZ).date()
    start, ende = tagesfenster(tag)
    basis = Path(args.dir).expanduser()
    if not basis.is_dir():
        print(f"Ordner nicht gefunden: {basis}", file=sys.stderr)
        return 2

    nachrichten: list[Nachricht] = []
    for datei in basis.glob("*/*.jsonl"):
        # Grobfilter ueber Aenderungszeit: Dateien, die vor dem Tag zuletzt geschrieben wurden, ueberspringen.
        if datetime.fromtimestamp(datei.stat().st_mtime, timezone.utc) < start:
            continue
        nachrichten.extend(eigene_nachrichten(datei, start, ende))

    signale = auswerten(nachrichten)
    sitzungen = len({n.sitzung for n in nachrichten})
    texte = sum(1 for n in nachrichten if n.art == "text")

    if args.md:
        print(als_markdown(signale, sitzungen, texte))
    else:
        print(json.dumps(
            {
                "tag": tag.isoformat(),
                "sitzungen": sitzungen,
                "eigene_nachrichten": texte,
                "signale": [s.__dict__ for s in signale],
                "luecken": ["Cloud-Sitzungen und claude.ai-Chats sind nicht enthalten (nur lokale Protokolle)."],
            },
            ensure_ascii=False,
            indent=2,
        ))
    return 0


if __name__ == "__main__":
    sys.exit(main())

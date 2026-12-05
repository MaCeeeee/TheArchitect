#!/usr/bin/env python3
"""Frustrationssignale aus den eigenen Claude-Code-Sitzungen eines Tages.

Deterministischer Vorfilter fuer das Daily: liest die lokalen Sitzungsprotokolle
(~/.claude/projects/*/*.jsonl) und -- mit --events -- gespeicherte Seiten der
Session-Tools (list_sessions / list_events) fuer Cloud-Sitzungen, sucht in den EIGENEN Nachrichten nach
erkennbaren Signalen und haengt an jedes Signal die naechste eigene Nachricht
an -- daraus beschreibt die Daily-Session, wie ich damit umgegangen bin.

Es wird nichts gedeutet: Das Skript meldet Signale mit Beleg (Sitzung, Uhrzeit,
kurzes Zitat). Die Interpretation macht das Daily -- und auch dort nur als
"Signal", nie als Diagnose.

Aufruf:
  python3 frust_signale.py                    # heute (Europe/Berlin), JSON
  python3 frust_signale.py --date 2026-12-04  # bestimmter Tag
  python3 frust_signale.py --md               # Markdown-Tabelle fuer das Daily
  python3 frust_signale.py --md --events DIR  # plus Cloud-Sitzungen (siehe README.md)

Nur Python-Standardbibliothek. Ohne --events fehlen Cloud-Sitzungen; claude.ai-Chats
fehlen immer -- das Skript meldet beides als Luecke.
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
    r"schon wieder|immer noch|zum \w+ mal|wie (oft|gesagt)|"
    r"hab(e)? ich (doch|schon|bereits|dir)|hatte ich (doch|schon|bereits|dir)|"
    r"(doch|schon|bereits) (gesagt|geschrieben|erkl(ä|ae)rt)|"
    r"(warum|wieso|weshalb) hast du|das war nicht|habe? ich nicht (gesagt|gefragt|verlangt)|"
    r"nicht gefragt|du sollst|du solltest doch|h(ö|oe)r auf|lass das|bitte nicht|"
    r"verstehst du|ohne r(ü|ue)ckfrage|nicht das,? was ich|"
    r"\bagain\b|i (already|just) (said|told)|why did you|that'?s not what",
    re.IGNORECASE,
)
# Schwach: im Deutschen meist neutral ("pruef das nochmal") -- zaehlt nur zusammen mit einem anderen Merkmal.
NOCHMAL = re.compile(r"\bnoch ?mal\b", re.IGNORECASE)
BETONUNG_CAPS = re.compile(
    r"\b(NICHT|KEIN|KEINE|KEINEN|NIE|NIEMALS|IMMER|NUR|BITTE|STOP|STOPP|NEIN|"
    r"FALSCH|NOCHMAL|ALLE|SOFORT|NOT|NEVER|ONLY|STOP)\b"
)
SATZZEICHEN = re.compile(r"!{2,}|\?{2,}|\?!|!\?")
EMOJI = re.compile(r"[😤😡😠🙄😩😫🤦😑😒💢😞😕🤬]|:-?\(|>:\(")

# Von Claude Code eingefuegte Zusammenfassung nach einer Kontext-Komprimierung -- nicht von mir.
KOMPRIMIERUNG = re.compile(r"^\s*This session is being continued from a previous conversation")

SYSTEM_BLOCK = re.compile(r"<system-reminder>.*?</system-reminder>", re.DOTALL)
PFAD_ERWAEHNUNG = re.compile(r'@"[^"]+"|@\S+')


@dataclass
class Nachricht:
    zeit: datetime
    text: str
    sitzung: str
    projekt: str
    art: str = "text"  # text | unterbrechung | ablehnung
    quelle: str = "lokal"  # lokal | cloud


@dataclass
class Signal:
    zeit: str
    sitzung: str
    projekt: str
    quelle: str
    arten: list[str]
    ausloeser: list[str]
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


def teile_lesen(inhalt, zeit: datetime, sitzung: str, projekt: str, *, mensch: bool, quelle: str) -> list[Nachricht]:
    """Zerlegt den Inhalt einer user-Nachricht. `mensch=False`: nur Abbrueche/Ablehnungen, kein Freitext."""
    out: list[Nachricht] = []
    teile = [{"type": "text", "text": inhalt}] if isinstance(inhalt, str) else (inhalt or [])
    for t in teile:
        if not isinstance(t, dict):
            continue
        if t.get("type") == "tool_result":
            roh = t.get("content")
            roh = roh if isinstance(roh, str) else json.dumps(roh, ensure_ascii=False)
            if t.get("is_error") and ABLEHNUNG.search(roh or ""):
                out.append(Nachricht(zeit, "(Werkzeugaufruf abgelehnt)", sitzung, projekt, "ablehnung", quelle))
            continue
        if t.get("type") != "text":
            continue
        text = t.get("text") or ""
        if text.startswith(UNTERBRECHUNG):
            out.append(Nachricht(zeit, "(Antwort abgebrochen)", sitzung, projekt, "unterbrechung", quelle))
            continue
        if not mensch or KOMPRIMIERUNG.match(text) or text.lstrip().startswith(
            ("<command-", "<local-command", "Caveat:", "<task-notification>")
        ):
            continue
        text = bereinigen(text)
        if text:
            out.append(Nachricht(zeit, text, sitzung, projekt, "text", quelle))
    return out


def json_bloecke(text: str):
    """Findet alle {"ccr": ...}-Objekte in einer Datei -- auch wenn Text oder Tags drumherum stehen."""
    dec = json.JSONDecoder()
    pos = 0
    while True:
        i = text.find('{"ccr"', pos)
        if i < 0:
            return
        try:
            obj, ende = dec.raw_decode(text, i)
        except json.JSONDecodeError:
            pos = i + 1
            continue
        yield obj.get("ccr", obj)
        pos = ende


def cloud_nachrichten(ordner: Path, start: datetime, ende: datetime) -> tuple[list[Nachricht], dict[str, str]]:
    """Liest gespeicherte Seiten von list_sessions (Titel) und list_events (Nachrichten).

    Eine list_events-Seite gehoert zu genau einer Sitzung. Werkzeugergebnisse tragen darin aber die
    interne Container-ID statt der `session_...`-ID meiner Nachrichten. Damit Abbrueche und Ablehnungen
    bei der richtigen Sitzung landen, wird jede andere ID einer Seite auf deren `session_...`-ID abgebildet.
    """
    titel: dict[str, str] = {}
    roh: list[tuple[int, dict]] = []  # (Seitennummer, Ereignis)
    seiten_ids: list[set[str]] = []
    for datei in sorted(p for p in ordner.rglob("*") if p.is_file()):
        for block in json_bloecke(datei.read_text(encoding="utf-8", errors="replace")):
            ids: set[str] = set()
            for e in block.get("data") or []:
                if not isinstance(e, dict):
                    continue
                if "id" in e and "title" in e:
                    titel[e["id"]] = e.get("title") or ""
                    continue
                u = e.get("user")
                if isinstance(u, dict):
                    c = u.get("internal_anthropic_catchall", u)
                    if c.get("session_id"):
                        ids.add(c["session_id"])
                    roh.append((len(seiten_ids), e))
            seiten_ids.append(ids)

    abbildung: dict[str, str] = {}
    for ids in seiten_ids:
        haupt = [i for i in ids if i.startswith("session_")]
        if len(haupt) == 1:
            for i in ids - {haupt[0]}:
                abbildung.setdefault(i, haupt[0])

    out: list[Nachricht] = []
    for _, e in roh:
        c = e["user"].get("internal_anthropic_catchall", e["user"])
        ts = c.get("timestamp") or e.get("created_at")
        sitzung = c.get("session_id")
        if not ts or not sitzung:
            continue
        # Ereignisse von Unteragenten (Agent-Tool) gehoeren nicht zu meinem Gespraech.
        if c.get("agent_id") or c.get("parent_tool_use_id"):
            continue
        sitzung = abbildung.get(sitzung, sitzung)
        zeit = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if not (start <= zeit <= ende):
            continue
        # Eigene Nachricht: vom Client gesendet (client_platform). Hook-Meldungen (isSynthetic),
        # wiedergegebene Benachrichtigungen (isReplay/origin) und Werkzeugergebnisse zaehlen nicht.
        mensch = (
            bool(c.get("client_platform"))
            and not c.get("isSynthetic")
            and not c.get("isReplay")
            and c.get("tool_use_result") is None
        )
        inhalt = (c.get("message") or {}).get("content")
        out.extend(teile_lesen(inhalt, zeit, sitzung, "cloud", mensch=mensch, quelle="cloud"))
    return out, titel


def entdoppeln(nachrichten: list[Nachricht]) -> list[Nachricht]:
    """Gleiche Nachricht in beiden Quellen (z. B. Remote Control) und doppelt gespeicherte Seiten nur einmal zaehlen."""
    gesehen: dict[tuple[str, str], list[datetime]] = {}
    out: list[Nachricht] = []
    for n in sorted(nachrichten, key=lambda x: (x.quelle != "lokal", x.zeit)):
        schluessel = (n.art, " ".join(n.text.split()))
        zeiten = gesehen.setdefault(schluessel, [])
        if any(abs((n.zeit - z).total_seconds()) <= 120 for z in zeiten):
            continue
        zeiten.append(n.zeit)
        out.append(n)
    return out


def kurz_id(sitzung: str) -> str:
    # Cloud-IDs teilen einen langen gemeinsamen Anfang -- dort das Ende nehmen.
    return sitzung[-8:] if sitzung.startswith("session_") else sitzung[:8]


def kuerzen(text: str, n: int = 40) -> str:
    return text if len(text) <= n else text[: n - 1].rsplit(" ", 1)[0] + "…"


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
            if d.get("type") != "user" or d.get("isMeta") or d.get("isSidechain") or d.get("isCompactSummary"):
                continue
            ts = d.get("timestamp")
            if not ts:
                continue
            zeit = datetime.fromisoformat(ts.replace("Z", "+00:00"))
            if not (start <= zeit <= ende):
                continue
            sitzung = d.get("sessionId", datei.stem)
            inhalt = (d.get("message") or {}).get("content")
            out.extend(teile_lesen(inhalt, zeit, sitzung, projekt, mensch=True, quelle="lokal"))
    return out


SCHWACH = {"Betonung", "Satzzeichen", "nochmal"}


def regeln_fuer(n: Nachricht, vorher: list[Nachricht]) -> list[tuple[str, str]]:
    """Liefert (Signalart, ausloesende Stelle) -- die Stelle ist der Beleg im Daily."""
    if n.art == "unterbrechung":
        return [("Abbruch", "")]
    if n.art == "ablehnung":
        return [("Ablehnung", "")]
    t = n.text
    treffer: list[tuple[str, str]] = []
    for art, muster in (
        ("Korrektur", KORREKTUR_ANFANG),
        ("Wiederholung/Vorwurf", VORWURF),
        ("Betonung", BETONUNG_CAPS),
        ("nochmal", NOCHMAL),
        ("Satzzeichen", SATZZEICHEN),
        ("Emoji", EMOJI),
    ):
        m = muster.search(t)
        if m:
            treffer.append((art, m.group(0).strip()))
    if len(t) > 25:
        for alt in vorher[-6:]:
            if alt.art == "text" and difflib.SequenceMatcher(None, alt.text.lower(), t.lower()).ratio() >= 0.8:
                treffer.append(("Bitte wiederholt", "wie " + alt.zeit.astimezone(TZ).strftime("%H:%M")))
                break
    return treffer


def auswerten(nachrichten: list[Nachricht], titel: dict[str, str] | None = None) -> list[Signal]:
    titel = titel or {}
    nach_sitzung: dict[str, list[Nachricht]] = {}
    for n in sorted(nachrichten, key=lambda x: x.zeit):
        nach_sitzung.setdefault(n.sitzung, []).append(n)

    signale: list[Signal] = []
    for sitzung, liste in nach_sitzung.items():
        regeln = [regeln_fuer(n, liste[:i]) for i, n in enumerate(liste)]
        for i, (n, r) in enumerate(zip(liste, regeln)):
            if not r:
                continue
            arten = [a for a, _ in r]
            # Schwache Merkmale allein reichen nicht -- nur zusammen mit etwas anderem.
            if set(arten) <= SCHWACH and len(arten) < 2:
                continue
            folgende = [m for m in liste[i + 1:] if m.art == "text"]
            naechste = folgende[0] if folgende else None
            signale.append(
                Signal(
                    zeit=n.zeit.astimezone(TZ).strftime("%H:%M"),
                    sitzung=f"{kuerzen(titel[sitzung])} ({kurz_id(sitzung)})" if titel.get(sitzung) else kurz_id(sitzung),
                    projekt=n.projekt,
                    quelle=n.quelle,
                    arten=arten,
                    ausloeser=[f"{a}: {b}" if b else a for a, b in r],
                    zitat=zitat(n.text),
                    danach=zitat(naechste.text, 25) if naechste else None,
                    # Wirkung: Signale in meinen naechsten 3 Nachrichten, aber nur innerhalb von 30 Minuten.
                    signale_in_naechsten_3=sum(
                        1 for m, rr in zip(liste[i + 1:i + 4], regeln[i + 1:i + 4])
                        if rr and (m.zeit - n.zeit).total_seconds() <= 1800
                    ),
                    sitzung_weitergefuehrt=naechste is not None,
                )
            )
    return signale


def als_markdown(signale: list[Signal], grundlage: str, luecken: list[str]) -> str:
    kopf = (
        f"_Grundlage: {grundlage}._" + (f" _Lücken: {' '.join(luecken)}_" if luecken else "") + "\n\n"
        "| Zeit | Sitzung | Signal: ausgelöst durch | Zitat | Meine nächste Nachricht | Danach |\n"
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
            f"| {s.zeit} | {s.sitzung}{' ☁︎' if s.quelle == 'cloud' else ''} | {'; '.join(s.ausloeser)} | „{s.zitat}“ | "
            f"{('„' + s.danach + '“') if s.danach else '–'} | {danach} |"
        )
    return kopf + "\n".join(zeilen) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--date", help="Tag JJJJ-MM-TT (Europe/Berlin), Standard: heute")
    ap.add_argument("--dir", default=str(Path.home() / ".claude" / "projects"), help="Ordner der lokalen Sitzungsprotokolle")
    ap.add_argument("--events", help="Ordner mit gespeicherten Seiten von list_sessions/list_events (Cloud-Sitzungen)")
    ap.add_argument("--md", action="store_true", help="Markdown-Tabelle statt JSON")
    args = ap.parse_args()

    tag = date.fromisoformat(args.date) if args.date else datetime.now(TZ).date()
    start, ende = tagesfenster(tag)
    luecken: list[str] = []

    nachrichten: list[Nachricht] = []
    basis = Path(args.dir).expanduser()
    if basis.is_dir():
        for datei in basis.glob("*/*.jsonl"):
            # Grobfilter: Dateien, die vor dem Tag zuletzt geschrieben wurden, ueberspringen.
            if datetime.fromtimestamp(datei.stat().st_mtime, timezone.utc) < start:
                continue
            nachrichten.extend(eigene_nachrichten(datei, start, ende))
    else:
        luecken.append(f"Lokale Protokolle nicht gefunden ({basis}).")

    titel: dict[str, str] = {}
    if args.events:
        ordner = Path(args.events).expanduser()
        if not ordner.is_dir():
            print(f"Ordner nicht gefunden: {ordner}", file=sys.stderr)
            return 2
        cloud, titel = cloud_nachrichten(ordner, start, ende)
        nachrichten.extend(cloud)
    else:
        luecken.append("Cloud-Sitzungen nicht enthalten (ohne --events).")
    luecken.append("claude.ai-Chats nicht enthalten.")

    nachrichten = entdoppeln(nachrichten)
    signale = auswerten(nachrichten, titel)

    def zaehlen(quelle: str) -> tuple[int, int]:
        ns = [n for n in nachrichten if n.quelle == quelle]
        return len({n.sitzung for n in ns}), sum(1 for n in ns if n.art == "text")

    (s_lokal, t_lokal), (s_cloud, t_cloud) = zaehlen("lokal"), zaehlen("cloud")
    grundlage = (
        f"{s_lokal} lokale + {s_cloud} Cloud-Sitzungen, "
        f"{t_lokal + t_cloud} eigene Nachrichten"
    )

    if args.md:
        print(als_markdown(signale, grundlage, luecken))
    else:
        print(json.dumps(
            {
                "tag": tag.isoformat(),
                "grundlage": grundlage,
                "signale": [s.__dict__ for s in signale],
                "luecken": luecken,
            },
            ensure_ascii=False,
            indent=2,
        ))
    return 0


if __name__ == "__main__":
    sys.exit(main())

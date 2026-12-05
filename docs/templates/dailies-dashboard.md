---
tags: [dashboard]
---
%%
Dashboard für die Dailies. Ins Obsidian-Vault kopieren; braucht das Community-Plugin „Dataview".
Ordner anpassen, falls die Dailies nicht in "10 Daily Notes" liegen.
Funktioniert für Dailies nach docs/templates/daily-vorlage.md (Felder `seit::`, `frust_signale`, …);
ältere Dailies ohne diese Felder tauchen in den Abfragen einfach nicht auf.
%%

# Dailies — Dashboard

## 🔴 Offene Schleifen älter als 14 Tage

```dataview
TABLE WITHOUT ID
  T.text AS "Schleife",
  T.seit AS "offen seit",
  date(today) - T.seit AS "Alter",
  T.ziel AS "Ziel",
  file.link AS "zuletzt in"
FROM "10 Daily Notes"
FLATTEN file.tasks AS T
WHERE T.status = " " AND T.seit AND T.seit <= date(today) - dur(14 days)
SORT T.seit ASC
```

> Entscheiden statt mitschleppen: erledigen, mit Grund verwerfen (`- [-]`) oder bewusst neu terminieren.

## Alle offenen Schleifen nach Ziel

```dataview
TABLE WITHOUT ID
  default(T.ziel, "ohne Ziel") AS "Ziel",
  T.text AS "Schleife",
  date(today) - T.seit AS "Alter",
  file.link AS "zuletzt in"
FROM "10 Daily Notes"
FLATTEN file.tasks AS T
WHERE T.status = " " AND T.seit
SORT default(T.ziel, "zzz") ASC, T.seit ASC
```

## 📈 Verlauf der letzten 14 Dailies

```dataview
TABLE WITHOUT ID
  file.link AS "Tag",
  geliefert AS "geliefert",
  offene_schleifen AS "offen",
  frust_signale AS "Frust",
  ziele AS "Ziele"
FROM "10 Daily Notes"
WHERE offene_schleifen != null
SORT date DESC
LIMIT 14
```

## 😤 Tage mit Frustrationssignalen

```dataview
TABLE WITHOUT ID
  file.link AS "Tag",
  frust_signale AS "Signale"
FROM "10 Daily Notes"
WHERE frust_signale > 0
SORT date DESC
LIMIT 20
```

> Wiederkehrende Auslöser stehen in den Dailies unter „Muster heute“. Wiederholt sich einer, wird daraus eine Regel für CLAUDE.md.

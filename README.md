# 🐼 Red Panda Poker

Planning Poker fürs Refinement – ohne Werbung, im Rote-Panda-Design.

**Live:** https://tibar-collab.github.io/red-panda-poker/

## So funktioniert's

1. Link öffnen (Standardraum `team`, eigener Raum über `…/#/mein-raum`).
2. Namen eingeben, optional „nur zuschauen“.
3. Alle wählen verdeckt eine Karte (Fibonacci: 0, ½, 1, 2, 3, 5, 8, 13, 21, ?, ☕).
4. Jeder darf **Karten aufdecken** → Durchschnitt, Spanne, Verteilung.
   Niedrigste Karte grün, höchste gelb umrandet. Bei Einigkeit jubelt der Panda.
5. **Neue Runde** setzt alle Karten und das Ticket-Feld zurück.

## Technik

- **Angular 22** (Standalone Components, Signals, zoneless)
- **Supabase REST-API (normales HTTPS)** – bewusst *ohne* WebSockets, weil
  Firmen-Proxys WebSockets oft blockieren:
  - Jeder Teilnehmer hat einen Eintrag in der Tabelle `poker_members`
    (Raum, Name, gewählt ja/nein, Karte erst nach dem Aufdecken, Rundenstand).
  - Alle Clients fragen den Raum ca. jede Sekunde ab und schreiben ihren
    Eintrag bei Änderungen sofort, sonst alle 8 s als Lebenszeichen.
    Wer 25 s kein Lebenszeichen sendet, gilt als gegangen.
  - Die „neueste“ Runde gewinnt (höchste Rundennummer, dann jüngster
    Zeitstempel) – so übernehmen Nachzügler automatisch den aktuellen Stand.
  - Einträge älter als 1 Tag löscht ein Datenbank-Trigger automatisch.
- **GitHub Pages** – Deployment per GitHub Actions bei jedem Push auf `main`.
- Ein zweiter Workflow pingt Supabase alle 3 Tage, damit das kostenlose
  Projekt nicht pausiert wird.

Supabase-Projekt: `red-panda-poker` (Region Frankfurt). URL und
Publishable Key stehen in `src/app/config.ts` – der Key ist öffentlich gedacht.

### Wichtige Dateien

| Datei | Inhalt |
|---|---|
| `src/app/poker.service.ts` | Synchronisierung (Abfrage-Schleife, Runden-Zustand, Auswertung) |
| `src/app/room/` | Spieltisch, Kartenhand, Ergebnis |
| `src/app/join/` | Anmeldung mit Namen |
| `src/app/panda/` | Maskottchen als SVG mit Stimmungen |
| `src/app/config.ts` | Supabase-Zugang, Kartendeck, Standardraum |
| `src/styles.scss` | Farbwelt & globale Styles |

## Lokal entwickeln

```bash
npm install
npm start        # http://localhost:4200
```

Mehrere Spieler testen: dieselbe URL in mehreren Tabs/Fenstern öffnen.

## Hinweis

Wer den Link kennt, kann den Raum betreten. Es gibt keine Anmeldung;
gespeichert werden nur Anzeigename und Karte, nach spätestens einem Tag wird
alles automatisch gelöscht.

**Netzwerkprobleme?** `…/red-panda-poker/check.html` prüft, welche Dienste aus
dem aktuellen Netz erreichbar sind.

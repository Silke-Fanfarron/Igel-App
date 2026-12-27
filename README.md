# Igel-Pflegebuch

Web-App für eine Wildigel-Pflegestelle: Igel aufnehmen, Gewichte, Medikamente, Tagebuch, Tierarztbefunde, Fotos, PDF-Bericht und Datensicherung.

## Wichtig: Wo die App läuft

Die App läuft als **Claude Artifact**. Datenbank, Foto-Speicher und Downloads stellt Claude bereit.
Dieses Repository enthält nur den **Quellcode**. Öffnet man `index.html` direkt oder über GitHub Pages, kann die App **nichts speichern**.

Die eingetragenen Daten (Igel, Fotos, Befunde) liegen **nicht** in diesem Repository.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Die komplette App (Oberfläche, Logik, Datenzugriff) |

## Datenmodell

```
igel/{id}                  Stammdaten, letztes Gewicht, nächste Wiedervorlage
igel/{id}/eintraege/{id}   typ: gewicht | tagebuch | tierarzt | foto
meds/{id}                  Medikamentenplan inkl. erfasster Gaben
```

## Benötigte Claude-Funktionen

- `db` (Lesen und Schreiben erst ab Berechtigung "interact")
- `assets` (Fotos)
- `downloads` (PDF und Sicherung)

## Regeln

- Keine Passwörter, API-Keys oder persönlichen Daten in den Quellcode.
- Änderungen am Datenmodell müssen bestehende Einträge weiter lesen können.

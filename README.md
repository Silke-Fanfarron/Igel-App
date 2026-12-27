# Igel-Pflegebuch

PWA für eine Wildigel-Pflegestelle: Igel, Gewichte, Medikamente, Tagebuch, Tierarztbefunde, Fotos, PDF-Bericht, Datensicherung.

**Technik:** HTML, CSS und JavaScript ohne Build-Schritt · Supabase (Datenbank, Anmeldung, Fotos, Region Frankfurt) · Vercel (Hosting)

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html`, `styles.css` | Grundgerüst und Aussehen |
| `js/config.js` | Supabase-Adresse und öffentlicher Schlüssel |
| `js/daten.js` | **Einzige** Stelle, die mit Supabase spricht |
| `js/formulare.js` | Eingabedialoge |
| `js/ansichten.js` | Seiten: Heute, Igel, Details, Mehr, Anmeldung |
| `js/export.js` | PDF-Bericht und Datensicherung |
| `js/app.js` | Start, Navigation, Zustand |
| `js/helfer.js` | Kleine Hilfsfunktionen |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installierbarkeit als App |
| `vercel.json` | Sicherheits-Header |
| `supabase/migrations/` | Datenbankschema |
| `vendor/`, `fonts/` | Fremdbibliotheken und Schriften in fester Version |

Versionen: supabase-js 2.120.0, Chart.js 4.5.1, jsPDF 4.2.1, jsPDF-AutoTable 5.0.9

## Zugänge verwalten

1. Supabase → Authentication → Users → „Add user“ (E-Mail und Passwort, „Auto Confirm User“).
2. Konto freischalten (SQL Editor):

```sql
insert into public.mitglieder (user_id, name)
select id, 'Vorname' from auth.users where email = 'adresse@example.org';
```

3. Zugriff entziehen: Zeile aus `mitglieder` löschen.

Ohne Eintrag in `mitglieder` sieht ein Konto keine Daten.

## Regeln

- Niemals den `service_role`- oder Secret-Key in dieses Repository schreiben.
- Datenbankänderungen nur als **neue** Datei in `supabase/migrations/`; alte Dateien nicht ändern.
- Jede neue Tabelle braucht Row Level Security.
- Nach Änderungen an App-Dateien ist nichts weiter nötig: Vercel veröffentlicht jeden Push auf `main`.

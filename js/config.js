"use strict";
/* Verbindung zu Supabase.
   Der "publishable key" ist ausdrücklich für den Browser gedacht und darf sichtbar sein.
   Den Schutz übernehmen Anmeldung und Zugriffsregeln (Row Level Security) in der Datenbank.
   NIEMALS hier eintragen: den "secret key" oder "service_role key". */
const CONFIG = {
  url: 'https://bkohyztiblffhyyjccoo.supabase.co',
  key: 'sb_publishable_OTT2srEEorFp2x7gKW3IlA__e1XmadO',
};

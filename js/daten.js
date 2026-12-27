"use strict";
/* Datenzugriff: Nur diese Datei spricht mit Supabase.
   Sie übersetzt zwischen Datenbank-Spalten (start_datum) und App-Feldern (start). */
const Daten = (() => {
  const sb = window.supabase.createClient(CONFIG.url, CONFIG.key);
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  /* Supabase liefert höchstens 1000 Zeilen pro Abfrage, daher seitenweise laden */
  async function alle(abfrage){
    let out = [];
    for (let von = 0;; von += 1000){
      const teil = ok(await abfrage().range(von, von+999));
      out = out.concat(teil);
      if (teil.length < 1000) return out;
    }
  }
  const leer = v => v === '' || v === undefined ? null : v;

  /* App-Feld -> Spalte */
  const IGEL = { name:'name', status:'status', aufnahme:'aufnahme', geschlecht:'geschlecht', alter:'alter_gruppe', fundort:'fundort', umstaende:'umstaende', merkmale:'merkmale', finder:'finder', endeDatum:'ende_datum', endeOrt:'ende_ort', endeNotiz:'ende_notiz', foto:'foto_pfad' };
  const EINTRAG = { typ:'typ', zeit:'zeit', g:'g', notiz:'notiz', fressen:'fressen', kot:'kot', temp:'temp', praxis:'praxis', befund:'befund', behandlung:'behandlung', probe:'probe', wieder:'wieder', asset:'foto_pfad' };
  const MED = { igelId:'igel_id', name:'name', dosis:'dosis', zeiten:'zeiten', intervall:'intervall', start:'start_datum', ende:'ende_datum', hinweis:'hinweis', beendet:'beendet' };
  const zurDb = (map, o) => Object.fromEntries(Object.entries(map).filter(([k]) => k in o).map(([k,c]) => [c, leer(o[k])]));
  const ausDb = (map, r) => Object.fromEntries([['id', r.id], ...Object.entries(map).map(([k,c]) => [k, r[c]])]);
  const eintrag = r => ({ ...ausDb(EINTRAG, r), zeit: r.zeit.slice(0,16) });

  async function uebersicht(){
    const [igel, gewichte, meds, gaben, mitglieder] = await Promise.all([
      alle(() => sb.from('igel').select('*').order('id')),
      alle(() => sb.from('letzte_gewichte').select('*').order('igel_id').order('rang')),
      alle(() => sb.from('medikamente').select('*').order('id')),
      alle(() => sb.from('gaben').select('*').gte('datum', addDays(today(),-1)).order('medikament_id').order('datum').order('zeit')),
      sb.from('mitglieder').select('user_id,name').then(ok),
    ]);
    const gew = (id, rang) => { const x = gewichte.find(w => w.igel_id === id && Number(w.rang) === rang); return x ? { zeit:x.zeit.slice(0,16), g:x.g } : null; };
    const namen = Object.fromEntries(mitglieder.map(m => [m.user_id, m.name]));
    const medListe = meds.map(r => ({ ...ausDb(MED, r), gaben:{} }));
    mischeGaben(medListe, gaben, namen);
    return {
      namen,
      meds: medListe,
      igel: igel.map(r => ({ ...ausDb(IGEL, r), gw:gew(r.id,1), gwVor:gew(r.id,2), termin: r.termin_datum ? { d:r.termin_datum, praxis:r.termin_praxis, von:r.termin_eintrag } : null })),
    };
  }
  function mischeGaben(meds, gaben, namen){
    for (const g of gaben){
      const m = meds.find(x => x.id === g.medikament_id);
      if (m) m.gaben[g.datum + '_' + g.zeit.replace(':','')] = { s:g.status, t:timeStr(new Date(g.erfasst_am)), wer:namen[g.von] || '' };
    }
  }
  /* Alles zu einem Igel: Einträge und die komplette Gaben-Historie */
  async function details(igelId, meds, namen){
    const eintraege = (await alle(() => sb.from('eintraege').select('*').eq('igel_id', igelId).order('id'))).map(eintrag);
    const ids = meds.filter(m => m.igelId === igelId).map(m => m.id);
    if (ids.length) mischeGaben(meds, await alle(() => sb.from('gaben').select('*').in('medikament_id', ids).order('medikament_id').order('datum').order('zeit')), namen);
    return eintraege;
  }

  return {
    uebersicht, details,
    async igelAnlegen(o){ return ok(await sb.from('igel').insert(zurDb(IGEL,o)).select('id').single()).id; },
    async igelAendern(id, o){
      const row = zurDb(IGEL, o);
      if ('termin' in o) Object.assign(row, { termin_datum:o.termin?.d || null, termin_praxis:leer(o.termin?.praxis), termin_eintrag:o.termin?.von || null });
      ok(await sb.from('igel').update(row).eq('id', id));
    },
    async igelLoeschen(id){
      const fotos = ok(await sb.from('eintraege').select('foto_pfad').eq('igel_id', id).eq('typ','foto'));
      if (fotos.length) ok(await sb.storage.from('fotos').remove(fotos.map(f => f.foto_pfad)));
      ok(await sb.from('igel').delete().eq('id', id));   // Einträge und Medikamente werden mitgelöscht
    },
    async eintragSpeichern(igelId, o){
      const row = { ...zurDb(EINTRAG,o), igel_id:igelId };
      const q = o.id ? sb.from('eintraege').update(row).eq('id', o.id) : sb.from('eintraege').insert(row);
      return ok(await q.select('id').single()).id;
    },
    async eintragLoeschen(e){
      if (e.typ === 'foto') ok(await sb.storage.from('fotos').remove([e.asset]));
      ok(await sb.from('eintraege').delete().eq('id', e.id));
    },
    async medSpeichern(id, o){
      const row = zurDb(MED, o);
      ok(await (id ? sb.from('medikamente').update(row).eq('id', id) : sb.from('medikamente').insert(row)));
    },
    async medLoeschen(id){ ok(await sb.from('medikamente').delete().eq('id', id)); },
    /* Rückgabe false: jemand anderes hat diese Gabe schon erfasst */
    async gabeSetzen(medId, datum, zeit, status){
      if (!status){ ok(await sb.from('gaben').delete().eq('medikament_id', medId).eq('datum', datum).eq('zeit', zeit)); return true; }
      const { error } = await sb.from('gaben').insert({ medikament_id:medId, datum, zeit, status });
      if (error?.code === '23505') return false;
      if (error) throw error;
      return true;
    },
    async fotoHochladen(igelId, blob){
      const pfad = `${igelId}/${crypto.randomUUID()}.jpg`;
      ok(await sb.storage.from('fotos').upload(pfad, blob, { contentType:'image/jpeg' }));
      return pfad;
    },
    /* Fotos sind privat: Anzeige nur über zeitlich begrenzte Links */
    async fotoLinks(pfade){
      if (!pfade.length) return [];
      return ok(await sb.storage.from('fotos').createSignedUrls(pfade, 3600)).map(x => [x.path, x.signedUrl]);
    },
    async fotoDatei(pfad){ return ok(await sb.storage.from('fotos').download(pfad)); },
    async allesExportieren(){
      const out = {};
      for (const [t,sort] of [['igel','id'],['eintraege','id'],['medikamente','id'],['gaben','medikament_id']]) out[t] = await alle(() => sb.from(t).select('*').order(sort));
      return out;
    },
    beiAnmeldung(fn){ sb.auth.onAuthStateChange((_e, s) => setTimeout(() => fn(s), 0)); },
    async anmelden(email, password){ const { error } = await sb.auth.signInWithPassword({ email, password }); return error; },
    async abmelden(){ await sb.auth.signOut(); },
    async passwortAendern(password){ const { error } = await sb.auth.updateUser({ password }); return error; },
    async istFreigeschaltet(userId){ return ok(await sb.from('mitglieder').select('user_id').eq('user_id', userId)).length > 0; },
  };
})();

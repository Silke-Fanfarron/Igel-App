"use strict";
/* Start, Anmeldung, Navigation und Zustand */
const S = { user:null, igel:[], meds:[], namen:{}, entries:[], ready:{ data:false, entries:false },
            tab:'gewicht', filter:'aktiv', detailId:null, error:'', gesperrt:false, chart:null };
const igelById = id => S.igel.find(i => i.id === id);
/* Neueste zuerst */
const byTime = (a,b) => (b.zeit||'').localeCompare(a.zeit||'') || String(b.id).localeCompare(String(a.id));
const entriesOf = typ => S.entries.filter(e => e.typ === typ).sort(byTime);

const links = new Map();   // Foto-Pfad -> zeitlich begrenzter Link
const fotoUrl = pfad => links.get(pfad)?.url || '';
async function ladeFotoLinks(){
  const pfade = [...new Set([...S.igel.map(i => i.foto), ...S.entries.map(e => e.asset)].filter(p => p && !(links.get(p)?.bis > Date.now())))];
  for (const [pfad,url] of await Daten.fotoLinks(pfade)) links.set(pfad, { url, bis: Date.now() + 50*60e3 });
}

let ladeNr = 0;
/* Holt den aktuellen Stand. Ältere, langsamere Antworten werden verworfen. */
async function neuLaden(){
  if (!S.user || S.gesperrt) return;
  const nr = ++ladeNr, id = S.detailId;
  try {
    const u = await Daten.uebersicht();
    const entries = id ? await Daten.details(id, u.meds, u.namen) : [];
    if (nr !== ladeNr) return;
    Object.assign(S, u, { entries, error:'' }); S.ready = { data:true, entries:true };
    render();
    await ladeFotoLinks().then(render).catch(e => console.error(e));
  } catch(e){
    console.error(e);
    if (nr !== ladeNr) return;
    S.error = 'Keine Verbindung zur Datenbank. Die Anzeige ist eventuell nicht aktuell.';
    render();
  }
}

function route(){
  const r = location.hash.slice(1) || 'heute';
  const id = r.startsWith('igel-') ? r.slice(5) : null;
  if (id !== S.detailId){
    S.detailId = id; S.entries = []; S.ready.entries = false; S.tab = 'gewicht';
    window.scrollTo(0,0);
  }
  if ($('dlg').open) closeDialog();
  render(); neuLaden();
}

function render(){
  const r = location.hash.slice(1) || 'heute';
  const nav = r.startsWith('igel') ? 'igel' : r === 'mehr' ? 'mehr' : 'heute';
  document.querySelector('nav').hidden = !S.user || S.gesperrt;
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav===nav ? a.setAttribute('aria-current','page') : a.removeAttribute('aria-current'));
  let view;
  if (!S.user){ if ($('email')) return; view = viewLogin(); }
  else if (S.gesperrt) view = [h('h1',{},'Noch nicht freigeschaltet'), h('p',{},'Dein Konto hat noch keinen Zugriff auf die Pflegestelle.'), h('div',{class:'row'}, h('button',{class:'primary',onclick:()=>location.reload()},'Erneut prüfen'), h('button',{onclick:()=>Daten.abmelden()},'Abmelden'))];
  else if (!S.ready.data) view = [h('h1',{},'Igel-Pflegebuch'), S.error ? h('div',{class:'stack'}, h('div',{class:'banner'},S.error), h('button',{onclick:neuLaden},'Erneut versuchen')) : loading()];
  else {
    if (S.detailId) view = igelById(S.detailId) ? viewDetail(igelById(S.detailId)) : [h('h1',{},'Igel nicht gefunden'), h('a',{href:'#igel'},'Zur Liste')];
    else view = nav==='igel' ? viewList() : nav==='mehr' ? viewMehr() : viewHeute();
    if (S.error) view = [h('div',{class:'banner'},S.error), ...view];
  }
  $('main').replaceChildren(...view.flat(3).filter(Boolean));
  drawChart();
}

async function beiSitzung(session){
  const user = session?.user || null;
  if (user && S.user?.id === user.id){ S.user = user; return; }
  S.user = user; S.gesperrt = false; S.error = ''; S.ready = { data:false, entries:false };
  Object.assign(S, { igel:[], meds:[], entries:[], namen:{} }); links.clear(); ladeNr++;
  if ($('dlg').open) closeDialog();
  if (!user){ $('main').replaceChildren(); render(); return; }
  render();
  try { S.gesperrt = !await Daten.istFreigeschaltet(user.id); }
  catch(e){ console.error(e); }
  S.detailId = null; route();
}

window.addEventListener('hashchange', () => { if (S.user) route(); });
/* Damit Helfer-Einträge und der Tageswechsel sichtbar werden */
const auffrischen = () => { if (!document.hidden && !$('dlg').open) neuLaden(); };
document.addEventListener('visibilitychange', auffrischen);
window.addEventListener('online', auffrischen);
setInterval(auffrischen, 60000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.error(e));
Daten.beiAnmeldung(beiSitzung);

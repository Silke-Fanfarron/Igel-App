"use strict";
/* ============ 6. Medikamenten-Logik ============ */
function dosesOn(med, day){
  if (day < med.start || (med.ende && day > med.ende) || med.beendet) return [];
  if (diffDays(med.start, day) % (med.intervall||1) !== 0) return [];
  return med.zeiten.map(zeit => { const key = day+'_'+zeit.replace(':',''); return { med, day, zeit, key, gabe: med.gaben?.[key] || null }; });
}
async function setGabe(d, status){
  try { if (!await Daten.gabeSetzen(d.med.id, d.day, d.zeit, status)) toast('Diese Gabe wurde schon erfasst. Die Anzeige wird aktualisiert.'); }
  catch(e){ console.error(e); toast(errText(e)); }
  await neuLaden();
}
function doseCard(d, showName){
  const done = d.gabe;
  return h('div',{class:'card row dose'+(done?' done':'')},
    h('span',{class:'time num'}, d.zeit),
    h('div',{class:'grow'},
      showName ? h('a',{href:'#igel-'+d.med.igelId}, h('strong',{}, igelById(d.med.igelId)?.name || 'Unbekannt')) : null,
      h('div',{}, `${d.med.name}, ${d.med.dosis}`),
      d.med.hinweis ? h('div',{class:'muted'}, d.med.hinweis) : null,
      done ? h('span',{class:'pill'+(done.s==='ausgelassen'?' warn':'')}, `${done.s==='gegeben'?'✓ Gegeben':'Ausgelassen'} (${done.t.slice(11,16)}${done.wer?', '+done.wer:''})`) : null),
    done ? h('button',{onclick:()=>setGabe(d,null)},'Rückgängig')
         : h('div',{class:'row actions'}, h('button',{class:'primary',onclick:()=>setGabe(d,'gegeben')},'Gegeben'), h('button',{onclick:()=>setGabe(d,'ausgelassen')},'Ausgelassen')));
}

/* ============ 7. Ansichten ============ */
const thumb = ig => ig.foto ? h('img',{class:'thumb',src:fotoUrl(ig.foto),alt:''}) : h('span',{class:'thumb','aria-hidden':'true'}, (ig.name||'?')[0].toUpperCase());
function trend(ig){
  if (!ig.gw) return 'Noch nicht gewogen';
  const d = ig.gwVor ? ig.gw.g - ig.gwVor.g : null;
  return `${ig.gw.g} g${d === null ? '' : ` (${d>0?'+':''}${d} g)`} am ${fDate(ig.gw.zeit)}`;
}

function viewHeute(){
  const t = today(), y = addDays(t,-1);
  const active = S.meds.filter(m => AKTIV.includes(igelById(m.igelId)?.status));
  const sort = (a,b) => a.zeit.localeCompare(b.zeit);
  const missed = active.flatMap(m => dosesOn(m,y)).filter(d => !d.gabe).sort(sort);
  const due = active.flatMap(m => dosesOn(m,t)).sort(sort);
  const weigh = S.igel.filter(i => i.status==='pflege' && i.gw?.zeit.slice(0,10) !== t);
  const dates = S.igel.filter(i => AKTIV.includes(i.status) && i.termin && i.termin.d <= addDays(t,3)).sort((a,b)=>a.termin.d.localeCompare(b.termin.d));
  const out = [h('h1',{},'Heute'), h('p',{class:'muted'}, new Date().toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'}))];
  if (!S.igel.length) return out.concat(emptyState());
  if (missed.length) out.push(h('h2',{},'Von gestern noch offen'), h('div',{class:'banner'},'Nicht blind nachholen. Bei Unsicherheit zuerst beim Tierarzt fragen.'), h('div',{class:'stack'}, missed.map(d=>doseCard(d,true))));
  out.push(h('h2',{},'Medikamente'), due.length ? h('div',{class:'stack'}, due.map(d=>doseCard(d,true))) : h('p',{class:'muted'},'Heute ist kein Medikament fällig.'));
  if (dates.length) out.push(h('h2',{},'Wiedervorlage beim Tierarzt'), h('div',{class:'stack'}, dates.map(i => h('div',{class:'card row'},
    h('a',{class:'grow',href:'#igel-'+i.id}, `${i.name}: ${fDate(i.termin.d)} ${i.termin.praxis||''}`),
    h('button',{onclick:async()=>{ try { await Daten.igelAendern(i.id,{termin:null}); } catch(e){ toast(errText(e)); } await neuLaden(); }},'Erledigt')))));
  out.push(h('h2',{},'Noch nicht gewogen'), weigh.length ? h('div',{class:'stack'}, weigh.map(i => h('div',{class:'card row'},
    thumb(i), h('div',{class:'grow'}, h('a',{href:'#igel-'+i.id}, h('strong',{},i.name)), h('div',{class:'muted num'}, trend(i))),
    h('button',{onclick:()=>weightForm(i.id)},'Wiegen')))) : h('p',{class:'muted'},'Alle Igel in Pflege sind heute gewogen.'));
  return out;
}

function emptyState(){
  return [h('div',{class:'card stack'}, h('h3',{},'Noch keine Igel eingetragen'), h('p',{class:'muted'},'Nimm deinen ersten Igel auf. Danach kannst du Gewichte, Medikamente und Beobachtungen erfassen.'), h('button',{class:'primary',onclick:()=>igelForm()},'Ersten Igel aufnehmen'))];
}

function viewList(){
  const list = S.igel.filter(i => AKTIV.includes(i.status) === (S.filter==='aktiv')).sort((a,b)=>a.name.localeCompare(b.name,'de'));
  const chip = (k,l) => h('button',{'aria-pressed':String(S.filter===k), onclick:()=>{S.filter=k;render();}}, l);
  const out = [h('div',{class:'row spread'}, h('h1',{},'Igel'), h('button',{class:'primary',onclick:()=>igelForm()},'+ Aufnehmen'))];
  if (!S.igel.length) return out.concat(h('div',{style:'margin-top:16px'}, emptyState()));
  out.push(h('div',{class:'chips'}, chip('aktiv','Aktuell'), chip('fertig','Abgeschlossen')));
  out.push(h('div',{class:'stack'}, list.length ? list.map(i => h('a',{class:'card',href:'#igel-'+i.id}, thumb(i),
    h('div',{class:'grow'}, h('strong',{},i.name), ' ', h('span',{class:'pill'},STATUS[i.status]),
      h('div',{class:'num'}, trend(i)), h('div',{class:'muted'}, `Aufgenommen ${fDate(i.aufnahme)}`)))) : h('p',{class:'muted'},'Hier ist noch nichts.')));
  return out;
}

function entryActions(ig, e, editor){
  return h('div',{class:'row'}, editor ? h('button',{onclick:()=>editor(ig.id,e)},'Bearbeiten') : null,
    h('button',{class:'danger',onclick:()=>confirmBox('Eintrag löschen?','Der Eintrag wird endgültig gelöscht.','Löschen',async()=>{ await Daten.eintragLoeschen(e); if (e.typ==='foto' && ig.foto===e.asset) await Daten.igelAendern(ig.id,{ foto: entriesOf('foto').find(x=>x.id!==e.id)?.asset || null }); })},'Löschen'));
}
const kv = pairs => h('dl',{}, pairs.filter(p => p[1] !== null && p[1] !== undefined && p[1] !== '').flatMap(([k,v]) => [h('dt',{},k), h('dd',{},v)]));
const loading = () => h('p',{class:'muted'},'Wird geladen…');

const TABS = {
  gewicht: ['Gewicht', ig => {
    const list = entriesOf('gewicht');
    return [h('button',{class:'primary',onclick:()=>weightForm(ig.id)},'+ Gewicht eintragen'),
      list.length ? h('div',{class:'card chart',style:'margin-top:10px'}, h('canvas',{id:'chart',role:'img','aria-label':'Gewichtsverlauf in Gramm, Werte stehen in der Liste darunter'})) : h('p',{class:'muted'},'Noch kein Gewicht erfasst.'),
      h('div',{class:'stack',style:'margin-top:10px'}, list.map(e => h('div',{class:'card row spread'},
        h('div',{class:'grow'}, h('strong',{class:'num'}, e.g+' g'), h('div',{class:'muted'}, fDT(e.zeit) + (e.notiz?' · '+e.notiz:''))), entryActions(ig,e,weightForm))))];
  }],
  meds: ['Medikamente', ig => {
    const list = S.meds.filter(m => m.igelId===ig.id).sort((a,b)=>Number(a.beendet)-Number(b.beendet) || b.start.localeCompare(a.start));
    const due = list.flatMap(m => dosesOn(m,today())).sort((a,b)=>a.zeit.localeCompare(b.zeit));
    return [h('button',{class:'primary',onclick:()=>medForm(ig.id)},'+ Medikament'),
      due.length ? [h('h2',{},'Heute'), h('div',{class:'stack'}, due.map(d=>doseCard(d,false)))] : null,
      h('h2',{},'Pläne'), list.length ? h('div',{class:'stack'}, list.map(m => {
        const over = m.beendet || (m.ende && m.ende < today());
        const g = Object.values(m.gaben||{}).filter(Boolean);
        return h('div',{class:'card stack'}, h('div',{class:'row spread'}, h('h3',{},m.name), h('span',{class:'pill'}, over?'Beendet':'Läuft')),
          kv([['Dosis',m.dosis],['Uhrzeiten',m.zeiten.join(', ')],['Rhythmus', m.intervall>1?`alle ${m.intervall} Tage`:'täglich'],['Zeitraum',`${fDate(m.start)} bis ${m.ende?fDate(m.ende):'offen'}`],['Hinweis',m.hinweis],['Erfasst',`${g.filter(x=>x.s==='gegeben').length} gegeben, ${g.filter(x=>x.s==='ausgelassen').length} ausgelassen`]]),
          h('div',{class:'row'}, h('button',{onclick:()=>medForm(ig.id,m)},'Bearbeiten'),
            over ? null : h('button',{onclick:()=>confirmBox('Medikament beenden?',`${m.name} wird ab sofort nicht mehr als fällig angezeigt. Die bisherigen Gaben bleiben gespeichert.`,'Beenden',()=>Daten.medSpeichern(m.id,{beendet:true,ende:today()}))},'Beenden'),
            h('button',{class:'danger',onclick:()=>confirmBox('Medikament löschen?','Der Plan und alle dazu erfassten Gaben werden endgültig gelöscht. Zum Stoppen reicht „Beenden“.','Löschen',()=>Daten.medLoeschen(m.id))},'Löschen')));
      })) : h('p',{class:'muted'},'Noch kein Medikament angelegt.')];
  }],
  tagebuch: ['Tagebuch', ig => [h('button',{class:'primary',onclick:()=>diaryForm(ig.id)},'+ Tagebucheintrag'),
    h('div',{class:'stack',style:'margin-top:10px'}, entriesOf('tagebuch').map(e => h('div',{class:'card stack'}, h('strong',{},fDT(e.zeit)),
      kv([['Fressen',e.fressen],['Kot',e.kot],['Temperatur',e.temp!==null&&e.temp!==undefined?e.temp+' °C':''],['Notiz',e.notiz]]), entryActions(ig,e,diaryForm))))]],
  tierarzt: ['Tierarzt', ig => [h('button',{class:'primary',onclick:()=>vetForm(ig.id)},'+ Besuch / Befund'),
    h('div',{class:'stack',style:'margin-top:10px'}, entriesOf('tierarzt').map(e => h('div',{class:'card stack'}, h('strong',{},fDate(e.zeit)+(e.praxis?' · '+e.praxis:'')),
      kv([['Befund',e.befund],['Behandlung',e.behandlung],['Kotprobe / Labor',e.probe],['Wiedervorlage',e.wieder?fDate(e.wieder):'']]), entryActions(ig,e,vetForm))))]],
  fotos: ['Fotos', ig => [
    h('button',{class:'primary',onclick:()=>photoForm(ig.id)},'+ Foto'),
    h('div',{class:'photos',style:'margin-top:10px'}, entriesOf('foto').map(e => h('div',{}, h('img',{src:fotoUrl(e.asset), alt:e.notiz||'Foto vom '+fDate(e.zeit), tabindex:'0',
      onclick:()=>openDialog(h('img',{src:fotoUrl(e.asset),alt:e.notiz||''}), h('p',{},fDT(e.zeit)+(e.notiz?' · '+e.notiz:'')), h('div',{class:'row spread'}, h('button',{onclick:closeDialog},'Schließen'), entryActions(ig,e,null)))}), h('div',{class:'muted'},fDate(e.zeit)))))]],
  stamm: ['Stammdaten', ig => [h('div',{class:'card stack'},
    kv([['Status',STATUS[ig.status]],['Aufgenommen',fDate(ig.aufnahme)],['Geschlecht',ig.geschlecht],['Alter',ig.alter],['Igelfinder',ig.finder],['Fundort',ig.fundort],['Fundumstände',ig.umstaende],['Merkmale',ig.merkmale],['Abschluss',ig.endeDatum&&!AKTIV.includes(ig.status)?fDate(ig.endeDatum):''],['Ort',!AKTIV.includes(ig.status)?ig.endeOrt:''],['Abschlussnotiz',!AKTIV.includes(ig.status)?ig.endeNotiz:'']]),
    h('div',{class:'row'}, h('button',{onclick:()=>igelForm(ig)},'Bearbeiten'), AKTIV.includes(ig.status)?h('button',{onclick:()=>finishForm(ig)},'Pflege abschließen'):null,
      h('button',{class:'danger',onclick:()=>confirmBox(`${ig.name} endgültig löschen?`,'Alle Gewichte, Medikamente, Einträge und Fotos dieses Igels gehen unwiderruflich verloren. Nach einer Auswilderung besser „Pflege abschließen“ wählen.','Alles löschen',async()=>{ await Daten.igelLoeschen(ig.id); location.hash='igel'; })},'Igel löschen')))]],
};

function viewDetail(ig){
  return [h('a',{href:'#igel',class:'muted'},'‹ Alle Igel'),
    h('div',{class:'row',style:'margin-top:8px'}, thumb(ig), h('div',{class:'grow'}, h('h1',{},ig.name), h('span',{class:'pill'},STATUS[ig.status]), h('div',{class:'num muted'},trend(ig)))),
    S.ready.entries ? h('button',{style:'margin-top:10px',onclick:ev=>report(ig,ev.currentTarget)},'Bericht (PDF)') : null,
    h('div',{class:'chips'}, Object.entries(TABS).map(([k,[label]]) => h('button',{'aria-pressed':String(S.tab===k), onclick:()=>{S.tab=k;render();}},label))),
    S.ready.entries ? TABS[S.tab][1](ig) : loading()];
}

function viewMehr(){
  return [h('h1',{},'Mehr'),
    h('h2',{},'Dein Konto'), h('div',{class:'card stack'}, h('p',{}, `${S.namen[S.user.id]||''} · ${S.user.email}`),
      h('div',{class:'row'}, h('button',{onclick:passwordForm},'Passwort ändern'), h('button',{onclick:()=>Daten.abmelden()},'Abmelden'))),
    h('h2',{},'Datensicherung'), h('div',{class:'card stack'}, h('p',{},'Lade regelmäßig eine Kopie aller Einträge herunter. Fotos sind darin nicht enthalten.'),
      h('button',{class:'primary',onclick:ev=>backup(ev.currentTarget)},'Sicherung erstellen')),
    h('h2',{},'Gut zu wissen'), h('div',{class:'card stack'},
      h('p',{},'Die App erinnert nicht per Benachrichtigung. Öffne die Seite „Heute“, um fällige Gaben zu sehen, oder stelle dir zusätzlich einen Wecker.'),
      h('p',{},'Zum Anzeigen und Speichern brauchst du eine Internetverbindung.'),
      h('p',{},'Die App dokumentiert nur. Sie ersetzt keinen Tierarzt und schlägt keine Dosierungen vor.'))];
}

function viewLogin(){
  const email = h('input',{type:'email',id:'email',autocomplete:'username',required:true});
  const pw = h('input',{type:'password',id:'pw',autocomplete:'current-password',required:true});
  const err = h('p',{class:'error',role:'alert'});
  const btn = h('button',{type:'submit',class:'primary'},'Anmelden');
  return [h('form',{class:'login', onsubmit: async ev => {
    ev.preventDefault(); err.textContent=''; btn.disabled=true;
    const error = await Daten.anmelden(email.value.trim(), pw.value);
    btn.disabled=false;
    if (error) err.textContent = /invalid/i.test(error.message) ? 'E-Mail oder Passwort stimmt nicht.' : 'Anmeldung nicht möglich. Prüfe die Internetverbindung.';
  }}, h('img',{class:'logo',src:'icons/icon-192.png',alt:''}), h('h1',{},'Igel-Pflegebuch'),
    h('label',{},'E-Mail',email), h('label',{},'Passwort',pw), err, btn,
    h('p',{class:'muted'},'Zugänge vergibt die Person, die die Pflegestelle verwaltet.'))];
}

/* ============ 8. Gewichtskurve ============ */
function weightChart(canvas, list, color, ink, grid, extra={}){
  const pts = list.slice().reverse().map(e => ({ x: new Date(e.zeit).getTime(), y:e.g }));
  const lo = pts[0]?.x ?? Date.now(), hi = pts[pts.length-1]?.x ?? lo;
  const room = hi - lo < 864e5 ? 432e5 : 0;
  const short = ms => { const d=new Date(ms); return `${pad(d.getDate())}.${pad(d.getMonth()+1)}.`; };
  return new Chart(canvas, { type:'line', data:{ datasets:[{ label:'Gewicht (g)', data:pts, borderColor:color, backgroundColor:color, borderWidth:2, pointRadius:4, pointHitRadius:16 }] },
    options:{ responsive:true, maintainAspectRatio:false, animation:false, ...extra,
      plugins:{ legend:{display:false}, tooltip:{ displayColors:false, callbacks:{ title:i=>short(i[0].parsed.x), label:i=>i.parsed.y+' g' } } },
      scales:{ x:{ type:'linear', min: lo-room, max: hi+room, grid:{display:false}, ticks:{color:ink, maxTicksLimit:5, maxRotation:0, callback:short} },
               y:{ grace:'10%', grid:{color:grid}, ticks:{color:ink, precision:0, callback:v=>v+' g'} } } } });
}
function drawChart(){
  if (S.chart){ S.chart.destroy(); S.chart=null; }
  const c = $('chart'); if (!c || !window.Chart) return;
  const css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim();
  S.chart = weightChart(c, entriesOf('gewicht'), v('--accent'), v('--muted'), v('--line'));
}


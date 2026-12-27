"use strict";
/* ============ 4. Dialoge ============ */
function openDialog(...nodes){ const d=$('dlg'); d.replaceChildren(...nodes); if(!d.open) d.showModal(); d.scrollTop=0; }
const closeDialog = () => $('dlg').close();

/* Ein gemeinsames Formular für alle Eingaben */
function form(title, fields, onSave, saveLabel='Speichern'){
  const inputs = {};
  const err = h('p',{class:'error',role:'alert'});
  const rows = fields.map(f => {
    let el;
    if (f.type === 'select') el = h('select',{id:'f_'+f.k}, f.options.map(([v,l]) => h('option',{value:v},l)));
    else if (f.type === 'textarea') el = h('textarea',{id:'f_'+f.k, maxlength:3000});
    else el = h('input',{id:'f_'+f.k, type:f.type||'text', step:f.step, min:f.min, max:f.max, accept:f.accept, maxlength:200, inputmode:f.type==='number'?'decimal':null});
    if (f.value !== undefined && f.value !== null) el.value = f.value;
    inputs[f.k] = el;
    return h('label',{}, f.label + (f.required?' *':''), el);
  });
  const submit = h('button',{type:'submit',class:'primary'}, saveLabel);
  openDialog(h('form',{class:'stack', novalidate:true, onsubmit: async ev => {
    ev.preventDefault(); err.textContent='';
    const v = {};
    for (const f of fields){
      const el = inputs[f.k];
      if (f.type === 'file') v[f.k] = el.files[0] || null;
      else if (f.type === 'number') v[f.k] = el.value === '' ? null : Number(el.value.replace(',','.'));
      else v[f.k] = el.value.trim();
      if (f.required && (v[f.k] === '' || v[f.k] === null)){ err.textContent = `Bitte „${f.label}“ ausfüllen.`; el.focus(); return; }
      if (f.type === 'number' && v[f.k] !== null && (!Number.isFinite(v[f.k]) || (f.min!=null && v[f.k]<f.min) || (f.max!=null && v[f.k]>f.max))){ err.textContent = `„${f.label}“ muss zwischen ${f.min} und ${f.max} liegen.`; el.focus(); return; }
    }
    submit.disabled = true; submit.textContent = 'Speichert…';
    try {
      const problem = await onSave(v);
      if (problem){ err.textContent = problem; submit.disabled=false; submit.textContent=saveLabel; return; }
      closeDialog(); render();
    } catch(e){ console.error(e); err.textContent = errText(e); submit.disabled=false; submit.textContent=saveLabel; }
  }}, h('h2',{},title), rows, err, h('div',{class:'row spread'}, h('button',{type:'button',onclick:closeDialog},'Abbrechen'), submit)));
}

function confirmBox(title, text, okLabel, action){
  const ok = h('button',{class:'danger', onclick: async () => {
    ok.disabled = true;
    try { await action(); closeDialog(); await neuLaden(); } catch(e){ console.error(e); closeDialog(); toast(errText(e)); await neuLaden(); }
  }}, okLabel);
  openDialog(h('h2',{},title), h('p',{},text), h('div',{class:'row spread'}, h('button',{class:'primary',onclick:closeDialog},'Abbrechen'), ok));
}

/* ============ 5. Formulare ============ */
function igelForm(ig){
  const neu = !ig; ig = ig || {};
  form(neu ? 'Igel aufnehmen' : 'Stammdaten bearbeiten', [
    {k:'name',label:'Name bzw. Farbe',required:true,value:ig.name},
    {k:'finder',label:'Igelfinder',value:ig.finder},
    {k:'aufnahme',label:'Aufgenommen am',type:'date',required:true,value:ig.aufnahme||today()},
    ...(neu ? [{k:'g',label:'Gewicht bei Aufnahme (g)',type:'number',min:10,max:3000}] : []),
    {k:'status',label:'Status',type:'select',options:Object.entries(STATUS),value:ig.status||'pflege'},
    {k:'geschlecht',label:'Geschlecht',type:'select',options:[['unbekannt','Unbekannt'],['weiblich','Weiblich'],['männlich','Männlich']],value:ig.geschlecht},
    {k:'alter',label:'Alter',type:'select',options:[['unbekannt','Unbekannt'],['Igelsäugling','Igelsäugling'],['Jungtier','Jungtier'],['erwachsen','Erwachsen']],value:ig.alter},
    {k:'fundort',label:'Fundort',value:ig.fundort},
    {k:'umstaende',label:'Fundumstände',type:'textarea',value:ig.umstaende},
    {k:'merkmale',label:'Erkennungsmerkmale',value:ig.merkmale},
  ], async v => {
    const g = v.g; delete v.g;
    if (!neu){ await Daten.igelAendern(ig.id, v); await neuLaden(); return; }
    const zeit = v.aufnahme === today() ? nowStr() : v.aufnahme+'T12:00';
    const id = await Daten.igelAnlegen(v);
    if (g) await Daten.eintragSpeichern(id, { typ:'gewicht', zeit, g, notiz:'Aufnahme' });
    await neuLaden();
    location.hash = 'igel-'+id;
  });
}

function weightForm(igelId, e){
  const last = igelById(igelId)?.gw; let warned = false;
  form('Gewicht: ' + (igelById(igelId)?.name||''), [
    {k:'g',label:'Gewicht (g)',type:'number',required:true,min:10,max:3000,value:e?.g},
    {k:'zeit',label:'Zeitpunkt',type:'datetime-local',required:true,value:e?.zeit||nowStr()},
    {k:'notiz',label:'Notiz',value:e?.notiz},
  ], async v => {
    if (!e && last && !warned && Math.abs(v.g-last.g) > last.g*0.2){ warned = true; return `Das weicht stark vom letzten Gewicht (${last.g} g) ab. Bitte prüfen und zum Bestätigen erneut auf Speichern tippen.`; }
    await Daten.eintragSpeichern(igelId, { ...v, typ:'gewicht', id:e?.id });
    await neuLaden();
  });
}

function diaryForm(igelId, e){
  form('Tagebuch: ' + (igelById(igelId)?.name||''), [
    {k:'zeit',label:'Zeitpunkt',type:'datetime-local',required:true,value:e?.zeit||nowStr()},
    {k:'fressen',label:'Fressen',type:'select',options:[['','Keine Angabe'],['gut','Gut'],['wenig','Wenig'],['nichts','Nichts']],value:e?.fressen},
    {k:'kot',label:'Kot',type:'select',options:[['','Keine Angabe'],['normal','Normal'],['weich','Weich'],['Durchfall','Durchfall'],['auffällig','Auffällig (in Notiz beschreiben)'],['keiner','Keiner']],value:e?.kot},
    {k:'temp',label:'Temperatur am Gehege (°C)',type:'number',step:'0.5',min:-20,max:45,value:e?.temp},
    {k:'notiz',label:'Beobachtungen',type:'textarea',value:e?.notiz},
  ], async v => {
    if (!v.fressen && !v.kot && v.temp === null && !v.notiz) return 'Bitte mindestens ein Feld ausfüllen.';
    await Daten.eintragSpeichern(igelId, { ...v, typ:'tagebuch', id:e?.id });
    await neuLaden();
  });
}

function vetForm(igelId, e){
  form('Tierarzt: ' + (igelById(igelId)?.name||''), [
    {k:'zeit',label:'Datum des Besuchs',type:'date',required:true,value:e?.zeit?.slice(0,10)||today()},
    {k:'praxis',label:'Praxis',value:e?.praxis},
    {k:'befund',label:'Befund / Diagnose',type:'textarea',value:e?.befund},
    {k:'behandlung',label:'Behandlung',type:'textarea',value:e?.behandlung},
    {k:'probe',label:'Kotprobe / Laborergebnis',type:'textarea',value:e?.probe},
    {k:'wieder',label:'Wiedervorlage am',type:'date',value:e?.wieder},
  ], async v => {
    const id = await Daten.eintragSpeichern(igelId, { ...v, typ:'tierarzt', id:e?.id });
    const cur = igelById(igelId)?.termin;
    if (v.wieder) await Daten.igelAendern(igelId, { termin:{ d:v.wieder, praxis:v.praxis, von:id } });
    else if (cur?.von === id) await Daten.igelAendern(igelId, { termin:null });
    await neuLaden();
  });
}

function medForm(igelId, m){
  const z = m?.zeiten || ['08:00'];
  form((m?'Medikament bearbeiten: ':'Neues Medikament: ') + (igelById(igelId)?.name||''), [
    {k:'name',label:'Medikament',required:true,value:m?.name},
    {k:'dosis',label:'Dosis je Gabe (wie vom Tierarzt angegeben)',required:true,value:m?.dosis},
    {k:'z1',label:'1. Uhrzeit',type:'time',required:true,value:z[0]},
    {k:'z2',label:'2. Uhrzeit',type:'time',value:z[1]},
    {k:'z3',label:'3. Uhrzeit',type:'time',value:z[2]},
    {k:'z4',label:'4. Uhrzeit',type:'time',value:z[3]},
    {k:'intervall',label:'Alle wie viele Tage? (1 = täglich)',type:'number',required:true,min:1,max:60,value:m?.intervall||1},
    {k:'start',label:'Beginn',type:'date',required:true,value:m?.start||today()},
    {k:'ende',label:'Letzter Tag (leer = offen)',type:'date',value:m?.ende},
    {k:'hinweis',label:'Hinweis',value:m?.hinweis},
  ], async v => {
    if (v.ende && v.ende < v.start) return 'Der letzte Tag liegt vor dem Beginn.';
    const zeiten = [...new Set([v.z1,v.z2,v.z3,v.z4].filter(Boolean))].sort();
    const data = { igelId, name:v.name, dosis:v.dosis, zeiten, intervall:Math.round(v.intervall), start:v.start, ende:v.ende, hinweis:v.hinweis };
    await Daten.medSpeichern(m?.id, { ...data, beendet:false });
    await neuLaden();
  });
}

function finishForm(ig){
  form('Pflege abschließen: ' + ig.name, [
    {k:'status',label:'Ergebnis',type:'select',options:[['ausgewildert','Ausgewildert'],['verstorben','Verstorben']],value:'ausgewildert'},
    {k:'endeDatum',label:'Datum',type:'date',required:true,value:today()},
    {k:'endeOrt',label:'Ort der Auswilderung'},
    {k:'endeNotiz',label:'Notiz',type:'textarea'},
  ], async v => {
    await Daten.igelAendern(ig.id, { ...v, termin:null });
    for (const m of S.meds.filter(m => m.igelId === ig.id && !m.beendet)) await Daten.medSpeichern(m.id, { beendet:true, ende:v.endeDatum });
    await neuLaden();
  }, 'Abschließen');
}

/* Foto vor dem Hochladen verkleinern, spart Speicher und Datenvolumen */
async function shrink(file, max=1600){
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const f = Math.min(1, max / Math.max(img.width, img.height));
    const c = h('canvas',{width:Math.round(img.width*f), height:Math.round(img.height*f)});
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    return await new Promise(r => c.toBlob(r,'image/jpeg',0.82));
  } finally { URL.revokeObjectURL(url); }
}
function photoForm(igelId){
  form('Foto hinzufügen', [
    {k:'file',label:'Foto aufnehmen oder auswählen',type:'file',accept:'image/*',required:true},
    {k:'notiz',label:'Was ist zu sehen?'},
  ], async v => {
    let blob; try { blob = await shrink(v.file); } catch(e){ return 'Dieses Bild kann nicht gelesen werden. Bitte als JPEG oder PNG versuchen.'; }
    const pfad = await Daten.fotoHochladen(igelId, blob);
    await Daten.eintragSpeichern(igelId, { typ:'foto', zeit:nowStr(), asset:pfad, notiz:v.notiz });
    await Daten.igelAendern(igelId, { foto:pfad });
    await neuLaden();
  }, 'Hochladen');
}

function passwordForm(){
  form('Passwort ändern', [
    {k:'p1',label:'Neues Passwort (mindestens 10 Zeichen)',type:'password',required:true},
    {k:'p2',label:'Neues Passwort wiederholen',type:'password',required:true},
  ], async v => {
    if (v.p1.length < 10) return 'Das Passwort ist zu kurz.';
    if (v.p1 !== v.p2) return 'Die beiden Eingaben stimmen nicht überein.';
    const error = await Daten.passwortAendern(v.p1);
    if (error) return 'Das Passwort wurde nicht geändert. Wähle ein anderes und versuche es erneut.';
    toast('Passwort geändert.');
  });
}

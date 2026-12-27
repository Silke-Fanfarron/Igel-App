"use strict";
/* ============ 9. Bericht und Sicherung ============ */
/* Die PDF-Standardschrift kennt nur westeuropäische Zeichen */
const pdfText = s => String(s??'').replace(/[„“”]/g,'"').replace(/[‚‘’]/g,"'").replace(/[–—]/g,'-').replace(/…/g,'...').replace(/[^\x0a\x20-\x7e\xa0-\xff]/g,'?');

/* Am Handy öffnet sich das Teilen-Menü (Drucken, Speichern, Senden), sonst wird heruntergeladen.
   Der zweite Tipp ist nötig, weil Browser Teilen nur direkt nach einer Berührung erlauben. */
function save(filename, blob){
  const file = new File([blob], filename, { type: blob.type });
  const share = navigator.maxTouchPoints > 0 && navigator.canShare?.({ files:[file] });
  openDialog(h('h2',{},'Datei ist fertig'), h('p',{},filename), h('div',{class:'row spread'},
    h('button',{onclick:closeDialog},'Schließen'),
    h('button',{class:'primary',onclick: async () => {
      try {
        if (share) await navigator.share({ files:[file] });
        else { const url = URL.createObjectURL(blob); h('a',{href:url,download:filename}).click(); setTimeout(()=>URL.revokeObjectURL(url), 10000); }
        closeDialog();
      } catch(e){ if (e.name !== 'AbortError') toast('Die Datei konnte nicht geteilt werden.'); }
    }}, share ? 'Teilen oder speichern' : 'Herunterladen')));
}
async function report(ig, btn){
  btn.disabled = true; btn.textContent = 'Erstellt…';
  try {
    const doc = new window.jspdf.jsPDF({ compress:true }); let y = 16;
    const line = (txt,size=10) => { doc.setFontSize(size); const l = doc.splitTextToSize(pdfText(txt),180); if (y + l.length*size*0.45 > 285){ doc.addPage(); y=16; } doc.text(l,15,y); y += l.length*size*0.45 + 2; };
    const table = (title, head, body) => { if (!body.length) return; if (y>260){ doc.addPage(); y=16; } y+=4; line(title,13); window.autoTable(doc, { startY:y, head:[head], body:body.map(r=>r.map(pdfText)), styles:{fontSize:9, overflow:'linebreak'}, headStyles:{fillColor:[44,106,76]}, margin:{left:15,right:15} }); y = doc.lastAutoTable.finalY + 6; };
    line('Pflegebericht: ' + ig.name, 18);
    line(`Erstellt am ${fDT(nowStr())}`);
    table('Stammdaten', ['Feld','Angabe'], [['Status',STATUS[ig.status]],['Aufgenommen',fDate(ig.aufnahme)],['Geschlecht',ig.geschlecht],['Alter',ig.alter],['Fundort',ig.fundort],['Fundumstände',ig.umstaende],['Merkmale',ig.merkmale],['Abschluss',AKTIV.includes(ig.status)?'':[fDate(ig.endeDatum),ig.endeOrt,ig.endeNotiz].filter(Boolean).join(', ')]].filter(r=>r[1]));
    const w = entriesOf('gewicht');
    if (w.length > 1 && window.Chart){
      const c = h('canvas',{width:600,height:225});
      const ch = weightChart(c, w, '#2c6a4c', '#444', '#ddd', { responsive:false, devicePixelRatio:2, plugins:{legend:{display:false}} });
      if (y>210){ doc.addPage(); y=16; }
      y+=4; line('Gewichtsverlauf',13); doc.addImage(c.toDataURL('image/png'),'PNG',15,y,180,67); y+=72; ch.destroy();
    }
    table('Gewichte', ['Zeitpunkt','Gewicht','Notiz'], w.map(e=>[fDT(e.zeit), e.g+' g', e.notiz||'']));
    const meds = S.meds.filter(m=>m.igelId===ig.id);
    table('Medikamentenpläne', ['Medikament','Dosis','Uhrzeiten','Zeitraum'], meds.map(m=>[m.name,m.dosis,m.zeiten.join(', ')+(m.intervall>1?` (alle ${m.intervall} Tage)`:''),`${fDate(m.start)} bis ${m.ende?fDate(m.ende):'offen'}`]));
    table('Erfasste Gaben', ['Fällig','Medikament','Status','Erfasst'], meds.flatMap(m=>Object.entries(m.gaben||{}).filter(([,g])=>g).map(([k,g])=>({k,m,g}))).sort((a,b)=>b.k.localeCompare(a.k)).map(({k,m,g})=>[`${fDate(k.slice(0,10))}, ${k.slice(11,13)}:${k.slice(13)}`, m.name, g.s, fDT(g.t) + (g.wer ? ', ' + g.wer : '')]));
    table('Tierarzt und Befunde', ['Datum','Praxis','Befund','Behandlung','Labor'], entriesOf('tierarzt').map(e=>[fDate(e.zeit),e.praxis,e.befund,e.behandlung,e.probe]));
    table('Tagebuch', ['Zeitpunkt','Fressen','Kot','°C','Beobachtungen'], entriesOf('tagebuch').map(e=>[fDT(e.zeit),e.fressen,e.kot,e.temp??'',e.notiz]));
    const photos = entriesOf('foto').slice(0,6);
    if (photos.length){
      doc.addPage(); y=16; line('Fotos (neueste zuerst)',13); let i=0;
      for (const p of photos){
        try {
          const src = URL.createObjectURL(await Daten.fotoDatei(p.asset));
          const img = new Image(); img.src=src; await img.decode();
          const c = h('canvas',{width:img.width,height:img.height}); c.getContext('2d').drawImage(img,0,0); URL.revokeObjectURL(src);
          const f = Math.min(85/img.width, 72/img.height), x = 15+(i%2)*92, yy = y+Math.floor(i/2)*85;
          doc.addImage(c.toDataURL('image/jpeg',0.8),'JPEG',x,yy,img.width*f,img.height*f);
          doc.setFontSize(9); doc.text(pdfText(`${fDate(p.zeit)} ${p.notiz||''}`).slice(0,50), x, yy+img.height*f+5); i++;
        } catch(e){ console.error(e); }
      }
    }
    const slug = ig.name.toLowerCase().replace(/[^a-z0-9äöüß]+/g,'-').replace(/^-|-$/g,'') || 'igel';
    save(`bericht-${slug}-${today()}.pdf`, doc.output('blob'));
  } catch(e){ console.error(e); toast('Der Bericht konnte nicht erstellt werden.'); }
  finally { btn.disabled=false; btn.textContent='Bericht (PDF)'; }
}
async function backup(btn){
  btn.disabled = true;
  try {
    const daten = await Daten.allesExportieren();
    save(`igel-sicherung-${today()}.json`, new Blob([JSON.stringify({ version:2, erstellt:nowStr(), ...daten }, null, 2)], { type:'application/json' }));
  } catch(e){ console.error(e); toast('Die Sicherung ist fehlgeschlagen.'); }
  finally { btn.disabled = false; }
}

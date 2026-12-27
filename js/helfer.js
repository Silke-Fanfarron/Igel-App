"use strict";
/* Kleine Hilfsfunktionen ohne Bezug zur Datenbank */
const $ = id => document.getElementById(id);
/* Baut Elemente ohne innerHTML: Eingaben können so nie als Code ausgeführt werden. */
function h(tag, attrs, ...kids){
  const n = document.createElement(tag);
  for (const [k,v] of Object.entries(attrs||{})){
    if (v === false || v == null) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) n.append(c.nodeType ? c : String(c));
  return n;
}
const pad = n => String(n).padStart(2,'0');
const dayStr = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = () => dayStr(new Date());
const timeStr = d => `${dayStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const nowStr = () => timeStr(new Date());
const addDays = (s,n) => { const [y,m,d] = s.split('-').map(Number); return dayStr(new Date(y,m-1,d+n)); };
const diffDays = (a,b) => Math.round((Date.parse(b.slice(0,10)) - Date.parse(a.slice(0,10))) / 864e5);
const fDate = s => s ? s.slice(0,10).split('-').reverse().join('.') : '–';
const fDT = s => s ? fDate(s) + (s.length > 10 ? ', ' + s.slice(11,16) : '') : '–';

const STATUS = { pflege:'In Pflege', winter:'Winterschlaf', ausgewildert:'Ausgewildert', verstorben:'Verstorben' };
const AKTIV = ['pflege','winter'];

function toast(msg){ const t=$('toast'); t.textContent=msg; t.style.display='block'; clearTimeout(t._x); t._x=setTimeout(()=>t.style.display='none',4500); }
function errText(e){
  if (e?.code === '42501' || e?.statusCode === '403') return 'Nicht gespeichert: Dafür fehlt dir die Berechtigung.';
  if (e?.code === '23514' || e?.code === '22003') return 'Nicht gespeichert: Ein Wert ist nicht zulässig.';
  if (e?.code === '23503') return 'Nicht gespeichert: Der Eintrag wurde inzwischen gelöscht.';
  return 'Das hat nicht geklappt. Prüfe die Internetverbindung und versuche es erneut.';
}

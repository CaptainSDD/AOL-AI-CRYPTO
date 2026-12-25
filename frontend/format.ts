import type {T} from './i18n';

/* Every time shown to a person is WIB, the zone the forecast rules are written in. */
export const WIB=7*3_600_000;
const format=(locale:string,ms:number,options:Intl.DateTimeFormatOptions)=>
  new Intl.DateTimeFormat(locale,{timeZone:'Asia/Jakarta',hourCycle:'h23',...options}).format(ms);
const valid=(ms?:number|null):ms is number=>ms!=null&&Number.isFinite(ms)&&ms>0;

export const when=(t:T,ms?:number|null,year=false)=>
  valid(ms)?format(t.locale,ms,{day:'numeric',month:'short',...(year?{year:'numeric'}:{}),hour:'2-digit',minute:'2-digit'})+' WIB':'—';
/* A window in one label, with the zone stated once: "Dec 23, 08:00 – Dec 24, 08:00 WIB". */
export const span=(t:T,from:number,to:number)=>when(t,from).replace(/ WIB$/,'')+' – '+when(t,to);
export const clock=(t:T,ms?:number|null)=>valid(ms)?format(t.locale,ms,{hour:'2-digit',minute:'2-digit',second:'2-digit'})+' WIB':'—';
export const hour=(t:T,ms:number)=>format(t.locale,ms,{hour:'2-digit',minute:'2-digit'});
export const day=(t:T,ms:number)=>format(t.locale,ms,{day:'numeric',month:'short'});

export const monthName=(t:T,ms:number)=>format(t.locale,ms,{month:'long'});

export function relative(t:T,ms:number,now=Date.now()){
  const minutes=(ms-now)/60_000;
  const rtf=new Intl.RelativeTimeFormat(t.locale,{numeric:'auto'});
  if(Math.abs(minutes)<60)return rtf.format(Math.round(minutes),'minute');
  if(Math.abs(minutes)<48*60)return rtf.format(Math.round(minutes/60),'hour');
  return rtf.format(Math.round(minutes/1440),'day');
}

/* Reads a typed number with either decimal separator: "0,05" and "0.05" are both 0.05.
   A lone separator is a decimal point, except in the locale's own thousands form ("10.000" in Indonesian). NaN when unreadable. */
export function parseDecimal(text:string,locale:string){
  const raw=text.trim().replace(/[\s\u00a0]/g,'');
  if(!/^[+-]?[\d.,]*\d[\d.,]*$/.test(raw))return NaN;
  const group=locale.startsWith('id')?'.':',';
  const marks=[...raw].filter(c=>c==='.'||c===',');
  let decimal:string|undefined;
  if(new Set(marks).size===2)decimal=marks.at(-1);
  else if(marks.length===1&&!(marks[0]===group&&/^[+-]?[1-9]\d{0,2}[.,]\d{3}$/.test(raw)))decimal=marks[0];
  const at=decimal?raw.lastIndexOf(decimal):-1;
  const whole=at<0?raw:raw.slice(0,at),part=at<0?'':raw.slice(at+1);
  if(/[.,]/.test(part)||(decimal&&whole.includes(decimal)))return NaN;
  if(/[.,]/.test(whole)&&!/^[+-]?\d{1,3}([.,]\d{3})+$/.test(whole))return NaN;
  return Number(whole.replace(/[.,]/g,'')+(part?'.'+part:''));
}
export const decimal=(locale:string,v:number)=>Number.isFinite(v)?v.toLocaleString(locale,{useGrouping:false,maximumFractionDigits:8}):'';

/* Backtest periods arrive from the backend with English month names. */
const months:Record<string,string>={May:'Mei',Aug:'Agu',Oct:'Okt',Dec:'Des'};
export const period=(t:T,text:string)=>t.lang==='id'?text.replace(/May|Aug|Oct|Dec/g,m=>months[m]):text;

export function downloadCsv(name:string,rows:(string|number)[][]){
  const body=rows.map(row=>row.map(cell=>'"'+String(cell).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([body],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

import {useEffect,useState} from 'react';
import {Chart} from './chart';
import {useFeed} from './feeds';
import {useT,type T} from './i18n';

const names:Record<string,string>={M1:'HAR-OLS',M0:'RV7 persistence',Q1:'HAR-QR90',Q0:'B1 scaled quantile'};
const roles:Record<string,'role.model'|'role.benchmark'>={M1:'role.model',M0:'role.benchmark',Q1:'role.model',Q0:'role.benchmark'};
const instant=(t?:number)=>t ? new Date(t).toISOString().replace('T',' ').slice(0,16)+' UTC' : '—';
const pct=(t:T,x?:number)=>x==null?'—':(100*x).toLocaleString(t.locale,{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
const short=(t:T,x?:number)=>x==null?'—':x.toLocaleString(t.locale,{maximumSignificantDigits:4,minimumSignificantDigits:4});
const verdictKeys=['HAR_CANDIDATE','TRANSFER_NOT_SUPPORTED','EXPLORATORY_QUANTILE_CANDIDATE'] as const;
const verdict=(t:T,v:string)=>(verdictKeys as readonly string[]).includes(v)?t(`verdict.${v as typeof verdictKeys[number]}`):v;
const classification=(t:T,c?:string)=>c==='prospective'?t('class.prospective'):c==='retrospective'?t('class.retrospective'):c||t('unavailable');

export type RiskRecord={id:string;model:string;checkpoint:string;decision:number;targetStart:number;targetEnd:number;
 generatedAt:number;actualDataReceipt:number;volatility:number;rows:number;classification:string;eligible:boolean;
 actual?:number|null;outcomeStatus?:string;version:string};
export type RiskForecasts={status:string;reason?:string;records:RiskRecord[];targetStart:number;targetEnd:number};
type Checkpoint={id:string;version:string;cutoff:number;completedAt:number;promotedAt:number;rows:number;validation:string;eligible:boolean};
type Status={status:string;stage:string;progress?:number;active?:Checkpoint;activeError?:string};
type Journal={records:RiskRecord[];matured:number;excluded:number;missing:number;pending:number;
 metrics:Record<string,{n:number;first:number;last:number;loss:number;benchmarkLoss:number;metric:string}>};
type Research={panels:{venue:string;period:string;n:number;meanVerdict:string;quantileVerdict:string;metrics:Record<string,Record<string,number>>}[]};

function Section({title,children}:{title:string;children:React.ReactNode}){
 return <section className="panel risk-v2"><header><h2>{title}</h2></header><div className="pad">{children}</div></section>;
}

export function RiskSummary({data,loading=false}:{data:RiskForecasts|null;loading?:boolean}){
 const t=useT();
 const primary=data?.records.find(r=>r.model==='M1');
 const upper=data?.records.find(r=>r.model==='Q1');
 return <Section title={t('risk.title')}>
  <div className="risk-readings">
   <div><span>{t('risk.typical')}</span><strong>{pct(t,primary?.volatility)}</strong><small>{t('risk.typicalSub')}</small></div>
   <div><span>{t('risk.upper')}</span><strong>{pct(t,upper?.volatility)}</strong><small>{t('risk.upperSub')}</small></div>
  </div>
  <p className={primary?.eligible?'muted':'amber'}>{primary ? primary.eligible?t('risk.prospective'):t('risk.retrospective') :
   loading?t('risk.loading'):t.server(data?.reason)||t('risk.down')}</p>
  {primary&&<p className="muted">{t('risk.window',{start:instant(primary.targetStart),end:instant(primary.targetEnd),id:primary.checkpoint.slice(0,12),rows:primary.rows.toLocaleString(t.locale)})}</p>}
 </Section>;
}

export function RiskForecastWorkspace({data,loading,theme}:{data:RiskForecasts|null;loading:boolean;theme:string}){
 const t=useT();
 return <div className="stack">
  <RiskSummary data={data} loading={loading}/>
  <Section title={t('guide.title')}>
   <dl className="risk-guide">
    <div><dt>{t('risk.typical')}</dt><dd>{t('guide.typical')}</dd></div>
    <div><dt>{t('risk.upper')}</dt><dd>{t('guide.upper')}</dd></div>
    <div><dt>{t('guide.notTitle')}</dt><dd>{t('guide.not')}</dd></div>
   </dl>
  </Section>
  <Section title={t('models.title')}>
   <div className="scroll"><table><thead><tr><th>{t('col.method')}</th><th>{t('col.vol')}</th><th>{t('col.type')}</th><th>{t('col.issued')}</th></tr></thead>
   <tbody>{['M1','M0','Q1','Q0'].map(k=>{const r=data?.records.find(item=>item.model===k);return <tr key={k}><td>{names[k]} <span className="muted">· {t(roles[k])}</span></td><td>{pct(t,r?.volatility)}</td><td>{classification(t,r?.classification)}</td><td>{instant(r?.generatedAt)}</td></tr>;})}</tbody></table></div>
   <p className="muted">{t('models.note')}</p>
  </Section>
  <JournalView theme={theme} chart/>
 </div>;
}

export function Management({onChange}:{onChange:()=>void}){
 const t=useT();
 const status=useFeed<Status>('/api/models/status',2200);
 const history=useFeed<{checkpoints:Checkpoint[]}>('/api/models/history',15000);
 const [posting,setPosting]=useState(false),[error,setError]=useState<string|null>(null);
 const job=status.value;
 useEffect(()=>{if(job?.status==='ready'||job?.status==='unavailable'){history.refresh();onChange();}},[job?.status,history.refresh,onChange]);
 async function send(path:string,action:string){
  setPosting(true);setError(null);
  try{
   const reply=await fetch(path,{method:'POST',headers:{'x-quantara-action':action}});
   if(!reply.ok){const payload=await reply.json().catch(()=>({}));throw Error(payload.detail||'');}
   status.refresh();history.refresh();onChange();
  }catch(e){setError(e instanceof Error?e.message:'');}
  finally{setPosting(false);}
 }
 const busy=posting||job?.status==='loading';
 const active=job?.active;
 return <Section title={t('mgmt.title')}>
  <div className="risk-actions"><button className="primary" disabled={busy} onClick={()=>send('/api/models/refresh','refresh')}>{t('mgmt.retrain')}</button>
   <p role="status">{status.error?t('mgmt.down'):job?.stage?t.server(job.stage):t('mgmt.checking')}</p></div>
  {busy&&<progress max={1} value={job?.progress||0} aria-label={t('mgmt.progress')}/>}
  {error!=null&&<p role="alert" className="amber">{error?t.server(error):t('mgmt.failed')}</p>}
  {job?.activeError&&<p role="alert" className="amber">{t.server(job.activeError)}</p>}
  <p className="muted">{active ? t('mgmt.active',{id:active.id.slice(0,12),rows:active.rows.toLocaleString(t.locale),validation:t.server(active.validation)})+(active.eligible?'':t('mgmt.tooOldToday')):t('mgmt.none')}</p>
  <div className="scroll"><table><thead><tr><th>{t('mgmt.colModel')}</th><th>{t('mgmt.colUntil')}</th><th>{t('mgmt.colTrained')}</th><th>{t('mgmt.colActivated')}</th><th>{t('mgmt.colAction')}</th></tr></thead>
   <tbody>{history.value?.checkpoints.map(cp=><tr key={cp.id}><td title={cp.id}><span className="mono">{cp.id.slice(0,12)}</span>{active?.id===cp.id&&<span className="tag active-tag">{t('mgmt.activeTag')}</span>}</td><td>{instant(cp.cutoff)}</td><td>{instant(cp.completedAt)}</td><td>{instant(cp.promotedAt)}</td><td>
    <button disabled={busy||!cp.eligible||active?.id===cp.id} onClick={()=>send('/api/models/rollback/'+cp.id,'rollback')}>{cp.eligible?t('mgmt.use'):t('mgmt.tooOld')}</button>
   </td></tr>)}</tbody>
  </table></div>
  {history.error?<p role="status">{t('mgmt.historyDown')}</p>:!history.value?.checkpoints.length&&<p className="muted">{t('mgmt.historyEmpty')}</p>}
  <p className="muted">{t('mgmt.window')}</p>
 </Section>;
}

function JournalView({theme,chart=false}:{theme:string;chart?:boolean}){
 const t=useT();
 const feed=useFeed<Journal>('/api/risk/journal',30000);
 const [updating,setUpdating]=useState(false),[updateError,setUpdateError]=useState(false);
 async function update(){
  setUpdating(true);setUpdateError(false);
  try{const response=await fetch('/api/risk/journal?update=true');if(!response.ok)throw Error();feed.refresh();}
  catch{setUpdateError(true);}finally{setUpdating(false);}
 }
 const j=feed.value;
 const series=(model:string,eligible:boolean)=>{
  const values=new Map<number,RiskRecord>();
  for(const r of j?.records||[])if(r.model===model&&r.eligible===eligible&&r.actual!=null&&!values.has(r.decision))values.set(r.decision,r);
  return [...values.values()].sort((a,b)=>a.decision-b.decision);
 };
 return <Section title={t('journal.title')}>
  <button disabled={updating} onClick={update}>{updating?t('journal.checking'):t('journal.score')}</button>
  {updateError&&<p role="alert" className="amber">{t('journal.failed')}</p>}
  {feed.error?<p role="status">{t('journal.down')}</p>:<p className="muted">{j?t('journal.counts',{matured:j.matured,pending:j.pending,excluded:j.excluded,missing:j.missing}):t('journal.loading')}</p>}
  {j&&Object.keys(j.metrics).length>0&&<div className="scroll"><table><thead><tr><th>{t('col.method')}</th><th>{t('journal.colForecasts')}</th><th>{t('journal.colPeriod')}</th><th>{t('journal.colLoss')}</th><th>{t('journal.colBench')}</th></tr></thead>
   <tbody>{Object.entries(j.metrics).map(([k,v])=><tr key={k}><td>{names[k]} · {v.metric}</td><td>{v.n}</td><td>{instant(v.first)} – {instant(v.last)}</td><td>{short(t,v.loss)}</td><td>{short(t,v.benchmarkLoss)}</td></tr>)}</tbody>
  </table></div>}
  {chart&&([true,false] as const).map(eligible=>{const points=series('M1',eligible),upper=series('Q1',eligible);if(!points.length)return null;
    return <div key={String(eligible)}><h3>{t('journal.chart',{kind:t(eligible?'journal.prospective':'journal.retrospective')})}</h3><p className="muted">{t('journal.legend')}</p>
      <Chart theme={theme} height={240} lines={[
       {color:'#9aa8b6',data:points.map(r=>({t:r.decision,value:Math.sqrt(r.actual!)*100}))},
       {color:'#51d4bd',data:points.map(r=>({t:r.decision,value:r.volatility*100}))},
       {color:'#e5ba66',dashed:true,data:upper.map(r=>({t:r.decision,value:r.volatility*100}))},
      ]}/></div>;})}
  <p className="muted">{t('journal.note')}</p>
 </Section>;
}

const core=[['qlike','QLIKE'],['mean_pinball','Pinball']] as const;
const extra=[['mae','Variance MAE'],['rmse','Variance RMSE'],['volatilityMaePp','Vol. MAE (pp)'],['pearson','Pearson'],['spearman','Spearman']] as const;

export function ResearchPerformance({theme}:{theme:string}){
 const t=useT();
 const {value,error}=useFeed<Research>('/api/risk/research',120000);
 return <div className="stack"><Section title={t('bt.title')}>
  <p>{t('bt.summary')}</p>
  <p className="muted">{t('bt.note')}</p>
  {error&&<p role="status">{t('bt.down')}</p>}
  {value?.panels.map(p=><div className="risk-research" key={p.venue}><h3>{p.venue} · {p.period}</h3>
  <ul className="verdicts">{[p.meanVerdict,p.quantileVerdict].map(v=><li key={v} title={v}>{verdict(t,v)}</li>)}</ul>
  <div className="scroll"><table><thead><tr><th>{t('col.method')}</th>{core.map(([,l])=><th key={l}>{l}</th>)}<th>{t('bt.coverage')}</th><th>{t('bt.exceeded')}</th></tr></thead>
  <tbody>{['M1','M0','Q1','Q0'].map(k=>{const m=p.metrics[k];return <tr key={k}><td>{names[k]} <span className="muted">· {t(roles[k])}</span></td>{core.map(([f])=><td key={f}>{short(t,m[f])}</td>)}<td>{pct(t,m.coverage)}</td><td>{m.exceedance_n!=null?t('bt.ofN',{n:m.exceedance_n,total:p.n}):'—'}</td></tr>;})}</tbody></table></div>
  <details className="more-metrics"><summary>{t('bt.more')}</summary><div className="scroll"><table><thead><tr><th>{t('col.method')}</th>{extra.map(([,l])=><th key={l}>{l}</th>)}</tr></thead>
  <tbody>{['M1','M0'].map(k=>{const m=p.metrics[k];return <tr key={k}><td>{names[k]}</td>{extra.map(([f])=><td key={f}>{short(t,m[f])}</td>)}</tr>;})}</tbody></table></div></details>
  </div>)}
 </Section><JournalView theme={theme}/></div>;
}

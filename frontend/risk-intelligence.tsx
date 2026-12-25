import {useEffect,useMemo,useRef,useState,type ReactNode,type RefObject} from 'react';
import {Chart,type Line} from './chart';
import {useFeed} from './feeds';
import {number,rough,useT,type T} from './i18n';
import {day,downloadCsv,hour,monthName,WIB,period,relative,span,when} from './format';
import {Confirm,Empty,Table} from './ui';
import {BEYOND_UPPER,MOVED_MORE,closestDay,dayChange,hourly,lastFullDay,nextScoringSlot,quantile,standing,type Day} from './finance';

const DAY=86_400_000,SLOT=2*DAY;
/* Opens Model Performance with the Advanced section expanded. */
export const MODEL_TOOLS='#performance/model';
/* Links that name a section open its page at that section. */
export const GUIDE='#prediction/guide';
const TRACK='#performance/record',BACKTEST='#performance';
const names=(t:T):Record<string,string>=>({M1:'HAR-OLS',M0:t('name.rv7'),Q1:'HAR-QR90',Q0:t('name.b1')});
const roles:Record<string,'role.model'|'role.benchmark'>={M1:'role.model',M0:'role.benchmark',Q1:'role.model',Q0:'role.benchmark'};
export const pct=(t:T,x?:number|null)=>x==null?'—':(100*x).toLocaleString(t.locale,{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
const short=(t:T,x?:number)=>x==null?'—':x.toLocaleString(t.locale,{maximumSignificantDigits:4,minimumSignificantDigits:4});
const classification=(t:T,c?:string)=>c==='prospective'?t('class.prospective'):c==='retrospective'?t('class.retrospective'):c||t('unavailable');

export type RiskRecord={id:string;model:string;checkpoint:string;decision:number;targetStart:number;targetEnd:number;
 generatedAt:number;actualDataReceipt:number;volatility:number;rows:number;classification:string;eligible:boolean;
 actual?:number|null;outcomeStatus?:string;version:string};
/* The next forecast slot, whether a model is ready for it, and when its month's data allows training. */
type Upcoming={slot:number;ready:boolean;staged:boolean;trainableAt:number};
export type RiskForecasts={status:string;reason?:string;records:RiskRecord[];targetStart:number;targetEnd:number;next?:Upcoming;training?:boolean};
type Checkpoint={id:string;version:string;cutoff:number;completedAt:number;promotedAt:number;rows:number;validation:string;eligible:boolean};
type Status={status:string;stage:string;progress?:number;active?:Checkpoint;activeError?:string;next?:Upcoming};
type Journal={records:RiskRecord[];forecasts?:{scored:number;waiting:number;late:number;missing:number};
 metrics:Record<string,{n:number;first:number;last:number;loss:number;benchmarkLoss:number;metric:string}>};
type Research={panels:{venue:string;period:string;n:number;meanVerdict:string;quantileVerdict:string;metrics:Record<string,Record<string,number>>}[]};
/* Observed daily volatility, averaged over 7 and 30 days, comparable with the 24-hour forecast. */
export type Recent={week?:number;month?:number};
/* The past year's volatilities, sorted: of single days, and averaged over every 7 days in a row. */
export type Year={values:number[];weeks?:number[]};

/* Scrolls to the target when the address names it, and again once content above it has taken its height. */
function useLanding(hash:string,target:RefObject<HTMLElement|null>,settled:boolean){
 useEffect(()=>{
  let timer:number|undefined;
  const go=()=>{
   if(location.hash!==hash)return;
   timer=window.setTimeout(()=>{(target.current?.closest('.panel')??target.current)?.scrollIntoView({block:'start'});target.current?.focus({preventScroll:true});});
  };
  go();window.addEventListener('hashchange',go);
  return()=>{clearTimeout(timer);window.removeEventListener('hashchange',go);};
 },[hash,target,settled]);
}

function Section({title,children,extra='',heading,label}:{title:string;children:ReactNode;extra?:string;heading?:RefObject<HTMLHeadingElement|null>;label?:ReactNode}){
 return <section className={'panel risk-v2 '+extra}><header><h2 ref={heading} tabIndex={heading?-1:undefined}>{title}</h2>{label}</header><div className="pad">{children}</div></section>;
}

/* The latest forecast, and whether its 24-hour window has already closed. */
export function current(data:RiskForecasts|null){
 const primary=data?.records.find(r=>r.model==='M1');
 const upper=data?.records.find(r=>r.model==='Q1');
 // A slot lasts 48h but its window only 25h, so the latest forecast is often a finished one.
 const ended=primary!=null&&Date.now()>=primary.targetEnd;
 return {primary,upper,ended};
}

/* Marks forecasts as experimental and leads to the evidence. */
function Experimental(){
 const t=useT();
 return <a className="experimental" href={BACKTEST} title={t('models.backtest')}><span className="tag amber">{t('experimental')}</span></a>;
}

/* From zero to the past year's roughest day, with the usual range marked, so the number has something to be measured against. */
function Scale({expected,upper,month,year,observed}:{expected:number;upper?:number;month?:number;year:number[];observed?:'observed.day'|'scale.week'}){
 const t=useT();
 const roughest=year.at(-1),usual=roughest!=null?[quantile(year,.25),quantile(year,.75)]:undefined;
 const most=Math.max(expected,upper??0,month??0),max=roughest!=null?Math.max(most,roughest):most*1.15;
 const at=(v:number)=>({left:(100*v/max)+'%'});
 return <div className={'scale'+(observed?' observed':'')}>
  <div className="scale-track" aria-hidden="true">
   <span className="scale-fill" style={{width:(100*expected/max)+'%'}}/>
   {usual&&<span className="scale-usual" style={{...at(usual[0]),width:(100*(usual[1]-usual[0])/max)+'%'}}/>}
   {month!=null&&<span className="mark month" style={at(month)}/>}
   {upper!=null&&<span className="mark upper" style={at(upper)}/>}
   <span className="mark expected" style={at(expected)}/>
  </div>
  {roughest!=null&&<p className="scale-ends"><span aria-hidden="true">0%</span><span>{roughest===max?t('scale.roughest',{v:pct(t,roughest)}):pct(t,max)}</span></p>}
  <ul className="scale-key">
   <li><i className="expected"/>{t(observed??'scale.expected')}</li>
   {month!=null&&<li><i className="month"/>{t('scale.month')} <b>{pct(t,month)}</b></li>}
   {upper!=null&&<li><i className="upper"/>{t('scale.upper')}</li>}
   {usual&&<li><i className="usual"/>{t('scale.usual',{from:pct(t,usual[0]),to:pct(t,usual[1])})}</li>}
  </ul>
 </div>;
}
/* The headline places the number among the past year's days. The 30-day average only supports it: when that month was rough itself, "calmer" would hide a high risk. */
function Standing({value,month,year}:{value:number;month?:number;year:number[]}){
 const t=useT();
 const rank=year.length?standing(year,value):undefined;
 return <>{rank&&<p className="headline">{t(`year.forecast.${rank.key}`,{n:rank.n})}</p>}
  {month!=null&&<p className="comparison">{t(`month.${tone(value/month)}`)}</p>}</>;
}
/* Between forecasts the headline says how the last full day and the last 7 days went. Both or neither: one calm day alone would hide a rough week. */
function RecentStanding({latest,week,year}:{latest?:Day;week:number;year:Year}){
 const t=useT();
 // An older server sends no weeks.
 if(!year.values.length||!year.weeks?.length)return null;
 const daily=latest&&standing(year.values,latest.value),weekly=standing(year.weeks,week);
 return <p className="headline">{daily&&t(`year.day.${daily.key}`,{n:daily.n})+' '}{t(`year.recent.${weekly.key}`,{n:weekly.n})}</p>;
}
/* The observed numbers in the order the headline names them. The 30-day average steps in when no recent day is complete. */
function observedReadings(t:T,{week,month}:Recent,latest?:Day):{label:string;value?:number;detail:string}[]{
 const average=t('observed.sub'),days7={label:t('observed.week'),value:week,detail:average};
 return latest?[{label:t('observed.day'),value:latest.value,detail:t('observed.daySub',{window:span(t,latest.t,latest.t+DAY)})},days7]
  :[days7,{label:t('observed.month'),value:month,detail:average}];
}

/* What the percentages mean in money. The Overview links on to the guide and leaves the upper bound's own odds to Risk Forecast. */
function Meaning({value,upper,brief=false,source}:{value:number;upper?:number;brief?:boolean;source:keyof typeof MOVED_MORE}){
 const t=useT();
 return <><p className="meaning">{t(source==='recent'?'observed.meaning':'risk.meaning',{base:(1000).toLocaleString(t.locale),daily:rough(t.locale,1000*value),n:MOVED_MORE[source]})}</p>
  {!brief&&upper!=null&&<p>{t('risk.meaningUpper',{upper:rough(t.locale,1000*upper),n:BEYOND_UPPER})}</p>}
  {brief&&<p><a href={GUIDE}>{t('risk.how')}</a></p>}</>;
}
/* How the number is built, for those who want it: the equal hourly move it stands for, and a real day about as rough. */
function Calculation({value,days}:{value:number;days:Day[]}){
 const t=useT();
 return <details className="more calculation"><summary>{t('risk.calculated')}</summary>
  <p>{t('risk.hourly',{v:pct(t,value),base:(1000).toLocaleString(t.locale),hourly:number(t.locale,1000*hourly(value))})}</p>
  <RealDay value={value} days={days}/>
 </details>;
}
/* One real day about as rough as the number, hour by hour, against the equal hourly move the number stands for. */
function RealDay({value,days}:{value:number;days:Day[]}){
 const t=useT();
 const found=closestDay(days,value);
 if(!found)return null;
 const usdt=(v:number)=>(v>0?'+':'')+number(t.locale,v);
 const level=1000*hourly(value),moves=found.moves.map(m=>({t:m.t,v:1000*m.change}));
 const high=1.08*Math.max(level,...moves.map(m=>m.v)),low=1.08*Math.min(-level,...moves.map(m=>m.v));
 const at=(v:number)=>100*(high-v)/(high-low);
 const over=moves.filter(m=>Math.abs(m.v)>level).length;
 const label=t('day.title',{date:day(t,found.t+WIB),v:pct(t,found.value)});
 return <figure className="real-day">
  <figcaption><b>{label}</b><span>{t('day.unit',{base:(1000).toLocaleString(t.locale)})}</span></figcaption>
  <div className="real-plot" aria-hidden="true">
   <div className="real-bars">
    {[level,0,-level].map(v=><i key={v} className={v?'level':'zero'} style={{top:at(v)+'%'}}/>)}
    {moves.map(m=><span key={m.t} title={hour(t,m.t)+' · '+usdt(m.v)+' USDT'}><b className={Math.abs(m.v)>level?'over':''} style={{top:at(Math.max(m.v,0))+'%',height:Math.abs(at(m.v)-at(0))+'%'}}/></span>)}
   </div>
   <div className="real-axis">{[level,0,-level].map(v=><span key={v} style={{top:at(v)+'%'}}>{v?usdt(v):'0'}</span>)}</div>
   <div className="real-hours">{[0,6,12,18].map(i=><span key={i} style={{gridColumnStart:i+1}}>{hour(t,moves[i].t)}</span>)}</div>
  </div>
  <div className="real-note"><p><b>{t('day.net',{net:usdt(1000*dayChange(found))})}</b></p><p>{t('day.over',{n:over,move:number(t.locale,level)})}</p>
  <details className="chart-data"><summary>{t('chart.table')}</summary>
   <div className="scroll" tabIndex={0} role="region" aria-label={label}><table className="compact"><thead><tr><th>{t('tx.time')}</th><th>{t('day.change')}</th></tr></thead>
    <tbody>{moves.map(m=><tr key={m.t}><td data-label={t('tx.time')}>{when(t,m.t)}</td><td className="num" data-label={t('day.change')}>{usdt(m.v)}</td></tr>)}</tbody></table></div>
  </details></div>
 </figure>;
}
const tone=(ratio:number)=>ratio<.85?'calmer':ratio>1.15?'rougher':'similar';

/* When the next forecast comes, and what it still needs in order to come. Between forecasts this opens the card. */
function Next({data,last,ended}:{data:RiskForecasts|null;last:RiskRecord;ended:boolean}){
 const t=useT(),slot=last.decision+SLOT,plan=data?.next;
 const missing=plan&&!plan.ready,month=plan&&monthName(t,plan.trainableAt);
 const due=missing&&Date.now()>=plan.trainableAt;
 return <><p className={ended?'when':undefined}>{t(ended?'risk.none':'risk.next',{next:when(t,slot),in:relative(t,slot)})}
  {missing&&' '+(due?t(data?.training?'risk.trainNow':'risk.trainDue',{month:month!}):t('risk.trainLater',{month:month!,time:when(t,plan.trainableAt)}))}
  {!ended&&' '+t('risk.gap',{from:when(t,last.targetEnd),to:when(t,last.targetStart+SLOT)})}</p>
  {due&&!data?.training&&<p className={ended?'when':undefined}><a href={MODEL_TOOLS}>{t('risk.openTools')}</a></p>}</>;
}

/* What the last forecast said and what the day then did, in the past tense. */
function Outcome({primary,upper,actual}:{primary:RiskRecord;upper?:RiskRecord;actual?:number}){
 const t=useT();
 const said={window:span(t,primary.targetStart,primary.targetEnd),v:pct(t,primary.volatility)};
 return <><div className="outcome-head"><h3>{t('result.title')}</h3><Experimental/></div>
  <p>{actual==null?t('result.wait',said):t(`result.${tone(actual/primary.volatility)}`,{...said,actual:pct(t,actual)})}
   {actual!=null&&upper&&' '+t(actual>upper.volatility?'result.over':'result.under',{upper:pct(t,upper.volatility)})}</p></>;
}

export function RiskSummary({data,recent,days,year,loading=false,error=false,receivedAt,lead=false,retry}:{
 data:RiskForecasts|null;recent:Recent;days:Day[];year:Year;loading?:boolean;error?:boolean;receivedAt?:number;lead?:boolean;retry?:()=>void;
}){
 const t=useT();
 const {primary,upper,ended}=current(data);
 const readings=primary&&<div className="risk-readings">
  <div><span>{t('risk.typical')}</span><strong>{pct(t,primary.volatility)}</strong><small>{t('risk.typicalSub')}</small></div>
  <div><span>{t('risk.upper')}</span><strong>{pct(t,upper?.volatility)}</strong><small>{t('risk.upperSub')}</small></div>
 </div>;
 const provenance=primary&&<><p>{primary.eligible?t('risk.prospective'):t('risk.retrospective')}</p>
  <p>{t('risk.window',{start:when(t,primary.targetStart),end:when(t,primary.targetEnd),id:primary.checkpoint.slice(0,12),rows:primary.rows.toLocaleString(t.locale)})}</p>
  <p>{t('risk.codes')}</p></>;
 const details=<details className="more"><summary>{t('risk.details')}</summary><div className="muted">{provenance}</div></details>;
 // The forecast's own day, once its 24 hours are complete.
 const actual=ended?days.find(d=>d.t===primary!.targetStart)?.value:undefined;
 const latest=lastFullDay(days);
 // Without a current forecast, recent observed risk takes its place.
 const observed=(ended||!primary&&!loading)&&recent.week!=null&&recent.month!=null;
 // Retrying cannot train a model, so this one reason leads to the tool that can.
 const untrained=!primary&&Boolean(data?.reason?.startsWith('No compatible checkpoint'));
 const why=untrained?t(data?.training?'risk.training':'risk.noModel'):t.server(data?.reason,t('risk.down'))||t('risk.down');
 const tools=untrained&&!data?.training?<a href={MODEL_TOOLS}>{t('risk.openTools')}</a>:undefined;
 const shown=ended||!primary?(observed?latest?.value??recent.week:undefined):primary.volatility;
 const title=ended||observed?t('risk.titleEnded'):primary?t('risk.titleWindow',{window:span(t,primary.targetStart,primary.targetEnd),n:Math.max(0,Math.floor((Date.now()-primary.targetStart)/3_600_000))}):t('risk.title');
 const late=primary&&!ended&&!primary.eligible&&primary.generatedAt>=primary.targetStart;
 return <Section title={title} extra={lead?'risk-lead':''} label={primary&&!ended?<Experimental/>:undefined}>
  {error&&primary&&<p className="amber status-line" role="status">{t('risk.stale',{time:when(t,receivedAt)})}{retry&&<button onClick={retry}>{t('retry')}</button>}</p>}
  {!primary&&!observed?<Empty loading={loading} retry={loading||untrained?undefined:retry} action={loading?undefined:tools} text={loading?t('risk.loading'):why}/>
  :!primary||ended?<>
   {!primary&&<div className="when" role="status"><p>{why} {t('risk.meanwhile')}</p>{(tools||retry&&!data?.training)&&<p>{tools??<button onClick={retry}>{t('retry')}</button>}</p>}</div>}
   <div className="risk-body">
    <div>
     {recent.week!=null&&recent.month!=null&&<RecentStanding latest={latest} week={recent.week} year={year}/>}
     {primary&&<Next data={data} last={primary} ended/>}
     {recent.week!=null&&recent.month!=null&&<>
      <div className="risk-readings">{observedReadings(t,recent,latest).map(r=><div key={r.label}><span>{r.label}</span><strong>{pct(t,r.value)}</strong><small>{r.detail}</small></div>)}</div>
      <Meaning brief={lead} value={recent.week} source="recent"/></>}
    </div>
    <div>
     {recent.week!=null&&recent.month!=null&&<Scale observed={latest?'observed.day':'scale.week'} expected={latest?.value??recent.week} month={recent.month} year={year.values}/>}
     {primary&&<><Outcome primary={primary} upper={upper} actual={actual}/>{details}</>}
    </div>
   </div></>
  :<div className="risk-body">
    <div>
     <Standing value={primary.volatility} month={recent.month} year={year.values}/>
     {readings}
     {!lead&&<Meaning value={primary.volatility} upper={upper?.volatility} source="forecast"/>}
    </div>
    <div>
     <Scale expected={primary.volatility} upper={upper?.volatility} month={recent.month} year={year.values}/>
     {lead?<Meaning brief value={primary.volatility} upper={upper?.volatility} source="forecast"/>:<>
      {late&&<p className="muted">{t('risk.late',{time:when(t,primary.generatedAt)})}</p>}
      <Next data={data} last={primary} ended={false}/>
      {details}</>}
    </div>
   </div>}
  {!lead&&shown!=null&&<Calculation value={shown} days={days}/>}
 </Section>;
}

export function RiskForecastWorkspace({data,recent,days,year,loading,error,receivedAt,retry}:{
 data:RiskForecasts|null;recent:Recent;days:Day[];year:Year;loading:boolean;error?:boolean;receivedAt?:number;retry:()=>void;
}){
 const t=useT();
 const record=(k:string)=>data?.records.find(item=>item.model===k);
 const first=data?.records[0];
 // The guide explains the numbers on screen: the forecast's, or the observed averages that stand in between forecasts.
 const {primary,upper,ended}=current(data),observed=ended||!primary&&!loading;
 // Each term repeats its number, because the card with the numbers has scrolled away by the time a link lands here.
 const term=(name:string,values:{label?:string;value?:number}[])=><dt>{name}{values.map(v=>v.value!=null&&<span key={v.label??name}>{v.label} <b>{pct(t,v.value)}</b></span>)}</dt>;
 const guide=useRef<HTMLHeadingElement>(null);
 useLanding(GUIDE,guide,!loading&&days.length>0);
 return <div className="stack">
  <RiskSummary data={data} recent={recent} days={days} year={year} loading={loading} error={error} receivedAt={receivedAt} retry={retry}/>
  <Section title={t('guide.title')} heading={guide}>
   <dl className="risk-guide">
    <div>{observed?term(t('guide.observedTitle'),observedReadings(t,recent,lastFullDay(days))):term(t('risk.typical'),[{value:primary?.volatility}])}<dd>{t(observed?'guide.observed':'guide.typical')}</dd></div>
    <div>{observed?<dt>{t('guide.noUpperTitle')}</dt>:term(t('risk.upper'),[{value:upper?.volatility}])}<dd>{t(observed?'guide.noUpper':'guide.upper')}</dd></div>
    <div><dt>{t('guide.notTitle')}</dt><dd>{t('guide.not')}</dd></div>
    <div><dt>USDT</dt><dd>{t('guide.usdt')}</dd></div>
   </dl>
   <p><a href="#simulator">{t('intro.try')}</a></p>
  </Section>
  <Section title={t('models.title')}>
   {first&&<p className="muted">{t('models.issued',{time:when(t,first.generatedAt),type:classification(t,first.classification)})}</p>}
   <Table label={t('models.title')}><thead><tr><th>{t('col.number')}</th><th>Quantara</th><th>{t('bt.simple')}</th></tr></thead>
   <tbody>{([['risk.typical','M1','M0'],['risk.upper','Q1','Q0']] as const).map(([name,model,rule])=><tr key={name}><td data-label={t('col.number')}><b>{t(name)}</b></td>
    {[model,rule].map(k=><td key={k} data-label={k===model?'Quantara':t('bt.simple')}><span className="num">{pct(t,record(k)?.volatility)}</span></td>)}</tr>)}</tbody></Table>
   <p className="muted">{t('models.note')}</p>
   <p>{t('models.verdict')}</p>
   <p className="links"><a href="#performance">{t('models.backtest')}</a><a href={TRACK}>{t('models.track')}</a></p>
  </Section>
 </div>;
}

export function Management({onChange,settled}:{onChange:()=>void;settled:boolean}){
 const t=useT();
 const [linked]=useState(()=>location.hash===MODEL_TOOLS);
 const [open,setOpen]=useState(linked);
 const summary=useRef<HTMLElement>(null);
 useLanding(MODEL_TOOLS,summary,settled);
 return <details className="panel advanced" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary ref={summary}>{t('mgmt.advanced')}</summary>
  {open&&<ManagementBody onChange={onChange}/>}
 </details>;
}

function ManagementBody({onChange}:{onChange:()=>void}){
 const t=useT();
 const status=useFeed<Status>('/api/models/status',2200);
 const history=useFeed<{checkpoints:Checkpoint[]}>('/api/models/history',15000);
 const [posting,setPosting]=useState(false),[error,setError]=useState<string|null>(null),[asking,setAsking]=useState(false);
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
 // Without a status reply the model state is unknown, so nothing is offered.
 const unknown=status.error||status.loading;
 const active=job?.active;
 // Retraining would change nothing while this month's model works and the next month's is ready or its data is not complete.
 const plan=job?.next,upToDate=Boolean(active?.eligible&&(!plan||plan.ready||Date.now()<plan.trainableAt));
 const started=active&&new Date(active.cutoff),nextTraining=started?Date.UTC(started.getUTCFullYear(),started.getUTCMonth()+1,1,6):0;
 const idle=!active||job?.status!=='idle'?undefined
  :plan?.staged?t('mgmt.staged',{month:monthName(t,plan.trainableAt),time:when(t,plan.slot)})
  :upToDate?t('mgmt.current',{month:monthName(t,active.cutoff),time:when(t,nextTraining)})
  :t('mgmt.due',{month:monthName(t,active.eligible&&plan?plan.trainableAt:Date.now())});
 const month=(ms:number)=>new Date(ms).toISOString().slice(0,7);
 const now=month(Date.now());
 return <div className="pad risk-v2">
  <div className="risk-actions"><button className={upToDate?undefined:'primary'} disabled={busy||unknown||upToDate} onClick={()=>setAsking(true)}>{t('mgmt.retrain')}</button>
   <p role="status">{status.error?t('mgmt.down'):!job?.stage?t('mgmt.checking'):idle??t.server(job.stage,t('mgmt.refreshFailed'))}</p></div>
  {asking&&<Confirm text={t('mgmt.confirm')} action={t('mgmt.retrain')} onCancel={()=>setAsking(false)} onConfirm={()=>{setAsking(false);void send('/api/models/refresh','refresh');}}/>}
  {busy&&<progress max={1} value={job?.progress||0} aria-label={t('mgmt.progress')}/>}
  {error!=null&&<p role="alert" className="amber">{t.server(error,t('mgmt.failed'))||t('mgmt.failed')}</p>}
  {job?.activeError&&<p role="alert" className="amber">{t.server(job.activeError)}</p>}
  {!unknown&&<p className="muted">{active ? t('mgmt.active',{id:active.id.slice(0,12),rows:active.rows.toLocaleString(t.locale),validation:t.server(active.validation)})+(active.eligible?'':t('mgmt.tooOldToday')):t('mgmt.none')}</p>}
  {history.value?.checkpoints.length?<Table label={t('mgmt.title')}><thead><tr><th>{t('mgmt.colModel')}</th><th>{t('mgmt.colUntil')}</th><th>{t('mgmt.colTrained')}</th><th>{t('mgmt.colActivated')}</th><th>{t('mgmt.colAction')}</th></tr></thead>
   <tbody>{history.value.checkpoints.map(cp=><tr key={cp.id}><td data-label={t('mgmt.colModel')} title={cp.id}><span><span className="mono">{cp.id.slice(0,12)}</span>{active?.id===cp.id&&<span className="tag active-tag">{t('mgmt.activeTag')}</span>}</span></td><td data-label={t('mgmt.colUntil')}>{when(t,cp.cutoff,true)}</td><td data-label={t('mgmt.colTrained')}>{when(t,cp.completedAt,true)}</td><td data-label={t('mgmt.colActivated')}>{when(t,cp.promotedAt,true)}</td><td data-label={t('mgmt.colAction')}>
    <button disabled={busy||unknown||!cp.eligible||active?.id===cp.id} onClick={()=>send('/api/models/rollback/'+cp.id,'rollback')}>{t(active?.id===cp.id?'mgmt.inUse':cp.eligible?'mgmt.use':month(cp.cutoff)<now?'mgmt.expired':'mgmt.locked')}</button>
   </td></tr>)}</tbody>
  </Table>
  :<Empty loading={history.loading} retry={history.error?history.refresh:undefined} text={history.loading?t('mgmt.historyLoading'):history.error?t('mgmt.historyDown'):t('mgmt.historyEmpty')}/>}
  <p className="muted">{t('mgmt.window')}</p>
  <p className="muted">{t('mgmt.switchRule')}</p>
 </div>;
}

function Track({theme,feed,settled}:{theme:string;feed:ReturnType<typeof useFeed<Journal>>;settled:boolean}){
 const t=useT();
 const [updating,setUpdating]=useState(false),[result,setResult]=useState<{added?:number}|null>(null);
 const j=feed.value;
 const heading=useRef<HTMLHeadingElement>(null);
 useLanding(TRACK,heading,settled);
 // An older server sends no counts, so the records decide.
 const none=j!=null&&(j.forecasts?j.forecasts.scored===0:!j.records.some(r=>r.eligible&&r.actual!=null));
 const slot=nextScoringSlot(Date.now()),open=slot<=Date.now()&&!j?.records.some(r=>r.decision===slot);
 const chance=open?slot:nextScoringSlot(Date.now(),true);
 async function update(){
  setUpdating(true);setResult(null);
  try{
   const response=await fetch('/api/risk/journal?update=true');if(!response.ok)throw Error();
   const next=await response.json() as Journal;
   const scored=next.forecasts?.scored??0;setResult({added:scored-(j?.forecasts?.scored??scored)});feed.refresh();
  }catch{setResult({});}finally{setUpdating(false);}
 }
 const charts=useMemo(()=>{
  const series=(model:string,eligible:boolean)=>{
   const values=new Map<number,RiskRecord>();
   for(const r of j?.records||[])if(r.model===model&&r.eligible===eligible&&r.actual!=null&&!values.has(r.decision))values.set(r.decision,r);
   return [...values.values()].sort((a,b)=>a.decision-b.decision);
  };
  return ([true,false] as const).flatMap(eligible=>{
   const points=series('M1',eligible),upper=series('Q1',eligible);
   if(!points.length)return [];
   const bound=new Map(upper.map(r=>[r.decision,r.volatility]));
   const over=points.filter(r=>Math.sqrt(r.actual!)>(bound.get(r.decision)??Infinity));
   const base={points:true,format:'percent' as const};
   const lines:Line[]=[
    {...base,radius:7,name:t('series.actual'),color:'#c3ceda',data:points.map(r=>({t:r.decision,value:Math.sqrt(r.actual!)*100}))},
    ...(over.length?[{...base,radius:7,name:t('series.over'),color:'#f28d9d',data:over.map(r=>({t:r.decision,value:Math.sqrt(r.actual!)*100}))}]:[]),
    {...base,radius:5,name:t('risk.typical'),color:'#86b2f2',data:points.map(r=>({t:r.decision,value:r.volatility*100}))},
    {...base,radius:3,name:t('risk.upper'),color:'#e5ba66',data:upper.map(r=>({t:r.decision,value:r.volatility*100}))},
   ];
   return [{eligible,lines,n:bound.size,over:over.length}];
  });
 },[j,t]);
 function exportCsv(){
  downloadCsv('quantara-track-record.csv',[['decision','generated','method','forecast_volatility','actual_volatility','classification'],
   ...(j?.records??[]).map(r=>[new Date(r.decision).toISOString(),new Date(r.generatedAt).toISOString(),names(t)[r.model]??r.model,r.volatility,r.actual!=null?Math.sqrt(r.actual):'',r.classification])]);
 }
 return <Section title={t('journal.title')} heading={heading}>
  <div className="risk-actions"><button disabled={updating} onClick={update}>{updating?t('journal.checking'):t('journal.score')}</button>
   {!!j?.records.length&&<button onClick={exportCsv}>{t('csv')}</button>}</div>
  {result&&<p role={result.added==null?'alert':'status'} className={result.added==null?'amber':''}>{result.added==null?t('journal.failed'):result.added>0?t('journal.added',{n:result.added}):t('journal.nothing')}</p>}
  {!j?<Empty loading={feed.loading} retry={feed.error?feed.refresh:undefined} text={feed.loading?t('journal.loading'):t('journal.down')}/>:<>
   {none&&<p>{t('journal.none')} {open?t('journal.howToNow'):t('journal.howTo',{day:day(t,chance),in:relative(t,chance)})}</p>}
   {j.forecasts&&<p className="muted">{[t('journal.scored',{n:j.forecasts.scored}),
     ...(['waiting','late','missing'] as const).filter(k=>j.forecasts![k]>0).map(k=>t(`journal.${k}`,{n:j.forecasts![k]}))].join(' · ')}</p>}
  </>}
  {j&&Object.keys(j.metrics).length>0&&<Table label={t('journal.title')}><thead><tr><th>{t('col.method')}</th><th>{t('journal.colForecasts')}</th><th>{t('journal.colPeriod')}</th><th>{t('journal.colLoss')}</th><th>{t('journal.colBench')}</th></tr></thead>
   <tbody>{Object.entries(j.metrics).map(([k,v])=><tr key={k}><td data-label={t('col.method')}>{names(t)[k]} · {v.metric}</td><td className="num" data-label={t('journal.colForecasts')}>{v.n}</td><td data-label={t('journal.colPeriod')}>{day(t,v.first)} – {day(t,v.last)}</td><td className="num" data-label={t('journal.colLoss')}>{short(t,v.loss)}</td><td className="num" data-label={t('journal.colBench')}>{short(t,v.benchmarkLoss)}</td></tr>)}</tbody>
  </Table>}
  {charts.map(({eligible,lines,n,over})=><div key={String(eligible)}><h3>{t('journal.chart',{kind:t(eligible?'journal.prospective':'journal.retrospective')})}</h3>
    <Chart theme={theme} label={t('journal.chart',{kind:t(eligible?'journal.prospective':'journal.retrospective')})} height={240} lines={lines}/>{eligible&&n>0&&<p>{t('journal.over',{over,n})}</p>}</div>)}
  <p className="muted">{t('journal.note')}</p>
 </Section>;
}

const points=(t:T,x:number)=>number(t.locale,x,3);
/* One forecast number in the backtest: the verdict first, then the evidence per test. A win on the error score alone says so in the verdict itself. */
function Verdict({name,panels,wins,scoreOnly=false,head,cells,note}:{name:string;scoreOnly?:boolean;panels:Research['panels'];wins:(p:Research['panels'][number])=>boolean;head:string[];cells:(p:Research['panels'][number])=>ReactNode[];note:string}){
 const t=useT();
 const won=panels.filter(wins),lost=panels.filter(p=>!wins(p)),venues=(list:Research['panels'])=>list.map(p=>p.venue).join(', ');
 return <div className="verdict"><h3>{t(!lost.length?(scoreOnly?'bt.betterScore':'bt.better'):won.length?'bt.mixed':'bt.worse',{name})}</h3>
  <p>{!lost.length?t(scoreOnly?'bt.allScore':'bt.all'):won.length?t('bt.split',{won:venues(won),lost:venues(lost)}):t('bt.none')}</p>
  <Table label={t('bt.title')+' · '+name}><thead><tr><th>{t('bt.test')}</th>{head.map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{panels.map(p=><tr key={p.venue}><td data-label={t('bt.test')}><span><b>{p.venue}</b><br/><span className="muted">{period(t,p.period)} · {t('bt.days',{n:p.n})}</span></span></td>{cells(p).map((c,i)=><td key={head[i]} data-label={head[i]}><span>{c}</span></td>)}</tr>)}</tbody></Table>
  <p className="muted">{note}</p></div>;
}

export function ResearchPerformance({theme,onChange}:{theme:string;onChange:()=>void}){
 const t=useT();
 const {value,error,loading,refresh}=useFeed<Research>('/api/risk/research',120000);
 const journal=useFeed<Journal>('/api/risk/journal',30000);
 // Both results sit above the model tools, so a link there waits for both.
 const settled=!loading&&!journal.loading;
 const n=names(t);
 const against=(v:string)=><span className="muted">{t('bt.against',{v})}</span>;
 const upperWins=(p:Research['panels'][number])=>p.quantileVerdict==='EXPLORATORY_QUANTILE_CANDIDATE';
 const ruleCloser=value?.panels.every(({metrics:m})=>Math.abs(m.Q0.coverage-.9)<Math.abs(m.Q1.coverage-.9));
 return <div className="stack"><Section title={t('bt.title')}>
  {!value?<Empty loading={loading} retry={error?refresh:undefined} text={loading?t('bt.loading'):t('bt.down')}/>:<>
  <Verdict name={t('bt.upperTitle')} panels={value.panels} wins={upperWins} scoreOnly={ruleCloser} head={[t('bt.score'),t('bt.held')]}
   cells={({metrics:m})=>[<span className="num">{Math.round(100*m.Q1.mean_pinball/m.Q0.mean_pinball)}</span>,<><span className="num">{pct(t,m.Q1.coverage)}</span> {against(pct(t,m.Q0.coverage))}</>]}
   note={t('bt.scoreNote')+(ruleCloser&&!value.panels.every(upperWins)?' '+t('bt.ruleCloser'):'')}/>
  <Verdict name={t('bt.typical')} panels={value.panels} wins={p=>p.meanVerdict==='HAR_CANDIDATE'} head={[t('bt.main'),t('bt.miss')]}
   cells={({metrics:m})=>[t(m.M1.qlike<m.M0.qlike?'bt.wins':'bt.loses'),<><span className="num">{points(t,m.M1.volatilityMaePp)}</span> {against(points(t,m.M0.volatilityMaePp))}</>]}
   note={t('bt.mainNote')}/>
  <p>{t('bt.direction')}</p>
  <p className="muted">{t('bt.rule')}</p>
  <details className="more"><summary>{t('bt.more')}</summary>
   <p className="muted">{t('bt.note')}</p>
   {value.panels.map(p=>{const m=p.metrics;return <div key={p.venue}><h3>{p.venue}</h3>
    <Table label={p.venue+' · '+t('bt.typical')}><thead><tr><th>{t('col.method')}</th><th>QLIKE</th><th>MAE</th><th>RMSE</th><th>MAE (pp)</th><th>Pearson</th><th>Spearman</th></tr></thead>
     <tbody>{['M1','M0'].map(k=><tr key={k}><td data-label={t('col.method')}><span>{n[k]} <span className="muted">· {t(roles[k])}</span></span></td>{([['qlike','QLIKE'],['mae','MAE'],['rmse','RMSE'],['volatilityMaePp','MAE (pp)'],['pearson','Pearson'],['spearman','Spearman']] as const).map(([f,l])=><td className="num" key={f} data-label={l}>{short(t,m[k][f])}</td>)}</tr>)}</tbody></Table>
    <Table label={p.venue+' · '+t('bt.upperTitle')}><thead><tr><th>{t('col.method')}</th><th>Pinball</th><th>{t('bt.coverage')}</th><th>{t('bt.exceeded')}</th></tr></thead>
     <tbody>{['Q1','Q0'].map(k=><tr key={k}><td data-label={t('col.method')}><span>{n[k]} <span className="muted">· {t(roles[k])}</span></span></td><td className="num" data-label="Pinball">{short(t,m[k].mean_pinball)}</td><td className="num" data-label={t('bt.coverage')}>{pct(t,m[k].coverage)}</td><td className="num" data-label={t('bt.exceeded')}>{t('bt.ofN',{n:m[k].exceedance_n,total:p.n})}</td></tr>)}</tbody></Table>
   </div>;})}
  </details>
  </>}
 </Section><Track theme={theme} feed={journal} settled={settled}/><Management onChange={onChange} settled={settled}/></div>;
}

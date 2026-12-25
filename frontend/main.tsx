import {Component,useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type ErrorInfo,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity,ArrowDownRight,ArrowUpRight,ChevronLeft,Cpu,Gauge,LayoutGrid,Menu,RefreshCw,Settings,Wallet,X} from 'lucide-react';
import {BrandMark} from './brand';
import {Chart,show,type Bar,type Line,type Point} from './chart';
import {useFeed,useStream} from './feeds';
import {hourlyDays,portfolio,type Book,type Day} from './finance';
import {LangProvider,languages,number,translator,useT,type Lang} from './i18n';
import {clock,day,decimal,parseDecimal,when,WIB} from './format';
import {Empty} from './ui';
import {Simulator,type Draft,type Risk} from './simulator';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import {current,GUIDE,MODEL_TOOLS,pct,ResearchPerformance,RiskForecastWorkspace,RiskSummary,type Recent,type RiskForecasts,type Year} from './risk-intelligence';
import './style.css';
import {LandingPage} from './landing';

const pages=[['overview',LayoutGrid],['prediction',Cpu],['intelligence',Activity],['simulator',Wallet],['performance',Gauge],['settings',Settings]] as const;
type Page=typeof pages[number][0];
const frames=['15m','1h','4h','1d'];
const defaults={lang:(navigator.language.toLowerCase().startsWith('id')?'id':'en') as Lang,tf:'1h',model:'ridge',refresh:5,fee:10,balance:10000,theme:'midnight'};
type Prefs=typeof defaults;
type Envelope<T>={data:T|null;status:string;receivedAt:number|null;sourceTime:number|null};
type Quote={price:number;change:number;high:number;low:number;volume:number;sourceTime:number};
type Conditions={status:string;sourceTime?:number;momentum?:Record<string,number>;vol7?:number;vol30?:number;sigma?:number;volume?:number;taker?:number;regime?:string};
type Derivatives={source:'Gate';contract:'BTC_USDT';funding:Envelope<Point[]>;interest:Envelope<Point[]>};
const PHONE='(max-width:720px)';
const DAY=86_400_000,HOUR=3_600_000;
const PAIR_AXIS=96;
function local<T,>(key:string,initial:T){
 const [v,set]=useState<T>(()=>{
  try{
   const parsed=JSON.parse(localStorage.getItem(key)||'null');
   if(parsed==null)return initial;
   if(typeof initial==='object'&&initial!==null&&!Array.isArray(initial)){
    return typeof parsed==='object'&&!Array.isArray(parsed)?{...initial,...parsed}:initial;
   }
   return parsed;
  }catch{return initial;}
 });
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(v));}catch{}},[key,v]);return [v,set] as const;
}
function useMedia(query:string){
 const [match,set]=useState(()=>matchMedia(query).matches);
 useEffect(()=>{const media=matchMedia(query),go=()=>set(media.matches);media.addEventListener('change',go);return()=>media.removeEventListener('change',go);},[query]);
 return match;
}
class AppErrorBoundary extends Component<{children:ReactNode},{message:string}>{
 state={message:''};
 static getDerivedStateFromError(error:Error){return {message:error?.message||'Unexpected render error.'};}
 componentDidCatch(error:Error,info:ErrorInfo){console.error('Quantara UI error:',error,info);}
 render(){
  if(this.state.message){
   return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24,background:'#070d16',color:'#eff5fc'}}>
    <div style={{maxWidth:460,padding:24,borderRadius:12,border:'1px solid #233349',background:'#0d1624',display:'grid',gap:12}}>
     <h1 style={{fontSize:20}}>Quantara encountered a display error</h1>
     <p style={{color:'#9fb3c9',margin:0}}>{this.state.message}</p>
     <button type="button" className="primary" onClick={()=>location.reload()}>Reload page</button>
    </div>
   </div>;
  }
  return this.props.children;
 }
}
function Logo(){return <BrandMark size={36}/>}
function Panel({title,aside,children,extra=''}:{title:string;aside?:ReactNode;children:ReactNode;extra?:string}){return <section className={'panel '+extra}><div className="panel-title"><h2>{title}</h2>{aside}</div>{children}</section>}
function Metric({label,value,detail,tone=''}:{label:string;value:ReactNode;detail?:string;tone?:string}){return <div className="metric"><span>{label}</span><strong className={tone}>{value}</strong>{detail&&<small>{detail}</small>}</div>}
function Field({name,saved=false,children}:{name:string;saved?:boolean;children:ReactNode}){const t=useT();return <div className="field-slot"><label className="field"><span>{name}</span>{children}</label><span className="saved" role="status">{saved&&t('set.saved')}</span></div>}
function SettingNumber({label,value,min,max,saved,onCommit}:{
  label:string;saved:boolean;value:number;min:number;max:number;onCommit:(value:number)=>void;
}){
  const t=useT();
  const errorId=useId();
  const [error,setError]=useState('');

  function commit(input:HTMLInputElement){
    const number=parseDecimal(input.value,t.locale);
    if(!input.value.trim()){
      setError(t('num.missing'));
    }else if(Number.isNaN(number)){
      setError(t('num.invalid'));
    }else if(number<min||number>max){
      setError(t('num.range',{min:min.toLocaleString(t.locale),max:max.toLocaleString(t.locale)}));
    }else{
      setError('');
      input.value=decimal(t.locale,number);
      if(number!==value)onCommit(number);
    }
  }

  return <div className="setting-number">
    <Field name={label} saved={saved}>
      <input
        key={t.locale}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        required
        defaultValue={decimal(t.locale,value)}
        aria-invalid={error?true:undefined}
        aria-describedby={error?errorId:undefined}
        onInput={()=>setError('')}
        onBlur={event=>commit(event.currentTarget)}
        onKeyDown={event=>{
          if(event.nativeEvent.isComposing)return;
          if(event.key==='Enter'){
            event.preventDefault();
            commit(event.currentTarget);
          }else if(event.key==='Escape'){
            event.preventDefault();
            event.currentTarget.value=decimal(t.locale,value);
            setError('');
          }
        }}
      />
    </Field>
    <div id={errorId} role="status" className="field-error">{error}</div>
  </div>;
}

function VolatilityHistory({days:all,forecast,start,loading,retry}:{days:Day[];forecast?:number;start?:number;loading:boolean;retry:()=>void}){
 const t=useT();
 const days=all.slice(-7);
 const max=Math.max(forecast??0,...days.map(d=>d.value));
 const row=(label:string,value:number,extra='')=><li key={label} className={extra}><span>{label}</span><span className="bar" aria-hidden="true"><i style={{width:(100*value/max)+'%'}}/></span><b>{pct(t,value)}</b></li>;
 return <Panel title={t('history.title')} extra="history">
  {days.length?<><ol className="days">{days.map(d=>row(day(t,d.t+WIB),d.value))}{forecast!=null&&start!=null&&row(t('history.forecast'),forecast,'forecast')}</ol><p className="pad muted">{t('history.note')}</p></>
   :<Empty loading={loading} retry={loading?undefined:retry} text={loading?t('price.loading'):t('price.down')}/>}
 </Panel>;
}

function Intro({onClose}:{onClose:()=>void}){
 const t=useT();
 return <aside className="intro" aria-label={t('intro.title')}>
  <b>{t('intro.title')}</b>
  <ol><li>{t('intro.read')}</li><li><a href={GUIDE}>{t('intro.learn')}</a></li><li><a href="#simulator">{t('intro.try')}</a></li></ol>
  <button className="icon" onClick={onClose} aria-label={t('intro.close')} title={t('intro.close')}><X size={16}/></button>
 </aside>;
}

/* The workspace page in the address, or none for the landing page. The old risk page is now part of the forecast page. */
const workspacePage=():Page|undefined=>{const hash=location.hash.slice(1).split('/')[0];const page=hash==='risk'?'prediction':hash;return pages.find(p=>p[0]===page)?.[0];};
const route=():Page=>workspacePage()??'overview';
function App(){
 const [stored,setPrefs]=local('quantara-settings-v1',defaults);
 // Older saved settings have no language; fill gaps from the defaults.
 const prefs:Prefs={...defaults,...stored};
 const t=useMemo(()=>translator(prefs.lang==='id'?'id':'en'),[prefs.lang]);
 const fmt=(v?:number|null,d=2)=>number(t.locale,v,d);
 const signed=(v?:number)=>v==null?'—':(v>0?'+':'')+fmt(v)+'%';
 useEffect(()=>{document.documentElement.lang=t.lang;},[t.lang]);
 const [page,P]=useState(route),[collapse,C]=local('quantara-sidebar-v1',false),[drawer,D]=useState(false);
 const [overlays,setOverlays]=local('quantara-overlays-v1',{ema:false,volume:true});
 const [intro,setIntro]=local('quantara-intro-v1',true);
 // The chart's timeframe is a view; only Settings changes the saved default.
 const [tf,setTf]=useState(prefs.tf);
 const [reset,setReset]=useState(0);
 const [tick,T]=useState(Date.now());
 const [since,setSince]=useState<number|null>(null);
 const phone=useMedia(PHONE);
 const heading=useRef<HTMLHeadingElement>(null),menu=useRef<HTMLButtonElement>(null),side=useRef<HTMLElement>(null),main=useRef<HTMLElement>(null);
 const shownPage=useRef(page);
 useEffect(()=>{const go=()=>{P(route());D(false);window.scrollTo(0,0);};window.addEventListener('hashchange',go);const timer=setInterval(()=>T(Date.now()),1000);return()=>{window.removeEventListener('hashchange',go);clearInterval(timer);};},[]);
 const title=page==='overview'?t('title.overview'):t(`nav.${page}`);
 useEffect(()=>{document.title=title+' · Quantara';},[title]);
 useEffect(()=>{if(shownPage.current===page)return;shownPage.current=page;heading.current?.focus({preventScroll:true});},[page]);
 const open=drawer&&phone;
 useEffect(()=>{
  if(!open)return;
  side.current?.querySelector<HTMLElement>('button.drawer-close')?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){D(false);requestAnimationFrame(()=>menu.current?.focus());}};
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[open]);
 const closeDrawer=()=>{D(false);requestAnimationFrame(()=>menu.current?.focus());};
 const set=<K extends keyof Prefs>(k:K,v:Prefs[K])=>setPrefs(s=>({...defaults,...s,[k]:v}));
 const [saved,setSaved]=useState<{key:keyof Prefs}|null>(null);
 const save=<K extends keyof Prefs>(k:K,v:Prefs[K])=>{set(k,v);setSaved({key:k});};
 useEffect(()=>{if(!saved)return;const timer=setTimeout(()=>setSaved(null),2500);return()=>clearTimeout(timer);},[saved]);
 const showIntelligence=page==='intelligence';
 const quote=useFeed<Envelope<Quote>>('/api/quote',prefs.refresh*1000), candles=useFeed<Envelope<Bar[]>>('/api/candles?interval='+(showIntelligence?'1h':tf),30000);
 const hourly=useFeed<Envelope<Bar[]>>('/api/candles?interval=1h',300000);
 // The feed ends with the hour still in progress, which must not complete a day.
 const days=useMemo(()=>hourlyDays(hourly.value?.data?.filter(b=>b.t+HOUR<=(hourly.value?.receivedAt??0))),[hourly.value]);
 const year=useFeed<Year>('/api/risk/year',600_000).value??{values:[]};
 const conditions=useFeed<Conditions>('/api/conditions',60000),der=useFeed<Derivatives>('/api/derivatives',120000);
 const riskForecast=useFeed<RiskForecasts>('/api/risk/forecasts',30000);
 const riskData=riskForecast.value;
 const [storedBook,setBook]=local<Book|null>('quantara-book-v1',null);
 const book=storedBook??portfolio(prefs.balance);
 const draft=useRef<Draft>({});
 useEffect(()=>{void fetch('/api/risk/journal?update=true').catch(()=>{});},[]);
 const stream=useStream(tf,prefs.refresh<=5);
 const q=quote.value?.data,live=stream.time!=null&&tick-stream.time<15000;
 const rest=q!=null&&!quote.error&&quote.value?.status!=='stale'&&tick-q.sourceTime<60000;
 const price=live?stream.price:q?.price,fresh=Boolean(live||rest);
 const status=t(live?'status.live':quote.loading?'status.connecting':rest?'status.recent':q?'status.delayed':'status.down');
 const bars=candles.value?.data??undefined;
 const lastBar=bars?.at(-1);
 const liveBar=useMemo(()=>{
   const bar=stream.bar;
   if(bar&&lastBar&&bar.t>=lastBar.t&&stream.interval===tf&&Date.now()-(stream.barTime||0)<=30000)return bar;
 },[lastBar,stream.bar,stream.interval,stream.barTime,tf]);
 const market=conditions.value;
 const regime=market?.regime?t.server(market.regime):undefined;
 const month=market?.momentum?.['672'];
 const recent:Recent={week:market?.vol7!=null?market.vol7/Math.sqrt(7):undefined,month:market?.vol30!=null?market.vol30/Math.sqrt(30):undefined};
 // The card waits for the last full day too, so its headline does not change right after it appears.
 const observed=hourly.loading?{}:recent;
 const forecast=current(riskData);
 const risk:Risk|undefined=forecast.primary&&!forecast.ended?{value:forecast.primary.volatility,source:'forecast'}:recent.week!=null?{value:recent.week,source:'recent'}:undefined;
 const d=der.value?.source==='Gate'?der.value:undefined;
 const fundingHistory=d?.funding.data;
 const interestHistory=d?.interest.data;
 const funding=fundingHistory?.at(-1)?.value;
 const latestOi=interestHistory?.at(-1), oi=latestOi?.value;
 const previousOi=latestOi&&interestHistory?.find(p=>p.t===latestOi.t-DAY);
 const oiChange=latestOi&&previousOi?100*(latestOi.value/previousOi.value-1):undefined;
 const fundingLines=useMemo<Line[]>(()=>[{name:t('intel.funding'),data:fundingHistory?.map(p=>({...p,value:p.value*100}))??[],color:'#4bdbb3',format:'rate'}],[fundingHistory,t]);
 const hour=Math.floor(tick/HOUR)*HOUR;
 // Price and open interest sit in two panes over the same window, so neither scale bends the other.
 const paired=useMemo(()=>{
   const spot=showIntelligence?bars?.filter(b=>b.t<hour).map(b=>({t:b.t+HOUR,value:b.close}))??[]:[];
   const interest=interestHistory??[];
   if(!spot.length||!interest.length)return {spot,interest};
   const from=Math.max(spot[0].t,interest[0].t),to=Math.min(spot.at(-1)!.t,interest.at(-1)!.t);
   const within=(p:Point)=>p.t>=from&&p.t<=to;
   return {spot:spot.filter(within),interest:interest.filter(within)};
 },[showIntelligence,bars,interestHistory,hour]);
 const spotLines=useMemo<Line[]>(()=>[{name:t('intel.spot'),data:paired.spot,color:'#4bdbb3'}],[paired,t]);
 const interestLines=useMemo<Line[]>(()=>[{name:t('intel.oi'),data:paired.interest,color:'#e8bb7f',format:'compact'}],[paired,t]);
 const money=(v?:number)=>v==null?'—':fmt(v)+' USDT';
 const panelStatus=(e?:Envelope<unknown>)=>t(e?.data?(e.status==='stale'?'delayedData':der.error?'reconnecting':'publicSnapshot'):(der.loading?'loading':'unavailable'));
 const historyText=conditions.loading?t('pulse.loading'):conditions.error&&!market?t('pulse.down'):market&&!market.momentum?t('pulse.needs'):undefined;
 const feeds=[quote,candles,conditions,der,riskForecast];
 const refreshing=since!=null&&feeds.some(f=>(f.checkedAt??0)<since);
 const failed=since!=null&&!refreshing&&feeds.some(f=>f.error);
 const refresh=()=>{setSince(Date.now());feeds.forEach(f=>f.refresh());hourly.refresh();};
 const momentum=(h:string)=><Metric key={h} label={t(`p.${h as '4'|'24'|'168'|'672'}`)} value={market?.momentum?signed(market.momentum[h]*100):'—'} tone={market?.momentum?.[h]!=null?(market.momentum[h]>=0?'positive':'negative'):''}/>;
 const toggle=(key:'ema'|'volume')=>setOverlays(o=>({...o,[key]:!o[key]}));
 return <LangProvider value={t.lang}><div className={'shell '+(collapse?'collapsed ':'')+(open?'drawer ':'')+(prefs.theme==='slate'?'slate':'')}>
  <a className="skip" href="#main" onClick={e=>{e.preventDefault();main.current?.focus();}}>{t('skip')}</a>
  <aside className="sidebar" ref={side} inert={phone&&!drawer} role={open?'dialog':undefined} aria-modal={open||undefined} aria-label={open?t('nav.label'):undefined}>
   <div className="side-head"><a href="#home" className="brand" aria-label={'Quantara · '+t('nav.home')} title={t('nav.home')}><Logo/><div><b>Quantara</b></div></a>{phone&&<button className="icon drawer-close" onClick={closeDrawer} aria-label={t('menu.close')}><X size={19}/></button>}</div>
   <nav aria-label={t('nav.label')}>{pages.map(([key,Icon])=>{const label=t(`nav.${key}`);return <a key={key} href={'#'+key} aria-label={label} title={label} aria-current={page===key?'page':undefined} onClick={()=>D(false)}><Icon size={17}/><span>{label}</span></a>;})}</nav>
   <div className="side-foot"><span><i/> {t('side.local')}</span><button className="icon" aria-label={collapse?t('side.expand'):t('side.collapse')} onClick={()=>C(!collapse)}><ChevronLeft size={17}/></button></div>
  </aside>{open&&<button className="scrim" tabIndex={-1} onClick={closeDrawer} aria-label={t('menu.close')}/>}
  <div className="workspace" inert={open}><header className="top"><button ref={menu} className="icon mobile" onClick={()=>D(!drawer)} aria-label={t('menu.open')} aria-expanded={drawer}><Menu size={21}/></button><div className="pair"><b className="btc" aria-hidden="true">₿</b><strong>BTC / USDT</strong><span className="tag">SPOT</span></div><strong className={'mono top-price'+(page==='overview'?' repeated':'')}>{fmt(price)} USDT</strong>
   <div className="top-end"><span className={'connection '+(fresh?'connected':'')} role="status"><i/>{status}</span>
    <div className="segments lang" role="group" aria-label={t('set.language')}>{languages.map(l=><button key={l.value} lang={l.value} aria-pressed={t.lang===l.value} aria-label={l.label} onClick={()=>set('lang',l.value)}>{l.value.toUpperCase()}</button>)}</div>
    <button className="icon" title={t('top.refresh')} aria-label={t('top.refresh')} disabled={refreshing} onClick={refresh}><RefreshCw size={16} className={refreshing?'spin':''}/></button></div></header>
  <main id="main" ref={main} tabIndex={-1}><div className="heading"><div><h1 ref={heading} tabIndex={-1}>{title}</h1><p>{t(`desc.${page}`)}</p></div><div className="asof"><span className="asof-label">{t('asof')}</span><span className="market-time">{clock(t,live?stream.time:q?.sourceTime)}</span></div></div>
  {failed&&<p className="amber status-line" role="status">{t('top.failed')}</p>}
  {page==='prediction'?<RiskForecastWorkspace data={riskData} recent={observed} days={days} year={year} loading={riskForecast.loading} error={riskForecast.error} receivedAt={riskForecast.at} retry={riskForecast.refresh}/>
  :page==='simulator'?<Simulator price={price} fresh={fresh} defaultFee={prefs.fee} defaultBalance={prefs.balance} theme={prefs.theme} risk={risk} book={book} setBook={setBook} draft={draft} hourly={hourly.value?.data??undefined}/>
  :page==='performance'?<ResearchPerformance theme={prefs.theme} onChange={riskForecast.refresh}/>
  :page==='settings'?<Panel title={t('set.title')} extra="settings-panel"><div className="pad forms settings-form"><Field name={t('set.language')} saved={saved?.key==='lang'}><select value={t.lang} onChange={e=>save('lang',e.target.value as Lang)}>{languages.map(l=><option key={l.value} value={l.value} lang={l.value}>{l.label}</option>)}</select></Field><Field name={t('set.tf')} saved={saved?.key==='tf'}><select value={prefs.tf} onChange={e=>{save('tf',e.target.value);setTf(e.target.value);}}>{frames.map(f=><option key={f}>{f}</option>)}</select></Field><Field name={t('set.refresh')} saved={saved?.key==='refresh'}><select value={prefs.refresh} onChange={e=>save('refresh',Number(e.target.value))}><option value="5">{t('set.refresh5')}</option><option value="15">{t('set.refresh15')}</option><option value="60">{t('set.refresh60')}</option></select></Field><SettingNumber label={t('set.balance')} value={prefs.balance} min={1} max={1e9} saved={saved?.key==='balance'} onCommit={v=>{save('balance',v);if(!book.trades.length)setBook(null);}}/><SettingNumber label={t('set.fee')} value={prefs.fee/100} min={0} max={5} saved={saved?.key==='fee'} onCommit={v=>{save('fee',+(v*100).toFixed(4));draft.current.fee=undefined;}}/><Field name={t('set.theme')} saved={saved?.key==='theme'}><select value={prefs.theme} onChange={e=>save('theme',e.target.value)}><option value="midnight">{t('set.midnight')}</option><option value="slate">{t('set.slate')}</option></select></Field><p className="muted wide">{t('set.note')}</p><p className="wide"><a href={MODEL_TOOLS}>{t('set.model')}</a></p></div></Panel>
  :page==='intelligence'?<>
   <Panel title={t('intel.title')} aside={<span className="tag">{market?.status==='stale'?t('delayedData'):conditions.error?t('reconnecting'):when(t,market?.sourceTime)}</span>}>
    {market?.momentum?<div className="groups">
     <div className="group momentum"><h3>{t('intel.momentum')}</h3><div className="stats">{['4','24','168','672'].map(momentum)}</div></div>
     <div className="group"><h3>{t('intel.volatility')}</h3><div className="stats"><Metric label={t('p.168')} value={pct(t,recent.week)}/><Metric label={t('intel.days30')} value={pct(t,recent.month)}/></div></div>
     <div className="group"><h3>{t('intel.activity')}</h3><div className="stats"><Metric label={t('intel.volume')} value={market.volume!=null?fmt(market.volume,0)+' BTC':'—'}/><Metric label={t('intel.taker')} value={pct(t,market.taker)}/></div></div>
    </div>:<Empty loading={conditions.loading} retry={conditions.loading?undefined:conditions.refresh} text={historyText??t('pulse.none')}/>}
    <p className="pad muted rule">{t('intel.note')}</p></Panel>
   <div className="split">
    <Panel title={t('intel.funding')} aside={<span className="tag">{panelStatus(d?.funding)}</span>}>
     {fundingHistory?.length?<Chart theme={prefs.theme} label={t('intel.funding')} height={270} lines={fundingLines}/>:<Empty text={der.loading?t('intel.fundingLoading'):t('intel.fundingDown')} loading={der.loading} retry={der.loading?undefined:der.refresh}/>}
     <p className="pad">{t('intel.fundingExplain')}</p>
     <p className="pad muted">{t('intel.fundingNote')}{d?.funding.sourceTime?' · '+t('intel.latest',{date:when(t,d.funding.sourceTime)}):null}</p>
    </Panel>
    <Panel title={t('intel.oiTitle')} aside={<span className="tag">{interestHistory?.length?panelStatus(d?.interest):paired.spot.length?t('intel.spotOnly'):panelStatus(d?.interest)}</span>}>
     {paired.spot.length>0&&<><h3 className="pane">{t('intel.spot')}</h3><Chart theme={prefs.theme} label={t('intel.spot')} height={180} axisWidth={PAIR_AXIS} lines={spotLines}/></>}
     {paired.interest.length>0&&<><h3 className="pane">{t('intel.oi')}</h3><Chart theme={prefs.theme} label={t('intel.oi')} height={180} axisWidth={PAIR_AXIS} lines={interestLines}/></>}
     {!paired.spot.length&&!paired.interest.length&&<Empty text={der.loading||candles.loading?t('intel.historyLoading'):t('intel.historyDown')} loading={der.loading||candles.loading} retry={()=>{candles.refresh();der.refresh();}}/>}
     <p className="pad muted">{t('intel.legend')}{oiChange!=null&&' '+t('intel.oiChange',{v:signed(oiChange)})}</p>
     {!interestHistory?.length&&!der.loading&&paired.spot.length>0&&<div className="pad"><button onClick={der.refresh}>{t('intel.retryGate')}</button></div>}
     {candles.value?.status==='stale'&&<p className="pad muted">{t('intel.spotDelayed')}</p>}
    </Panel>
   </div></>
  :<div className="overview">
   {intro&&<Intro onClose={()=>{setIntro(false);heading.current?.focus();}}/>}
   <RiskSummary lead data={riskData} recent={observed} days={days} year={year} loading={riskForecast.loading} error={riskForecast.error} receivedAt={riskForecast.at} retry={riskForecast.refresh}/>
   <section className={'panel market-strip'+(q&&!rest?' old':'')} aria-label={t('strip.label')}><Metric label={t('strip.last')} value={money(price)} detail={fresh?undefined:status}/><Metric label={t('strip.change')} value={signed(q?.change)} tone={q?q.change>=0?'positive':'negative':''} detail={q&&!rest?t('strip.asof',{time:clock(t,q.sourceTime)}):undefined}/><Metric label={t('strip.high')} value={money(q?.high)}/><Metric label={t('strip.low')} value={money(q?.low)}/><Metric label={t('strip.volume')} value={q?t('strip.billions',{n:fmt(q.volume/1e9,3)}):'—'}/></section>
   <div className="market-grid"><div className="stack">
    <section className="panel price-panel" tabIndex={-1} aria-label={t('price.title')} onKeyDown={e=>{
      // Shortcuts work only while focus is inside this panel.
      if(e.ctrlKey||e.metaKey||e.altKey)return;
      const at=['1','2','3','4'].indexOf(e.key);
      if(at>=0)setTf(frames[at]);else if(e.key==='e')toggle('ema');else if(e.key==='v')toggle('volume');
     }}><div className="panel-title"><h2>{t('price.title')}</h2>{q&&<span className={'phone-change mono '+(q.change>=0?'positive':'negative')}>{signed(q.change)} <small>{t('p.24')}</small></span>}<span className="tag">Binance spot</span></div>
     <div className="toolbar"><div className="segments" role="group" aria-label={t('price.frames')}>{frames.map(f=><button key={f} aria-pressed={tf===f} onClick={()=>setTf(f)}>{f}</button>)}</div><div className="segments overlays" role="group" aria-label={t('price.overlays')}><button aria-pressed={overlays.ema} onClick={()=>toggle('ema')}>EMA 20</button><button aria-pressed={overlays.volume} onClick={()=>toggle('volume')}>{t('ohlc.volume')}</button><button onClick={()=>setReset(n=>n+1)}>{t('price.reset')}</button></div></div>
     {bars?.length?<Chart theme={prefs.theme} label={t('chart.candles')} key={tf} bars={bars} liveBar={liveBar} ema={overlays.ema} volume={overlays.volume} height={405} reset={reset}/>:<Empty loading={candles.loading} text={candles.loading?t('price.loading'):t('price.down')} retry={candles.loading?undefined:candles.refresh}/>}
     <div className="chart-note"><span>{candles.error||candles.value?.status==='stale'?t('price.delayed'):t('price.note')}{overlays.ema?' · '+t('price.ema'):''}</span><span>{t('price.fetched')} {clock(t,candles.value?.receivedAt)}</span><span className="keys">{t('price.keys')}</span></div></section>
   </div>
   <div className="stack">
    <Panel title={t('pulse.title')} aside={<Activity size={17}/>}><div className="pad"><div className={'regime'+(month!=null&&month<0?' down':'')}>{month!=null?(month>=0?<ArrowUpRight size={19}/>:<ArrowDownRight size={19}/>):<Activity size={17}/>} {regime||t('pulse.none')}</div><p className="muted">{historyText??t('pulse.explain')}{market&&(market.status==='stale'||conditions.error)?t('pulse.delayed'):''}</p><dl><div><dt>{t('pulse.funding')}</dt><dd>{funding==null?t('unavailable'):<span className="mono">{show(t,100*funding,'rate')}{d?.funding.status==='stale'?' · '+t('delayed'):''}</span>}</dd></div><div><dt>{t('pulse.oi')}</dt><dd>{oiChange==null?(oi==null?t('unavailable'):<span className="mono">{fmt(oi,0)} {t('contracts')}</span>):<span className="mono">{signed(oiChange)}{d?.interest.status==='stale'?' · '+t('delayed'):''}</span>}</dd></div></dl><p className="muted">{t('pulse.define')}</p><a href="#intelligence">{t('pulse.link')} <ArrowUpRight size={13}/></a></div></Panel>
    <VolatilityHistory days={days} forecast={forecast.ended?undefined:forecast.primary?.volatility} start={forecast.primary?.targetStart} loading={hourly.loading} retry={hourly.refresh}/>
   </div></div></div>}
   <footer><span>{t('footer.edu')}</span><span>{t('footer.data')}</span><a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">{t('footer.charts')}</a></footer>
  </main></div></div></LangProvider>;
}
function Root(){
 const [workspace,setWorkspace]=useState(()=>workspacePage()!==undefined);
 useEffect(()=>{
  const go=()=>{
   setWorkspace(workspacePage()!==undefined);
   const hash=location.hash.slice(1);
   if(!hash||hash==='home')window.scrollTo(0,0);
  };
  window.addEventListener('hashchange',go);
  return()=>window.removeEventListener('hashchange',go);
 },[]);
 // Runs before a page's own effects, so a link to a section inside it still scrolls there.
 useLayoutEffect(()=>{window.scrollTo({top:0,behavior:'instant'});},[workspace]);
 // The landing page is in English; the workspace sets its own title and language.
 useEffect(()=>{if(!workspace){document.title='Quantara: BTC/USDT Market Intelligence';document.documentElement.lang='en';}},[workspace]);
 return workspace?<App/>:<LandingPage/>;
}
createRoot(document.getElementById('root')!).render(<AppErrorBoundary><Root/></AppErrorBoundary>);

import React,{useEffect,useId,useMemo,useState,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity,ArrowDownRight,ArrowUpRight,ChartCandlestick,ChevronLeft,Cpu,Gauge,LayoutGrid,Menu,Radio,RefreshCw,Settings,Wallet} from 'lucide-react';
import {Chart,type Bar,type Point} from './chart';
import {useFeed,useStream} from './feeds';
import {fill,portfolio,stress,type Book,type Side} from './finance';
import {LangProvider,languages,number,translator,useT,type Lang} from './i18n';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import {Management,ResearchPerformance,RiskForecastWorkspace,RiskSummary,type RiskForecasts} from './risk-intelligence';
import './style.css';

const pages=[['overview',LayoutGrid],['prediction',Cpu],['intelligence',Activity],['simulator',Wallet],['performance',Gauge],['settings',Settings]] as const;
type Page=typeof pages[number][0];
const frames=['15m','1h','4h','1d'];
// Number locale follows the language setting; App sets it before rendering children.
let locale='en-US';
const fmt=(v?:number|null,d=2)=>number(locale,v,d);
const pct=(v?:number|null,d=2)=>v==null?'—':fmt(v*100,d)+'%';
const signed=(v?:number)=>v==null?'—':(v>0?'+':'')+fmt(v)+'%';
const date=(t?:number|null)=>t?new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC':'—';
function MarketTime({value}:{value?:number|null}){
 const instant=new Date(value||NaN);
 if(!Number.isFinite(instant.getTime()))return <span className="market-time">—</span>;
 const iso=instant.toISOString();
 return <time className="market-time" dateTime={iso}>{iso.slice(11,19)} UTC</time>;
}
const defaults={lang:'en' as Lang,currency:'USDT',tf:'1h',model:'ridge',refresh:5,fee:10,balance:10000,theme:'midnight'};
type Prefs=typeof defaults;
type Envelope<T>={data:T|null;status:string;receivedAt:number|null;sourceTime:number|null};
type Quote={price:number;change:number;high:number;low:number;volume:number;sourceTime:number};
type Conditions={status:string;sourceTime?:number;momentum?:Record<string,number>;vol7?:number;vol30?:number;sigma?:number;volume?:number;taker?:number;regime?:string};
type Derivatives={source:'Gate';contract:'BTC_USDT';funding:Envelope<Point[]>;interest:Envelope<Point[]>};
function local<T,>(key:string,initial:T){
 const [v,set]=useState<T>(()=>{try{return JSON.parse(localStorage.getItem(key)||'null')??initial;}catch{return initial;}});
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(v));}catch{}},[key,v]);return [v,set] as const;
}
function Logo(){return <svg viewBox="0 0 36 36" width="34" height="34" fill="none" aria-hidden="true"><rect width="36" height="36" rx="8" fill="#4bdbb3"/><path d="M24 23a9 9 0 1 0-11 3m8-5 6 6M9 22l6-5 4 2 7-7" stroke="#092720" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
function Panel({title,aside,children,extra=''}:{title:string;aside?:ReactNode;children:ReactNode;extra?:string}){return <section className={'panel '+extra}><div className="panel-title"><h2>{title}</h2>{aside}</div>{children}</section>}
function Metric({label,value,detail,tone=''}:{label:string;value:ReactNode;detail?:string;tone?:string}){return <div className="metric"><span>{label}</span><strong className={tone}>{value}</strong>{detail&&<small>{detail}</small>}</div>}
function Empty({text,loading=false,retry}:{text:string;loading?:boolean;retry?:()=>void}){const t=useT();return <div className="empty" role="status">{loading?<RefreshCw size={20} className="spin"/>:<Radio size={20}/>}<span>{text}</span>{retry&&<button onClick={retry}>{t('retry')}</button>}</div>}
function Field({name,children}:{name:string;children:ReactNode}){return <label className="field"><span>{name}</span>{children}</label>}
function Numeric({label,value,set,min=0,max}:{label:string;value:number;set:(n:number)=>void;min?:number;max?:number}){return <Field name={label}><input type="number" step="any" min={min} max={max} value={Number.isNaN(value)?'':value} onChange={e=>set(e.target.valueAsNumber)}/></Field>}
function SettingNumber({label,value,min,max,onCommit}:{
  label:string;value:number;min:number;max:number;onCommit:(value:number)=>void;
}){
  const t=useT();
  const errorId=useId();
  const [error,setError]=useState('');

  function commit(input:HTMLInputElement){
    const {badInput,valueMissing,rangeUnderflow,rangeOverflow}=input.validity;
    const number=input.valueAsNumber;
    if(badInput){
      setError(t('num.invalid'));
    }else if(valueMissing){
      setError(t('num.missing'));
    }else if(rangeUnderflow||rangeOverflow){
      setError(t('num.range',{min:min.toLocaleString(t.locale),max:max.toLocaleString(t.locale)}));
    }else{
      setError('');
      input.value=String(number);
      if(number!==value)onCommit(number);
    }
  }

  return <div className="setting-number">
    <Field name={label}>
      <input
        type="number"
        inputMode="decimal"
        required
        step="any"
        min={min}
        max={max}
        defaultValue={value}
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
            event.currentTarget.value=String(value);
            setError('');
          }
        }}
      />
    </Field>
    <div id={errorId} role="status" className="setting-number-error">{error}</div>
  </div>;
}
type Note={key:'sim.bought'|'sim.sold'|'sim.resetDone'|'sim.paused'}|{server:string};
function Simulator({price,fresh,prefs}:{price?:number;fresh:boolean;prefs:Prefs}){
 const t=useT();
 const [book,setBook]=local<Book>('quantara-book-v1',portfolio(prefs.balance));
 const [qty,Q]=useState(.01),[fee,F]=useState(prefs.fee),[initial,I]=useState(prefs.balance),[confirm,C]=useState(false),[note,N]=useState<Note|null>(null);
 function execute(side:Side){try{if(!price||!fresh){N({key:'sim.paused'});return;}setBook(fill(book,side,qty,price,fee));N({key:side==='BUY'?'sim.bought':'sim.sold'});}catch(e){N({server:(e as Error).message});}}
 const order=price&&qty>0&&Number.isFinite(qty)&&Number.isFinite(fee)?qty*price*(1+fee/10000):null;
 const equityLines=useMemo(()=>[{data:[{t:(book.trades[0]?.time||Date.now())-1000,value:book.initial},...book.trades.map(t=>({t:t.time,value:t.equity}))],color:'#4bdbb3'}],[book]);
 const message=note?('key' in note?t(note.key):t.server(note.server)):fresh?t('sim.ready',{price:fmt(price)}):t('sim.paused');
 return <><div className="split"><Panel title={t('sim.title')} aside={<span className="tag amber">{t('sim.virtual')}</span>}><div className="pad forms"><Numeric label={t('sim.qty')} value={qty} set={Q}/><Numeric label={t('sim.fee')} value={fee} set={F} max={500}/>{order!=null&&<p className={'wide order-preview '+(order>book.cash?'amber':'muted')}>{t('sim.preview',{cost:fmt(order),cash:fmt(book.cash)})}{order>book.cash?t('sim.short'):''}</p>}<div className="controls wide"><button className="primary" disabled={!fresh} onClick={()=>execute('BUY')}>{t('sim.buy')}</button><button disabled={!fresh||book.units===0} onClick={()=>execute('SELL')}>{t('sim.sell')}</button></div><p className="muted wide" role="status">{message}</p><Numeric label={t('sim.newBalance')} value={initial} set={I} min={1}/><button className="align" onClick={()=>C(true)}>{t('sim.reset')}</button>{confirm&&<div className="notice wide">{t('sim.confirm',{balance:fmt(initial)})}<button onClick={()=>C(false)}>{t('sim.cancel')}</button><button onClick={()=>{try{setBook(portfolio(initial));C(false);N({key:'sim.resetDone'});}catch(e){N({server:(e as Error).message});}}}>{t('sim.confirmReset')}</button></div>}</div></Panel><Panel title={t('pf.title')} aside={<span className="tag">{fresh?t('pf.market'):t('pf.stale')}</span>}><div className="stats pad"><Metric label={t('pf.equity')} value={fmt(price?book.cash+price*book.units:book.units===0?book.cash:undefined)}/><Metric label={t('pf.cash')} value={fmt(book.cash)}/><Metric label={t('pf.holdings')} value={fmt(book.units,6)}/><Metric label={t('pf.realized')} value={fmt(book.realized)}/><Metric label={t('pf.unrealized')} value={fmt(price?price*book.units-book.basis:undefined)}/></div>{book.trades.length?<Chart theme={prefs.theme} lines={equityLines} height={235}/>:<Empty text={t('pf.emptyChart')}/>}<p className="pad muted">{t('pf.note')}</p></Panel></div><Panel title={t('tx.title')}>{book.trades.length?<div className="scroll"><table><thead><tr><th>{t('tx.time')}</th><th>{t('tx.side')}</th><th>BTC</th><th>{t('tx.price')}</th><th>{t('tx.fee')}</th><th>{t('tx.pnl')}</th></tr></thead><tbody>{[...book.trades].reverse().map((tr,i)=><tr key={i}><td>{date(tr.time)}</td><td>{t(tr.side==='BUY'?'side.BUY':'side.SELL')}</td><td>{fmt(tr.qty,6)}</td><td>{fmt(tr.price)}</td><td>{fmt(tr.fee)}</td><td>{fmt(tr.pnl)}</td></tr>)}</tbody></table></div>:<Empty text={t('tx.empty')}/>}</Panel></>;
}
const route=():Page=>{const hash=location.hash.slice(1);const page=hash==='risk'?'prediction':hash;return pages.some(p=>p[0]===page)?page as Page:'overview';};
function App(){
 const [stored,setPrefs]=local('quantara-settings-v1',defaults);
 // Older saved settings have no language; fill gaps from the defaults.
 const prefs:Prefs={...defaults,...stored};
 const t=useMemo(()=>translator(prefs.lang==='id'?'id':'en'),[prefs.lang]);
 locale=t.locale;
 useEffect(()=>{document.documentElement.lang=t.lang;},[t.lang]);
 const [page,P]=useState(route),[collapse,C]=local('quantara-sidebar-v1',false),[drawer,D]=useState(false);
 const [ema,E]=useState(false),[volume,V]=useState(true),[tick,T]=useState(Date.now());
 useEffect(()=>{const go=()=>{P(route());D(false);window.scrollTo(0,0);};window.addEventListener('hashchange',go);const timer=setInterval(()=>T(Date.now()),1000);return()=>{window.removeEventListener('hashchange',go);clearInterval(timer);};},[]);
 const set=<K extends keyof Prefs>(k:K,v:Prefs[K])=>setPrefs(s=>({...defaults,...s,[k]:v}));
 const showIntelligence=page==='intelligence';
 const quote=useFeed<Envelope<Quote>>('/api/quote',prefs.refresh*1000), candles=useFeed<Envelope<Bar[]>>('/api/candles?interval='+(showIntelligence?'1h':prefs.tf),30000);
 const conditions=useFeed<Conditions>('/api/conditions',60000),der=useFeed<Derivatives>('/api/derivatives',120000);
 const riskForecast=useFeed<RiskForecasts>('/api/risk/forecasts',30000);
 const riskData=riskForecast.value;
 useEffect(()=>{void fetch('/api/risk/journal?update=true').catch(()=>{});},[]);
 const stream=useStream(prefs.tf,prefs.refresh<=5);
 const q=quote.value?.data,live=stream.time!=null&&tick-stream.time<15000;
 const rest=q!=null&&!quote.error&&quote.value?.status!=='stale'&&tick-q.sourceTime<60000;
 const price=live?stream.price:q?.price,fresh=Boolean(live||rest);
 const status=t(live?'status.live':quote.loading?'status.connecting':rest?quote.value?.status==='cached'?'status.cached':'status.snapshot':q?'status.delayed':'status.down');
 const bars=candles.value?.data??undefined;
 const lastBar=bars?.at(-1);
 const liveBar=useMemo(()=>{
   const bar=stream.bar;
   if(bar&&lastBar&&bar.t>=lastBar.t&&stream.interval===prefs.tf&&Date.now()-(stream.barTime||0)<=30000)return bar;
 },[lastBar,stream.bar,stream.interval,stream.barTime,prefs.tf]);
 const market=conditions.value;
 const regime=market?.regime?t.server(market.regime):undefined;
 const daily7=market?.vol7!=null?market.vol7/Math.sqrt(7):undefined, daily30=market?.vol30!=null?market.vol30/Math.sqrt(30):undefined;
 const d=der.value?.source==='Gate'?der.value:undefined;
 const fundingHistory=d?.funding.data;
 const interestHistory=d?.interest.data;
 const funding=fundingHistory?.at(-1)?.value;
 const latestOi=interestHistory?.at(-1), oi=latestOi?.value;
 const previousOi=latestOi&&interestHistory?.find(p=>p.t===latestOi.t-86_400_000);
 const oiChange=latestOi&&previousOi?100*(latestOi.value/previousOi.value-1):undefined;
 const fundingLines=useMemo(()=>[{data:fundingHistory?.map(p=>({...p,value:p.value*100}))??[],color:'#4bdbb3'}],[fundingHistory]);
 const hour=Math.floor(tick/3_600_000)*3_600_000;
 const spotHistory=useMemo(()=>showIntelligence?bars?.filter(b=>b.t<hour).map(b=>({t:b.t+3_600_000,value:b.close})):undefined,[showIntelligence,bars,hour]);
 const interestLines=useMemo(()=>[
   ...(spotHistory?.length?[{data:spotHistory,color:'#4bdbb3'}]:[]),
   ...(interestHistory?.length?[{data:interestHistory,color:'#e8bb7f',scale:'left',dashed:true}]:[]),
 ],[spotHistory,interestHistory]);
 const money=(v?:number)=>v==null?'—':prefs.currency==='BTC'&&price?fmt(v/price,6)+' BTC':fmt(v)+' USDT';
 const panelStatus=(e?:Envelope<unknown>)=>t(e?.data?(e.status==='stale'?'delayedData':der.error?'reconnecting':'publicSnapshot'):(der.loading?'loading':'unavailable'));
 const horizons=['4','24','168','672'] as const;
 return <LangProvider value={t.lang}><div className={'shell '+(collapse?'collapsed ':'')+(drawer?'drawer ':'')+(prefs.theme==='slate'?'slate':'')}>
  <aside className="sidebar"><a href="#overview" className="brand"><Logo/><div><b>Quantara</b></div></a>
   <nav aria-label={t('nav.label')}>{pages.map(([key,Icon])=>{const label=t(`nav.${key}`);return <a key={key} href={'#'+key} aria-label={label} title={label} aria-current={page===key?'page':undefined}><Icon size={17}/><span>{label}</span></a>;})}</nav>
   <div className="side-foot"><span><i/> {t('side.local')}</span><button className="icon" aria-label={collapse?t('side.expand'):t('side.collapse')} onClick={()=>C(!collapse)}><ChevronLeft size={17}/></button></div>
  </aside>{drawer&&<button className="scrim" onClick={()=>D(false)} aria-label={t('menu.close')}/>}
  <div className="workspace"><header className="top"><button className="icon mobile" onClick={()=>D(!drawer)} aria-label={t('menu.open')} aria-expanded={drawer}><Menu size={21}/></button><div className="pair"><b className="btc">₿</b><strong>BTC / USDT</strong><span className="tag">SPOT</span></div><strong className="mono top-price">{fmt(price)} USDT</strong><div className="top-end"><span className={'connection '+(fresh?'connected':'')}><i/>{status}</span><button className="icon" title={t('top.refresh')} aria-label={t('top.refresh')} onClick={()=>{quote.refresh();candles.refresh();conditions.refresh();der.refresh();}}><RefreshCw size={16}/></button></div></header>
  <main><div className="heading"><div><h1>{page==='overview'?t('title.overview'):t(`nav.${page}`)}</h1><p>{t(`desc.${page}`)}</p></div><div className="asof"><span className="asof-label">{t('asof')}</span><MarketTime value={live?stream.time:q?.sourceTime}/></div></div>
  {page==='prediction'?<div className="stack"><RiskForecastWorkspace data={riskData} loading={riskForecast.loading} theme={prefs.theme}/></div>:page==='simulator'?<Simulator price={price} fresh={fresh} prefs={prefs}/>:page==='performance'?<ResearchPerformance theme={prefs.theme}/>:page==='settings'?<div className="stack"><Panel title={t('set.title')} extra="settings-panel"><div className="pad forms settings-form"><Field name={t('set.language')}><select value={t.lang} onChange={e=>set('lang',e.target.value as Lang)}>{languages.map(l=><option key={l.value} value={l.value} lang={l.value}>{l.label}</option>)}</select></Field><Field name={t('set.currency')}><select value={prefs.currency} onChange={e=>set('currency',e.target.value)}><option value="USDT">USDT</option><option value="BTC">BTC</option></select></Field><Field name={t('set.tf')}><select value={prefs.tf} onChange={e=>set('tf',e.target.value)}>{frames.map(f=><option key={f}>{f}</option>)}</select></Field><Field name={t('set.refresh')}><select value={prefs.refresh} onChange={e=>set('refresh',Number(e.target.value))}><option value="5">{t('set.refresh5')}</option><option value="15">{t('set.refresh15')}</option><option value="60">{t('set.refresh60')}</option></select></Field><SettingNumber label={t('set.balance')} value={prefs.balance} min={1} max={1e9} onCommit={v=>set('balance',v)}/><SettingNumber label={t('set.fee')} value={prefs.fee} min={0} max={500} onCommit={v=>set('fee',v)}/><Field name={t('set.theme')}><select value={prefs.theme} onChange={e=>set('theme',e.target.value)}><option value="midnight">{t('set.midnight')}</option><option value="slate">{t('set.slate')}</option></select></Field><p className="muted wide">{t('set.note')}</p></div></Panel><Management onChange={riskForecast.refresh}/></div>:page==='intelligence'?<>
   <Panel title={t('intel.title')} aside={<span className="tag">{market?.status==='stale'?t('delayedData'):conditions.error?t('reconnecting'):date(market?.sourceTime)}</span>}><div className="pad stats">{horizons.map(h=><Metric key={h} label={t('intel.momentum',{p:t(`p.${h}`)})} value={market?.momentum?signed(market.momentum[h]*100):'—'} tone={market?.momentum?.[h]!=null?(market.momentum[h]>=0?'positive':'negative'):''}/>)}<Metric label={t('pulse.vol7')} value={pct(daily7)}/><Metric label={t('intel.vol30')} value={pct(daily30)}/><Metric label={t('intel.volume')} value={market?.volume!=null?fmt(market.volume,0)+' BTC':'—'}/><Metric label={t('intel.taker')} value={pct(market?.taker)}/></div><p className="pad muted rule">{regime?regime+'. ':t('intel.waiting')+' '}{t('intel.note')}</p></Panel>
   <div className="split">
    <Panel title={t('intel.funding')} aside={<span className="tag">{panelStatus(d?.funding)}</span>}>
     {fundingHistory?.length?<Chart theme={prefs.theme} height={270} lines={fundingLines}/>:<Empty text={der.loading?t('intel.fundingLoading'):t('intel.fundingDown')} loading={der.loading} retry={der.loading?undefined:der.refresh}/>}
     <p className="pad muted">{t('intel.fundingNote')}{d?.funding.sourceTime?' · '+t('intel.latest',{date:date(d.funding.sourceTime)}):null}</p>
    </Panel>
    <Panel title={t('intel.oiTitle')} aside={<span className="tag">{interestHistory?.length?panelStatus(d?.interest):spotHistory?.length?t('intel.spotOnly'):panelStatus(d?.interest)}</span>}>
     {interestLines.length?<Chart theme={prefs.theme} height={270} lines={interestLines}/>:<Empty text={der.loading||candles.loading?t('intel.historyLoading'):t('intel.historyDown')} loading={der.loading||candles.loading} retry={()=>{candles.refresh();der.refresh();}}/>}
     <p className="pad muted">{t('intel.legend')}</p>
     {oiChange!=null&&<p className="pad muted">{t('intel.oiChange',{v:signed(oiChange)})}</p>}
     {!interestHistory?.length&&!der.loading&&!!spotHistory?.length&&<div className="pad"><button onClick={der.refresh}>{t('intel.retryGate')}</button></div>}
     {candles.value?.status==='stale'&&<p className="pad muted">{t('intel.spotDelayed')}</p>}
    </Panel>
   </div></>:<>
   <section className="panel market-strip" aria-label={t('strip.label')}><Metric label={t('strip.last')} value={fmt(price)+' USDT'} detail={status}/><Metric label={t('strip.change')} value={signed(q?.change)} tone={q?q.change>=0?'positive':'negative':''}/><Metric label={t('strip.high')} value={money(q?.high)}/><Metric label={t('strip.low')} value={money(q?.low)}/><Metric label={t('strip.volume')} value={q?prefs.currency==='BTC'?money(q.volume):t('strip.billions',{n:fmt(q.volume/1e9,3)}):'—'}/></section>
   <div className="market-grid"><Panel title={t('price.title')} aside={<span className="tag">Binance spot</span>} extra="price-panel"><div className="toolbar"><div className="segments" role="group" aria-label={t('price.frames')}>{frames.map(f=><button key={f} aria-pressed={prefs.tf===f} onClick={()=>set('tf',f)}>{f}</button>)}</div><div className="segments overlays" role="group" aria-label={t('price.overlays')}><button aria-pressed={ema} onClick={()=>E(!ema)}>EMA 20</button><button aria-pressed={volume} onClick={()=>V(!volume)}>Volume</button></div></div>{bars?.length?<Chart theme={prefs.theme} key={prefs.tf} bars={bars} liveBar={liveBar} ema={ema} volume={volume} height={405}/>:<Empty loading={candles.loading} text={candles.loading?t('price.loading'):t('price.down')} retry={candles.loading?undefined:candles.refresh}/>}<div className="chart-note"><span>{candles.value?.status==='stale'?t('price.delayed'):t('price.note')}</span><span>{t('price.fetched')} <MarketTime value={candles.value?.receivedAt}/></span></div></Panel>
    <div className="stack"><Panel title={t('pulse.title')} aside={<Activity size={17}/>}><div className="pad"><div className="regime">{market?.momentum?.['672']!=null?(market.momentum['672']>=0?<ArrowUpRight size={19}/>:<ArrowDownRight size={19}/>):<Activity size={17}/>} {regime||t('pulse.none')}</div><p className="muted">{market?.momentum?t('pulse.explain'):t('pulse.needs')}{market?.status==='stale'?t('pulse.delayed'):''}</p><dl><div><dt>{t('pulse.vol7')}</dt><dd className="mono">{pct(daily7)}</dd></div><div><dt>{t('pulse.funding')}</dt><dd>{funding==null?t('unavailable'):<span className="mono">{pct(funding,4)}{d?.funding.status==='stale'?' · '+t('delayed'):''}</span>}</dd></div><div><dt>{t('pulse.oi')}</dt><dd>{oi==null?t('unavailable'):<span className="mono">{fmt(oi,0)} {t('contracts')}{d?.interest.status==='stale'?' · '+t('delayed'):''}</span>}</dd></div></dl><a href="#intelligence">{t('pulse.link')} <ArrowUpRight size={13}/></a></div></Panel><RiskSummary data={riskData} loading={riskForecast.loading}/></div></div></>}
   <footer><span>{t('footer.edu')}</span><span>{t('footer.data')}</span></footer>
  </main></div></div></LangProvider>;
}
createRoot(document.getElementById('root')!).render(<App/>);

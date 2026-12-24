import React,{Component,useEffect,useMemo,useState,type ErrorInfo,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity,ArrowDownRight,ArrowUpRight,ChartCandlestick,ChevronLeft,Cpu,Gauge,LayoutGrid,Menu,Radio,RefreshCw,Settings,Shield,Wallet} from 'lucide-react';
import {BrandMark} from './brand';
import {Chart,type Bar,type Point} from './chart';
import {useFeed,useStream} from './feeds';
import {fill,portfolio,stress,type Book,type Side} from './finance';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import {LandingPage} from './landing';

const pages=[['overview','Overview',LayoutGrid],['prediction','AI Prediction',Cpu],['intelligence','Market Intelligence',Activity],['risk','Risk Management',Shield],['simulator','Trading Simulator',Wallet],['performance','Model Performance',Gauge],['settings','Settings',Settings]] as const;
const workspaceRoutes=new Set<string>(pages.map(p=>p[0]));
const models={ridge:'Ridge Return',logistic:'Logistic Probability',har:'HAR Volatility',trend:'Deterministic Trend',oi:'Open Interest'};
const frames=['15m','1h','4h','1d'];
const fmt=(v?:number|null,d=2)=>v==null||!Number.isFinite(v)?'—':v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=(v?:number|null,d=2)=>v==null?'—':fmt(v*100,d)+'%';
const signed=(v?:number)=>v==null?'—':(v>0?'+':'')+fmt(v)+'%';
const date=(t?:number|null)=>t?new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC':'—';
const clock=(t?:number|null)=>t?new Date(t).toISOString().slice(11,19)+' UTC':'—';
const defaults={currency:'USDT',tf:'1h',model:'ridge',refresh:5,fee:10,balance:10000,theme:'midnight'};
type Envelope<T>={data:T|null;status:string;receivedAt:number|null;sourceTime:number|null};
type Quote={price:number;change:number;high:number;low:number;volume:number;sourceTime:number};
type Conditions={status:string;sourceTime?:number;momentum?:Record<string,number>;vol7?:number;vol30?:number;sigma?:number;volume?:number;taker?:number;regime?:string};
type Forecast={name:string;id:string;version:string;horizon:string;signal:string;reason?:string;value?:number;featureNames?:string[];features?:number[];terms?:number[];intercept?:number;signalTime?:number;predictedAt?:number;cutoff?:number;trainingRows?:number;validation?:string;clipped?:boolean;target?:string};
type Derivatives={funding:Envelope<Point[]>;interest:Envelope<Point[]>;current:Envelope<Point>};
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
function Empty({text,loading=false,retry}:{text:string;loading?:boolean;retry?:()=>void}){return <div className="empty" role="status">{loading?<RefreshCw size={20} className="spin"/>:<Radio size={20}/>}<span>{text}</span>{retry&&<button onClick={retry}>Retry</button>}</div>}
function Field({name,children}:{name:string;children:ReactNode}){return <label className="field"><span>{name}</span>{children}</label>}
function Numeric({label,value,set,min=0,max}:{label:string;value:number;set:(n:number)=>void;min?:number;max?:number}){return <Field name={label}><input type="number" step="any" min={min} max={max} value={Number.isNaN(value)?'':value} onChange={e=>set(e.target.valueAsNumber)}/></Field>}
function ModelSelect({model,set}:{model:string;set:(m:string)=>void}){return <select value={model} onChange={e=>set(e.target.value)}>{Object.entries(models).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select>}
function Signal({p,loading}:{p:Forecast|null;loading:boolean}){return <div className={'signal '+(p?.signal==='BUY'?'positive':'')}>{loading?'LOADING':p?.signal||'UNAVAILABLE'}</div>}
function Prediction({model,set,p,loading,reload}:{model:string;set:(m:string)=>void;p:Forecast|null;loading:boolean;reload:()=>void}){
 const job=useFeed<{status:string}>('/api/models/status',2200),[posting,post]=useState(false),[error,err]=useState('');
 useEffect(()=>{if(job.value?.status==='ready'||job.value?.status==='unavailable')reload();},[job.value?.status,reload]);
 const busy=posting||job.value?.status==='loading';
 async function refresh(){post(true);err('');try{const r=await fetch('/api/models/refresh',{method:'POST',headers:{'x-quantara-action':'refresh'}});if(!r.ok)throw Error();job.refresh();}catch{err('Could not start the refresh. Check the local API.');}finally{post(false);}}
 const unit=model==='logistic'?'Log-odds':model==='har'?'Daily variance':model==='ridge'?'Log return':'Momentum';
 return <><Panel title="Model workspace" aside={<span className="tag amber">Experimental</span>}><div className="pad controls"><Field name="Selected model"><ModelSelect model={model} set={set}/></Field>{!['trend','oi'].includes(model)&&<button className="primary" onClick={refresh} disabled={busy}><RefreshCw size={15} className={busy?'spin':''}/>{busy?'Preparing checkpoints…':'Refresh product models'}</button>}</div><div className="pad rule"><Signal p={p} loading={loading}/><p>{p?.reason||p?.target||'Waiting for the model service.'}</p>{p?.value!=null&&<strong className="large">{pct(p.value)}</strong>}<div className="stats"><Metric label="Reference horizon" value={p?.horizon||'—'}/><Metric label="Decision slot" value={date(p?.signalTime)}/><Metric label="Computed at" value={date(p?.predictedAt)}/><Metric label="Version" value={p?.version||'—'} detail={p?.validation}/></div>{p?.trainingRows!=null&&<p className="muted">Trained through cutoff {date(p.cutoff)} · {p.trainingRows} mature labels · Binance spot</p>}{p?.clipped&&<p className="amber">The daily variance floor was applied.</p>}{busy&&<p className="muted">Retrieving completed hourly candles and fitting the fixed configurations. You can use the rest of Quantara while this runs.</p>}{(error||job.value?.status==='unavailable')&&<p role="status" className="amber">{error||'Refresh could not produce a valid checkpoint. Check Binance connectivity and try again.'}</p>}</div></Panel>
 <Panel title="Feature contributions" aside={<span className="muted">{unit}</span>}>{p?.features?<><div className="scroll"><table><thead><tr><th>Input</th><th>Observed value</th><th>Contribution</th></tr></thead><tbody>{p.features.map((x,i)=><tr key={i}><td>{p.featureNames?.[i]}</td><td>{fmt(x,6)}</td><td>{fmt(p.terms?.[i],6)}</td></tr>)}{p.intercept!=null&&<tr><td>Intercept</td><td>—</td><td>{fmt(p.intercept,6)}</td></tr>}</tbody></table></div><p className="pad muted">{model==='logistic'?'Standardized feature contributions and the intercept add up to log-odds. A sigmoid converts the result to probability. Calibration remains experimental.':model==='har'?'The contributions sum with the intercept to daily variance. The display shows the square root of seven times the floored variance.':model==='trend'?'The benchmark issues BUY when 28-day log momentum is positive.':'Each standardized input is multiplied by its coefficient. The intercept represents the baseline return.'}</p></>:<Empty text="Feature contributions appear when a valid model output is available."/>}</Panel><div className="notice">Experimental signals do not constitute validated investment recommendations. <a href="#performance">View historical performance <ArrowUpRight size={13}/></a></div></>;
}
function RiskView({market,har}:{market:Conditions|null;har:Forecast|null}){
 const [capital,C]=useState(10000),[budget,B]=useState(1),[cap,S]=useState(25),[hours,H]=useState(168),[cost,F]=useState(70);
 const sizing=market?.sigma!=null&&market.status!=='stale'&&market.sourceTime!=null&&Date.now()-market.sourceTime<7200000&&capital>0&&Number.isFinite(capital)?stress(market.sigma,hours,cost,budget/100,cap/100):null;
 return <div className="split"><Panel title="Stress scenario"><div className="pad forms"><Numeric label="Virtual capital (USDT)" value={capital} set={C}/><Numeric label="Modeled risk budget (%)" value={budget} set={B} max={100}/><Numeric label="Exposure cap (%)" value={cap} set={S} max={100}/><Numeric label="Holding time (hours)" value={hours} set={H}/><Numeric label="Round-trip cost (bps)" value={cost} set={F} max={9999}/><p className="muted wide">Uses 30-day hourly sample volatility with a 0.25% hourly floor and a 3× stress multiplier. Actual losses may exceed the modeled budget.</p></div></Panel><div className="stack"><Panel title="Hypothetical allocation"><div className="pad"><strong className="large">{sizing?fmt(sizing.weight*capital)+' USDT':'—'}</strong><div className="stats"><Metric label="Allocation weight" value={pct(sizing?.weight)}/><Metric label="Stress loss on position" value={pct(sizing?.loss)}/><Metric label="Modeled portfolio loss" value={sizing?fmt(capital*sizing.weight*sizing.loss)+' USDT':'—'}/><Metric label="Observed hourly volatility" value={pct(market?.sigma,3)}/></div>{!sizing&&<p className="muted">A fresh completed history and valid scenario inputs are required.</p>}</div></Panel><Panel title="Experimental HAR forecast"><div className="pad"><strong className="large">{pct(har?.value)}</strong><p className="muted">{har?.reason||'Seven-day forecast volatility is separate from the historical volatility used in sizing.'}</p><a href="#prediction">Open model workspace <ArrowUpRight size={13}/></a></div></Panel></div></div>;
}
function Simulator({price,fresh,prefs}:{price?:number;fresh:boolean;prefs:typeof defaults}){
 const [book,setBook]=local<Book>('quantara-book-v1',portfolio(prefs.balance));
 const [qty,Q]=useState(.01),[fee,F]=useState(prefs.fee),[initial,I]=useState(prefs.balance),[confirm,C]=useState(false),[message,M]=useState('');
 function execute(side:Side){try{if(!price||!fresh)throw Error('A fresh public reference price is required.');setBook(fill(book,side,qty,price,fee));M('Simulated '+side.toLowerCase()+' recorded.');}catch(e){M((e as Error).message);}}
 const points=useMemo(()=>[{t:(book.trades[0]?.time||Date.now())-1000,value:book.initial},...book.trades.map(t=>({t:t.time,value:t.equity}))],[book]);
 return <><div className="split"><Panel title="Manual simulator" aside={<span className="tag amber">Virtual only</span>}><div className="pad forms"><Numeric label="Quantity (BTC)" value={qty} set={Q}/><Numeric label="Simulated fee per side (bps)" value={fee} set={F} max={500}/><div className="controls wide"><button className="primary" disabled={!fresh} onClick={()=>execute('BUY')}>Simulate buy</button><button disabled={!fresh||book.units===0} onClick={()=>execute('SELL')}>Simulate sell</button></div><p className="muted wide" role="status">{message||(fresh?'Public reference '+fmt(price)+' USDT per BTC.':'Waiting for a fresh reference price.')}</p><Numeric label="New starting balance (USDT)" value={initial} set={I} min={1}/><button className="align" onClick={()=>C(true)}>Reset portfolio</button>{confirm&&<div className="notice wide">Clear the virtual portfolio and its history?<button onClick={()=>C(false)}>Cancel</button><button onClick={()=>{try{setBook(portfolio(initial));C(false);M('Portfolio reset.');}catch(e){M((e as Error).message);}}}>Confirm reset</button></div>}</div></Panel><Panel title="Virtual portfolio" aside={<span className="tag">{fresh?'Market reference':'Stale or unavailable price'}</span>}><div className="stats pad"><Metric label="Equity · USDT" value={fmt(price?book.cash+price*book.units:book.units===0?book.cash:undefined)}/><Metric label="Cash · USDT" value={fmt(book.cash)}/><Metric label="Holdings · BTC" value={fmt(book.units,6)}/><Metric label="Realized PnL · USDT" value={fmt(book.realized)}/><Metric label="Unrealized PnL · USDT" value={fmt(price?price*book.units-book.basis:undefined)}/></div><Chart lines={[{data:points,color:'#4bdbb3'}]} height={235}/><p className="pad muted">Equity at simulated transaction times.</p></Panel></div><Panel title="Simulated transactions">{book.trades.length?<div className="scroll"><table><thead><tr><th>UTC time</th><th>Side</th><th>BTC</th><th>Reference USDT</th><th>Fee</th><th>Realized PnL</th></tr></thead><tbody>{[...book.trades].reverse().map((t,i)=><tr key={i}><td>{date(t.time)}</td><td>{t.side}</td><td>{fmt(t.qty,6)}</td><td>{fmt(t.price)}</td><td>{fmt(t.fee)}</td><td>{fmt(t.pnl)}</td></tr>)}</tbody></table></div>:<Empty text="Manually simulated transactions appear here."/>}</Panel></>;
}
function Performance(){return <><Panel title="Historical evaluation" aside={<span className="tag amber">Experimental</span>}><p className="pad muted">BTC/USDT · October 2024 through September 2026 · Historical results describe the evaluated models and benchmarks. Product checkpoints are trained separately.</p><div className="scroll"><table><thead><tr><th>Model</th><th>7-day target or rule</th><th>Historical result</th><th>Benchmark and interpretation</th></tr></thead><tbody><tr><td>Ridge Return</td><td>Gross log return</td><td>Pearson −0.072 · Direction 46.2%</td><td>Zero-return baseline had lower MSE. Simulated return −1.58%.</td></tr><tr><td>Logistic Probability</td><td>Trade exceeds 40 bps</td><td>AUC 0.546 · Brier 0.248</td><td>Training prevalence Brier 0.251. Improvement interval included zero. Simulated return −0.75%.</td></tr><tr><td>HAR Volatility</td><td>Realized variance</td><td>QLIKE −6.532</td><td>7-day persistence −6.455 · 30-day persistence −6.504. Adjusted intervals included zero.</td></tr><tr><td>Deterministic Trend</td><td>Positive 28-day momentum</td><td>Simulated return −0.45%</td><td>Rule-based comparator on the same calendar.</td></tr></tbody></table></div></Panel><Panel title="Reading the evidence"><div className="pad prose"><p><b>Pearson</b> measures linear return association. Directional accuracy counts predictions whose sign matched the outcome.</p><p><b>AUC</b> measures probability ranking. <b>Brier</b> measures mean squared probability error. <b>QLIKE</b> measures variance forecast loss.</p><p>Historical trading simulations apply a 40 bps round-trip assumption and a modeled 1% stress budget. HAR scores measure risk forecast quality. Robust profitable performance remains unestablished.</p></div></Panel></>}
function WorkspaceApp({prefs,set,page}:{prefs:typeof defaults;set:<K extends keyof typeof defaults>(k:K,v:typeof defaults[K])=>void;page:string}){
 const [collapse,C]=local('quantara-sidebar-v1',false),[drawer,D]=useState(false);
 const [ema,E]=useState(false),[volume,V]=useState(true),[tick,T]=useState(Date.now());
 useEffect(()=>{D(false);window.scrollTo(0,0);},[page]);
 useEffect(()=>{const timer=setInterval(()=>T(Date.now()),1000);return()=>clearInterval(timer);},[]);
 const quote=useFeed<Envelope<Quote>>('/api/quote',prefs.refresh*1000), candles=useFeed<Envelope<Bar[]>>('/api/candles?interval='+prefs.tf,30000);
 const conditions=useFeed<Conditions>('/api/conditions',60000),der=useFeed<Derivatives>('/api/derivatives',120000);
 const forecast=useFeed<Forecast>('/api/prediction?model='+prefs.model,30000),har=useFeed<Forecast>('/api/prediction?model=har',60000);
 const stream=useStream(prefs.tf,prefs.refresh<=5);
 const q=quote.value?.data,live=stream.time!=null&&tick-stream.time<15000;
 const rest=q!=null&&!quote.error&&quote.value?.status!=='stale'&&tick-q.sourceTime<60000;
 const price=live?stream.price:q?.price,fresh=Boolean(live||rest);
 const status=live?'Live stream':quote.loading?'Connecting':rest?quote.value?.status==='cached'?'Cached snapshot':'Market snapshot':q?'Stale snapshot':'Feed unavailable';
 const bars=useMemo(()=>{const b=candles.value?.data||[];const k=stream.bar;if(!k||stream.interval!==prefs.tf||!b.length||Date.now()-(stream.barTime||0)>30000)return b;const last=b.at(-1)!;return k.t===last.t?[...b.slice(0,-1),k]:k.t>last.t?[...b,k]:b;},[candles.value,stream.bar,stream.interval,stream.barTime,prefs.tf]);
 const market=conditions.value, d=der.value, funding=d?.funding.data?.at(-1)?.value, oi=d?.current.data?.value;
 const money=(v?:number)=>v==null?'—':prefs.currency==='BTC'&&price?fmt(v/price,6)+' BTC':fmt(v)+' USDT';
 const descriptions:Record<string,string>={overview:'Price action, market conditions and experimental signals.',prediction:'Inspect model outputs and the inputs behind them.',intelligence:'Momentum, volatility and activity across the Bitcoin market.',risk:'Estimate position exposure under a defined stress scenario.',simulator:'Manage a local virtual BTC/USDT portfolio.',performance:'Review the historical evidence behind each model.',settings:'Preferences for this device.'};
 const panelStatus=(e?:Envelope<unknown>)=>der.error||e?.status==='stale'?'Stale snapshot':e?.data?'Public snapshot':'Unavailable';
 return <div className={'shell '+(collapse?'collapsed ':'')+(drawer?'drawer ':'')+(prefs.theme==='slate'?'slate':'')}>
  <aside className="sidebar"><a href="#home" className="brand" title="Back to Quantara landing page"><Logo/><div><b>Quantara</b><small>Intelligence beyond price.</small></div></a>
   <nav aria-label="Workspace">{pages.map(([key,label,Icon])=><a key={key} href={'#'+key} aria-label={label} title={label} aria-current={page===key?'page':undefined}><Icon size={17}/><span>{label}</span></a>)}</nav>
   <div className="side-foot"><span><i/> Local workspace</span><button className="icon" aria-label={collapse?'Expand sidebar':'Collapse sidebar'} onClick={()=>C(!collapse)}><ChevronLeft size={17}/></button></div>
  </aside>{drawer&&<button className="scrim" onClick={()=>D(false)} aria-label="Close menu"/>}
  <div className="workspace"><header className="top"><button className="icon mobile" onClick={()=>D(!drawer)} aria-label="Open menu" aria-expanded={drawer}><Menu size={21}/></button><div className="pair"><b className="btc">₿</b><strong>BTC / USDT</strong><span className="tag">SPOT</span></div><strong className="mono top-price">{fmt(price)} USDT</strong><div className="top-end"><span className={'connection '+(fresh?'connected':'')}><i/>{status}</span><button className="icon" title="Refresh market data" aria-label="Refresh market data" onClick={()=>{quote.refresh();candles.refresh();conditions.refresh();der.refresh();}}><RefreshCw size={16}/></button></div></header>
  <main><div className="heading"><div><h1>{page==='overview'?'Market overview':pages.find(p=>p[0]===page)?.[1]||'Market overview'}</h1><p>{descriptions[page]||descriptions.overview}</p></div><div className="asof"><span>MARKET TIMESTAMP</span><b>{clock(live?stream.time:q?.sourceTime)}</b></div></div>
  {page==='prediction'?<Prediction model={prefs.model} set={m=>set('model',m)} p={forecast.error?null:forecast.value} loading={forecast.loading} reload={forecast.refresh}/>:page==='risk'?<RiskView market={conditions.error?null:market} har={har.error?null:har.value}/>:page==='simulator'?<Simulator price={price} fresh={fresh} prefs={prefs}/>:page==='performance'?<Performance/>:page==='settings'?<Panel title="Workspace preferences"><div className="pad forms"><Field name="Market value display"><select value={prefs.currency} onChange={e=>set('currency',e.target.value)}><option value="USDT">USDT</option><option value="BTC">BTC equivalent · market statistics</option></select></Field><Field name="Default chart timeframe"><select value={prefs.tf} onChange={e=>set('tf',e.target.value)}>{frames.map(f=><option key={f}>{f}</option>)}</select></Field><Field name="Default prediction model"><ModelSelect model={prefs.model} set={m=>set('model',m)}/></Field><Field name="Market refresh"><select value={prefs.refresh} onChange={e=>set('refresh',Number(e.target.value))}><option value="5">Stream + 5s REST</option><option value="15">15s snapshots</option><option value="60">60s snapshots</option></select></Field><Numeric label="Default simulation balance (USDT)" value={prefs.balance} set={v=>{if(v>=1&&v<=1e9)set('balance',v);}}/><Numeric label="Default simulation fee (bps per side)" value={prefs.fee} set={v=>{if(v>=0&&v<=500)set('fee',v);}}/><Field name="Theme"><select value={prefs.theme} onChange={e=>set('theme',e.target.value)}><option value="midnight">Midnight</option><option value="slate">Slate contrast</option></select></Field><p className="muted">Charts and simulator accounting use USDT. Simulation defaults apply to new sessions and portfolio resets.</p></div></Panel>:page==='intelligence'?<>
   <Panel title="Spot market conditions" aside={<span className="tag">{market?.status==='stale'||conditions.error?'Stale history':date(market?.sourceTime)}</span>}><div className="pad stats">{['4','24','168','672'].map((h,i)=><Metric key={h} label={['4h','24h','7d','28d'][i]+' momentum'} value={market?.momentum?signed(market.momentum[h]*100):'—'} tone={market?.momentum?.[h]!=null?(market.momentum[h]>=0?'positive':'negative'):''}/>)}<Metric label="Realized volatility · 7d" value={pct(market?.vol7)}/><Metric label="Realized volatility · 30d" value={pct(market?.vol30)}/><Metric label="Completed 24h volume" value={market?.volume!=null?fmt(market.volume,0)+' BTC':'—'}/><Metric label="24h taker-buy share" value={pct(market?.taker)}/></div><p className="pad muted rule">{market?.regime||'Waiting for contiguous hourly history.'} Taker-buy share uses aggregate base volume from Binance spot candles.</p></Panel>
   <div className="split"><Panel title="Perpetual funding" aside={<span className="tag">{panelStatus(d?.funding)}</span>}>{d?.funding.data?<Chart height={270} lines={[{data:d.funding.data.map(p=>({...p,value:p.value*100})),color:'#4bdbb3'}]}/>:<Empty text="Funding history is unavailable from the public derivatives feed." loading={der.loading} retry={der.loading?undefined:der.refresh}/>}<p className="pad muted">Percent per settlement. Latest source {date(d?.funding.sourceTime)}.</p></Panel><Panel title="Price and open interest" aside={<span className="tag">{panelStatus(d?.interest)}</span>}>{d?.interest.data?<Chart height={270} lines={[{data:bars.map(b=>({t:b.t,value:b.close})),color:'#4bdbb3'},{data:d.interest.data,color:'#e8bb7f',scale:'oi'}]}/>:<Empty text="Open interest history is unavailable from the public derivatives feed." loading={der.loading} retry={der.loading?undefined:der.refresh}/>}<p className="pad muted">Green shows spot price. Gold shows outstanding futures positions on a separate scale. Open interest alone cannot identify direction. This chart uses recent public observations.</p>{d?.interest.data&&d.interest.data.length>24&&<div className="pad">OI change since 24 observations ago · {signed(100*(d.interest.data.at(-1)!.value/d.interest.data.at(-25)!.value-1))}</div>}</Panel></div></>:<>
   <section className="panel market-strip" aria-label="Market statistics"><Metric label="Last price" value={fmt(price)+' USDT'} detail={status}/><Metric label="24h change" value={signed(q?.change)} tone={q?q.change>=0?'positive':'negative':''}/><Metric label="24h high" value={money(q?.high)}/><Metric label="24h low" value={money(q?.low)}/><Metric label="24h quote volume" value={q?prefs.currency==='BTC'?money(q.volume):fmt(q.volume/1e9,3)+'B USDT':'—'}/></section>
   <div className="market-grid"><Panel title="Bitcoin price" aside={<span className="tag">Binance spot</span>} extra="price-panel"><div className="toolbar"><div className="segments" aria-label="Candlestick timeframe">{frames.map(f=><button key={f} aria-pressed={prefs.tf===f} onClick={()=>set('tf',f)}>{f}</button>)}</div><div className="segments overlays"><button aria-pressed={ema} onClick={()=>E(!ema)}>EMA 20</button><button aria-pressed={volume} onClick={()=>V(!volume)}>Volume</button></div></div>{bars.length?<Chart key={prefs.tf} bars={bars} ema={ema} volume={volume} height={405}/>:<Empty loading={candles.loading} text={candles.loading?'Retrieving Bitcoin candles…':'The public candle feed is unavailable.'} retry={candles.loading?undefined:candles.refresh}/>}<div className="chart-note"><span>{candles.error||candles.value?.status==='stale'?'Stale candle snapshot':'Candles · UTC · USDT'}</span><span>REST retrieval {clock(candles.value?.receivedAt)}</span></div></Panel>
    <div className="stack"><Panel title="Market pulse" aside={<Activity size={17}/>}><div className="pad"><div className="regime">{market?.momentum?.['672']!=null?(market.momentum['672']>=0?<ArrowUpRight size={19}/>:<ArrowDownRight size={19}/>):<Activity size={17}/>} {market?.regime||'Conditions unavailable'}</div><p className="muted">{market?.momentum?'BTC is '+(market.momentum['672']>=0?'above':'below')+' its closing price 28 days ago.': 'A completed hourly history is required.'}{conditions.error||market?.status==='stale'?' Stale history.':''}</p><dl><div><dt>7d realized volatility</dt><dd>{pct(market?.vol7)}</dd></div><div><dt>Latest funding</dt><dd>{funding==null?'Unavailable':pct(funding,4)}</dd></div><div><dt>Open interest</dt><dd>{oi==null?'Unavailable':fmt(oi,0)}</dd></div></dl><a href="#intelligence">Market intelligence <ArrowUpRight size={13}/></a></div></Panel><Panel title="Model monitor" aside={<Cpu size={17}/>}><div className="pad"><span className="tag amber">Experimental</span><h3>{models[prefs.model as keyof typeof models]}</h3><Signal p={forecast.error?null:forecast.value} loading={forecast.loading}/><p className="muted">{forecast.value?.reason||'Seven-day reference horizon.'}</p><small>{date(forecast.value?.predictedAt)}</small><p><a href="#prediction">Open model workspace <ArrowUpRight size={13}/></a></p></div></Panel></div></div></>}
   <footer><span>Quantara · Local BTC/USDT Market Workspace</span><span>BTC/USDT · Public data workspace</span></footer>
  </main></div></div>;
}
function Root(){
 const [prefs,setPrefs]=local('quantara-settings-v1',defaults);
 const [hash,setHash]=useState(()=>location.hash.slice(1));
 useEffect(()=>{
  const onHash=()=>{
   const next=location.hash.slice(1);
   setHash(next);
   if(!next||next==='home')window.scrollTo(0,0);
  };
  window.addEventListener('hashchange',onHash);
  return()=>window.removeEventListener('hashchange',onHash);
 },[]);
 const set=<K extends keyof typeof defaults>(k:K,v:typeof defaults[K])=>setPrefs(s=>({...s,[k]:v}));
 if(workspaceRoutes.has(hash)){
  return <WorkspaceApp prefs={prefs} set={set} page={hash}/>;
 }
 return <LandingPage/>;
}
createRoot(document.getElementById('root')!).render(<AppErrorBoundary><Root/></AppErrorBoundary>);

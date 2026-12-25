import {useEffect,useId,useMemo,useRef,useState,type RefObject} from 'react';
import {ChartLine,CircleCheck,Wallet} from 'lucide-react';
import {Chart,type Bar,type Line} from './chart';
import {useFeed} from './feeds';
import {MOVED_MORE,affordable,cents,costBasis,equityPath,fill,inBtc,portfolio,restorable,undo,type Book,type Side,type Unit} from './finance';
import {number,rough,useT} from './i18n';
import {decimal,downloadCsv,when} from './format';
import {Confirm,DecimalInput,Empty,Table} from './ui';

export type Risk={value:number;source:'forecast'|'recent'};
/* The unfinished order and the undone trades, kept while another page is open. The fee is kept only when it differs from the default, so a new default still applies. */
export type Draft={amount?:number;unit?:Unit;fee?:number;intent?:Side;undone?:Book[]};
const HOUR=3_600_000,DAY=24*HOUR;
type Note={key:'sim.bought'|'sim.sold';qty:number;price:number;fee:number;pnl?:number}|{key:'sim.paused'|'sim.undone'|'sim.restored'}|{server:string};

export function Simulator({price,fresh,defaultFee,defaultBalance,theme,risk,book,setBook,draft,hourly}:{
  price?:number;fresh:boolean;defaultFee:number;defaultBalance:number;theme:string;risk?:Risk;book:Book;setBook:(next:Book)=>void;
  draft:RefObject<Draft>;hourly?:Bar[];
}){
 const t=useT();
 const fmt=(v?:number|null,d=2)=>number(t.locale,v,d);
 const signed=(v?:number|null)=>v==null?'—':(v>0.005?'+':'')+fmt(Math.abs(v)<0.005?0:v);
 const tone=(v?:number|null)=>v==null||Math.abs(v)<0.005?'':v>0?'positive':'negative';
 const [unit,U]=useState<Unit>(draft.current.unit??'BTC'),[amount,A]=useState(draft.current.amount??(unit==='BTC'?.01:NaN)),[fee,F]=useState(draft.current.fee??defaultFee),[initial,I]=useState(defaultBalance),[confirm,C]=useState(false),[note,N]=useState<Note|null>(null),[wasReset,R]=useState(false);
 const status=useRef<HTMLDivElement>(null),buy=useRef<HTMLButtonElement>(null),sell=useRef<HTMLButtonElement>(null);
 // A share of held BTC prepares a sale and a share of cash prepares a purchase; the form then leads with that side.
 const [intent,setIntent]=useState<Side>(draft.current.intent??'BUY');
 const selling=intent==='SELL'&&book.units>0;
 // Any edit to the order retires the last result, so a result and a warning never compete.
 const edit=(apply:()=>void)=>{apply();N(null);};
 // The button just used may become disabled or disappear; the result takes focus instead of losing it.
 const report=(next:Note)=>{N(next);R(false);requestAnimationFrame(()=>{
  status.current?.focus({preventScroll:true});
  status.current?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
 });};
 const amountId=useId();
 const qty=inBtc(amount,unit,price);
 // Without a price, an amount in USDT has no quantity yet; the pause explains that, not the field.
 const validQty=Number.isFinite(amount)&&amount>0&&(Number.isNaN(qty)||qty>0);
 const inUnit=(btc:number)=>unit==='BTC'||!price?btc:cents(btc*price);
 const change=(next:Unit)=>{if(next===unit||!price)return;A(next==='BTC'?qty:cents(amount*price));U(next);};
 const validFee=Number.isFinite(fee)&&fee>=0&&fee<=500;
 useEffect(()=>{draft.current={...draft.current,amount:validQty?amount:undefined,unit,fee:validFee&&fee!==defaultFee?fee:undefined,intent};},[draft,amount,unit,validQty,fee,validFee,defaultFee,intent]);
 const validBalance=Number.isFinite(initial)&&initial>=1&&initial<=1e9;
 const notional=price&&validQty&&qty>0?qty*price:undefined;
 const cost=notional!=null&&validFee?notional*(1+fee/10000):undefined;
 const proceeds=notional!=null&&validFee&&qty<=book.units?notional*(1-fee/10000):undefined;
 /* A sale's result against what that BTC cost, both fees included. */
 const result=(pnl:number)=>Math.abs(pnl)<0.005?'Even':pnl>0?'Gain':'Loss';
 const pnl=proceeds!=null?proceeds-costBasis(book,qty):0;
 const sale=proceeds!=null&&<p>{t('sim.previewSell',{proceeds:fmt(proceeds)})} · <b className={tone(pnl)}>{t(`sim.preview${result(pnl)}`,{v:fmt(Math.abs(pnl))})}</b></p>;
 const outcome=(done:number)=><b className={tone(done)}>{t(({Even:'sim.even',Gain:'sim.gain',Loss:'sim.loss'} as const)[result(done)],{v:fmt(Math.abs(done))})}</b>;
 // Field errors sit under their field; the area below the buttons explains what blocks the trade itself.
 const badField=!validQty||!validFee;
 // After a buy the form is empty again, so say where a sale starts, next to the buttons that start it.
 const sellFrom=book.units>0&&!validQty;
 const short=fresh&&cost!=null&&cost>book.cash;
 // More than the cash can buy and more than is held: no button accepts this quantity, so the field itself is wrong.
 const unusable=short&&qty>book.units;
 // Leftover cents are not worth offering.
 const most=!short||selling||!price||book.cash<1?0:unit==='BTC'?affordable(book.cash,price,fee):cents(book.cash/(1+fee/10000));
 const buyBlock=!fresh?t('sim.paused'):short?t('sim.short'):'';
 const sellBlock=!fresh?t('sim.paused'):book.units===0?t('sim.noHoldings'):qty>book.units?t('sim.tooMany'):'';
 const balanceError=validBalance?'':t.server('Starting balance must be 1–1,000,000,000 USDT.');
 function reset(){draft.current.undone=[];setBook(portfolio(initial));C(false);U('BTC');A(.01);setIntent('BUY');N(null);R(true);}
 function execute(side:Side){
  try{
   if(!price||!fresh){report({key:'sim.paused'});return;}
   const next=fill(book,side,qty,price,fee);
   const done=next.trades.at(-1)!;
   setBook(next);A(NaN);setIntent('BUY');report({key:side==='BUY'?'sim.bought':'sim.sold',qty,price,fee:done.fee,pnl:side==='SELL'?done.pnl:undefined});
  }catch(e){report({server:(e as Error).message});}
 }
 function undoLast(){
  const last=book.trades.at(-1);
  if(!last)return;
  draft.current.undone=[...draft.current.undone??[],book];
  setBook(undo(book));A(inUnit(last.qty));setIntent(last.side);report({key:'sim.undone'});
 }
 const back=restorable(draft.current.undone??[],book);
 function restore(){
  if(!back)return;
  draft.current.undone=draft.current.undone?.slice(0,-1);
  setBook(back);A(NaN);setIntent('BUY');report({key:'sim.restored'});
 }
 const restoreButton=back&&<button onClick={restore}>{t('sim.restore')}</button>;
 // Six decimals or whole cents, rounded down so the order never exceeds the chosen share of cash.
 const share=(part:number)=>{if(price&&validFee)edit(()=>{const value=book.cash*part/(1+fee/10000);setIntent('BUY');A(unit==='BTC'?Math.floor(value/price*1e6)/1e6:cents(value));});};
 // Held BTC is sold by quantity: an amount in USDT would drift past or short of it with the price.
 const shareHeld=(btc:number)=>edit(()=>{setIntent('SELL');U('BTC');A(btc);});
 const equity=price?book.cash+price*book.units:book.units===0?book.cash:undefined;
 const total=equity!=null?equity-book.initial:undefined;
 const held=price&&book.units>0?price*book.units:undefined;
 const fees=book.trades.reduce((sum,tr)=>sum+tr.fee,0);
 // Hourly closes reach back 10 days. An older book uses daily closes throughout, so equal distances stay equal times.
 const since=book.trades[0]?.time,older=since!=null&&hourly?.[0]!=null&&since<hourly[0].t;
 const daily=useFeed<{data:Bar[]|null}>(older?'/api/candles?interval=1d':null,300_000);
 const closes=older?daily.value?.data??undefined:hourly;
 const history=useMemo(()=>equityPath(book,closes,older?DAY:HOUR),[book,closes,older]);
 const lastTrade=book.trades.at(-1)?.time??0;
 const liveAt=Math.max(Math.floor(Date.now()/60_000)*60_000,lastTrade+1000);
 const equityLines=useMemo<Line[]>(()=>[{name:t('pf.equity'),data:history,live:equity!=null?{t:liveAt,value:equity}:undefined,
   color:(equity??book.initial)>=book.initial?'#4bdbb3':'#f28d9d',baseline:book.initial}],[history,equity,liveAt,book.initial,t]);
 const traded=note!=null&&'qty' in note,undone=note!=null&&'key' in note&&note.key==='sim.undone';
 const message=note&&('server' in note?t.server(note.server):'qty' in note?t(note.key,{qty:fmt(note.qty,6),price:fmt(note.price),fee:fmt(note.fee)}):t(note.key));
 const side=(s:Side)=>t(s==='BUY'?'side.BUY':'side.SELL');
 function exportCsv(){
  downloadCsv('quantara-trades.csv',[['time','side','btc','price_usdt','fee_usdt','realized_pnl_usdt'],
   ...book.trades.map(tr=>[new Date(tr.time).toISOString(),tr.side,tr.qty,tr.price,tr.fee,tr.pnl])]);
 }
 return <><div className="split">
  <section className="panel sim-order"><div className="panel-title"><h2>{t('sim.title')}</h2><span className="tag amber">{t('sim.virtual')}</span></div>
   <div className="pad forms" onKeyDown={e=>{
     // Enter in a field moves to the button for the prepared side instead of trading at once.
     if(e.key!=='Enter'||e.nativeEvent.isComposing||!(e.target instanceof HTMLInputElement))return;
     e.preventDefault();const next=selling?sell:buy;(next.current?.disabled?status:next).current?.focus();
    }}>
    <div className="amount-field"><div className="field"><label htmlFor={amountId}><span>{t('sim.qty',{unit})}</span></label>
      <div className="amount"><DecimalInput id={amountId} value={amount} invalid={!validQty&&!note||unusable} describedBy={unusable?'order-status':'qty-error'} onChange={v=>edit(()=>A(v))}/>
       <div className="segments" role="group" aria-label={t('sim.unit')}>{(['BTC','USDT'] as const).map(u=><button key={u} aria-pressed={unit===u} disabled={!price} onClick={()=>change(u)}>{u}</button>)}</div></div></div>
     {/* The other unit follows the price, so it stays outside the live region. Error and equivalent share one line. */}
     {validQty&&<p className="equals muted">{notional!=null?'≈ '+(unit==='BTC'?fmt(notional)+' USDT':fmt(qty,8)+' BTC'):'\u00a0'}</p>}
     <div id="qty-error" role="status" className="field-error">{!validQty&&!note&&t('sim.badQty')}</div></div>
    <div><label className="field"><span>{t('sim.fee')}</span><DecimalInput value={+(fee/100).toFixed(6)} invalid={!validFee} describedBy="fee-error" onChange={v=>edit(()=>F(+(v*100).toFixed(4)))}/></label><div id="fee-error" role="status" className="field-error">{!validFee&&t('sim.badFee')}</div></div>
    <div className="chips wide" role="group" aria-label={t('sim.share')}><span className="muted">{t('sim.share')}</span>{[.1,.25,.5].map(p=><button key={p} disabled={!price||!validFee} onClick={()=>share(p)}>{p*100}%</button>)}</div>
    <div className="chips wide" role="group" aria-label={t('sim.shareHeld')}><span className="muted">{t('sim.shareHeld')}</span>{[.25,.5].map(p=><button key={p} disabled={book.units===0} onClick={()=>shareHeld(Math.floor(book.units*p*1e6)/1e6)}>{p*100}%</button>)}<button disabled={book.units===0} onClick={()=>shareHeld(book.units)}>{t('sim.all')}</button></div>
    {/* Height is reserved here and below the buttons, so neither a live price nor a new quantity can move them mid-click. */}
    <div className={'order wide'+(book.units>0?' sellable':'')+(sellFrom?' waiting':'')}>
     {sellFrom&&<p>{t('sim.sellHint')}</p>}
     {selling&&sale}
     {cost!=null?<p>{t('sim.preview',{cost:fmt(cost),cash:fmt(book.cash)})}</p>:<p className="muted">{t(validQty&&!validFee?'sim.previewFee':'sim.previewEmpty',{cash:fmt(book.cash)})}</p>}
     {!selling&&sale}
     {/* Takes the place of the risk sentence, so it fits the reserved height. The status below announces the shortage; the amount follows the price and stays out of it. */}
     {most>0&&<div className="offer"><span className="amber" aria-hidden="true">{t('sim.short')}</span><button onClick={()=>{edit(()=>{setIntent('BUY');A(most);});requestAnimationFrame(()=>buy.current?.focus());}}>{t('sim.useMost',{most:unit==='BTC'?decimal(t.locale,most)+' BTC':fmt(most)+' USDT'})}</button></div>}
     {!selling&&!short&&notional!=null&&risk&&<p>{t(risk.source==='forecast'?'sim.riskForecast':'sim.riskRecent',{v:fmt(risk.value*100)+'%',daily:rough(t.locale,notional*risk.value),n:MOVED_MORE[risk.source]})}</p>}
    </div>
    <div className="controls wide"><button ref={buy} className={selling?undefined:'primary'} disabled={badField||Boolean(buyBlock)} aria-describedby="order-status" onClick={()=>execute('BUY')}>{t('sim.buy')}</button><button ref={sell} className={selling?'primary':undefined} disabled={badField||Boolean(sellBlock)} aria-describedby="order-status" onClick={()=>execute('SELL')}>{t('sim.sell')}</button></div>
    {/* The ticking price stays outside the live region, which announces only results and blockers. */}
    {fresh&&<p className="muted wide">{t('sim.ready',{price:fmt(price)})}</p>}
    <div className="order-status wide" id="order-status" role="status" ref={status} tabIndex={-1}>
     {message?<div className={'result'+(traded?' done':'')}>{traded&&<CircleCheck size={18} aria-hidden="true"/>}<span>{message}{traded&&note.pnl!=null&&<> {outcome(note.pnl)}</>}</span>{traded&&<button onClick={undoLast}>{t('tx.undo')}</button>}{undone&&restoreButton}</div>
     :<>{buyBlock&&<p className={most>0?'sr-only':'amber'}>{buyBlock}</p>}{sellBlock&&sellBlock!==buyBlock&&<p className="muted">{sellBlock}</p>}</>}
    </div>
   </div>
  </section>
  <section className="panel"><div className="panel-title"><h2>{t('pf.title')}</h2><span className="tag">{fresh?t('pf.market'):t('pf.stale')}</span></div>
   <div className="pad">
    <div className="total"><span>{t('pf.total')}</span><strong className={tone(total)}>{signed(total)} USDT{total!=null&&<small> ({signed(100*total/book.initial)}%)</small>}</strong><small>{t('pf.from',{balance:fmt(book.initial)})}</small>{fees>0&&<small>{t('pf.fees',{fee:fmt(fees)})}</small>}</div>
    {held!=null&&risk&&<div className="held"><h3>{t('pf.risk')}</h3><p>{t(risk.source==='forecast'?'pf.riskForecast':'pf.riskRecent',{value:fmt(held),v:fmt(risk.value*100)+'%',daily:rough(t.locale,held*risk.value),n:MOVED_MORE[risk.source]})}</p></div>}
    <dl className="holdings">
     <div><dt>{t('pf.equity')}</dt><dd>{fmt(equity)}</dd></div><div><dt>{t('pf.cash')}</dt><dd>{fmt(book.cash)}</dd></div>
     <div><dt>{t('pf.holdings')}</dt><dd>{fmt(book.units,6)}</dd></div><div><dt>{t('pf.realized')}</dt><dd className={tone(book.realized)}>{signed(book.realized)}</dd></div>
     <div><dt>{t('pf.unrealized')}</dt><dd className={tone(price?price*book.units-book.basis:0)}>{signed(price?price*book.units-book.basis:book.units===0?0:undefined)}</dd></div>
    </dl>
   </div>
   {book.trades.length?<Chart theme={theme} label={t('pf.chart')} lines={equityLines} height={235}/>:<Empty icon={ChartLine} text={t('pf.emptyChart')}/>}
   <p className="pad muted">{t(since!=null&&!closes?.length&&!daily.loading?'pf.noteTrades':older?'pf.noteDaily':'pf.note')}</p>
   <details className="more start-over"><summary>{t('sim.startOver')}</summary>
    <div className="reset">
     <label className="field"><span>{t('sim.newBalance')}</span><DecimalInput value={initial} invalid={!validBalance} describedBy="balance-status" onChange={v=>{I(v);C(false);R(false);}}/></label>
     {/* With no trades there is nothing to lose, so nothing to confirm. */}
     <button disabled={!validBalance} onClick={()=>book.trades.length?C(true):reset()}>{t('sim.reset')}</button>
     <div id="balance-status" role="status" className={'wide '+(balanceError?'field-error':'accent')}>{balanceError||(wasReset&&t('sim.resetDone'))}</div>
     {confirm&&validBalance&&<Confirm danger text={t('sim.confirm',{balance:fmt(initial)})} action={t('sim.confirmReset')} onCancel={()=>C(false)} onConfirm={reset}/>}
    </div>
   </details>
  </section></div>
  <section className="panel"><div className="panel-title"><h2>{t('tx.title')}</h2>{(book.trades.length>0||back)&&<div className="controls">{!undone&&restoreButton}{book.trades.length>0&&<>{!traded&&<button onClick={undoLast}>{t('tx.undo')}</button>}<button onClick={exportCsv}>{t('csv')}</button></>}</div>}</div>
   {book.trades.length?<Table label={t('tx.title')}><thead><tr><th>{t('tx.time')}</th><th>{t('tx.side')}</th><th>BTC</th><th>{t('tx.price')}</th><th>{t('tx.fee')}</th><th>{t('tx.pnl')}</th></tr></thead>
    <tbody>{[...book.trades].reverse().map((tr,i)=><tr key={book.trades.length-i}><td data-label={t('tx.time')}>{when(t,tr.time)}</td><td data-label={t('tx.side')}>{side(tr.side)}</td><td className="num" data-label="BTC">{fmt(tr.qty,6)}</td><td className="num" data-label={t('tx.price')}>{fmt(tr.price)}</td><td className="num" data-label={t('tx.fee')}>{fmt(tr.fee)}</td><td className={'num '+(tr.side==='SELL'?tone(tr.pnl):'')} data-label={t('tx.pnl')}>{tr.side==='SELL'?signed(tr.pnl):'—'}</td></tr>)}</tbody></Table>
   :<Empty icon={Wallet} text={t('tx.empty')}/>}
  </section></>;
}

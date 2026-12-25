export type Side = 'BUY'|'SELL';
export type Trade = {time:number; side:Side; qty:number; price:number; fee:number; pnl:number; equity:number};
export type Book = {initial:number; cash:number; units:number; basis:number; realized:number; trades:Trade[]};
/** Create a new virtual portfolio with a validated starting USDT balance. */
export function portfolio(initial:number):Book {
  if(!Number.isFinite(initial)||initial<1||initial>1e9) throw Error('Starting balance must be 1–1,000,000,000 USDT.');
  return {initial,cash:initial,units:0,basis:0,realized:0,trades:[]};
}
/* One day in this many moved more, from open to close, than the volatility shown before it. Measured on the 364 Binance backtest days
   (H08 forecasts joined to the canonical hourly opens): 78 days beyond the forecast (21%), 93 beyond the 7-day average (26%). */
export const MOVED_MORE={forecast:5,recent:4} as const;
/* One day in this many ended further from its start than the upper bound: 48 of the same 364 days (13%), 24 in each half. */
export const BEYOND_UPPER=8;
/* What the BTC in a sale cost to buy, fees included. */
export const costBasis=(book:Book,qty:number)=>book.units>0?book.basis*qty/book.units:0;
function apply(book:Book,side:Side,qty:number,price:number,fee:number,time:number):Book {
  const notional=qty*price;
  const cost=side==='SELL'?costBasis(book,qty):0;
  const pnl=side==='SELL'?notional-fee-cost:0;
  const cash=book.cash+(side==='BUY'?-notional-fee:notional-fee);
  const units=book.units+(side==='BUY'?qty:-qty);
  return {initial:book.initial,cash,units,basis:units===0?0:book.basis+(side==='BUY'?notional+fee:-cost),realized:book.realized+pnl,
    trades:[...book.trades,{time,side,qty,price,fee,pnl,equity:cash+units*price}]};
}
/* The most BTC the cash can buy, to three significant digits. It keeps 0.2% back, so the next small price move does not make the amount unaffordable again. */
export function affordable(cash:number,price:number,bps:number){
  const most=cash*.998/(price*(1+bps/10000));
  if(!(most>=1e-6))return 0;
  const unit=10**(Math.floor(Math.log10(most))-2);
  return Number((Math.floor(most/unit)*unit).toPrecision(3));
}
export type Unit='BTC'|'USDT';
/* The BTC in a typed amount. An amount in USDT is the value before the fee; rounding down keeps it from costing more than typed. */
export const inBtc=(amount:number,unit:Unit,price?:number)=>unit==='BTC'?amount:price?Math.floor(amount/price*1e8)/1e8:NaN;
export const cents=(usdt:number)=>Math.floor(usdt*100+1e-6)/100;
/** Apply a simulated BUY or SELL order and update cash, holdings, cost basis, and realized PnL. */
export function fill(book:Book,side:Side,qty:number,price:number,bps:number,time=Date.now()):Book {
  const notional=qty*price,fee=notional*bps/10000;
  if(![qty,price,bps,notional].every(Number.isFinite)||qty<=0||price<=0||bps<0||bps>500) throw Error('Enter a positive amount and a cost from 0 to 500 bps.');
  if(side==='BUY'&&notional+fee>book.cash) throw Error('Insufficient virtual cash.');
  if(side==='SELL'&&qty>book.units) throw Error('Quantity exceeds virtual holdings.');
  return apply(book,side,qty,price,fee,time);
}
/* Drops the last trade by replaying the earlier ones with the fees they actually paid. */
export function undo(book:Book):Book {
  return book.trades.slice(0,-1).reduce((next,t)=>apply(next,t.side,t.qty,t.price,t.fee,t.time),
    {...book,cash:book.initial,units:0,basis:0,realized:0,trades:[] as Trade[]});
}
/* The book to go back to after an undo, as long as nothing else has changed the current one since. */
export function restorable(undone:Book[],book:Book){
  const last=undone.at(-1);
  return last&&JSON.stringify(undo(last))===JSON.stringify(book)?last:undefined;
}
/* The book's value over time: at every trade, and at each completed candle's close in between, so a fall while holding shows. Without candles only the trades remain. */
export function equityPath(book:Book,bars:{t:number;close:number}[]|undefined,step:number,now=Date.now()){
  const first=book.trades[0];
  if(!first)return [];
  const closes=(bars??[]).map(b=>({t:b.t+step,close:b.close})).filter(c=>c.t>first.time&&c.t<=now);
  const path=[{t:first.time-60_000,value:book.initial}];
  let cash=book.initial,units=0;
  book.trades.forEach((trade,i)=>{
    const sign=trade.side==='BUY'?1:-1,next=book.trades[i+1]?.time??Infinity;
    cash-=sign*trade.qty*trade.price+trade.fee;units+=sign*trade.qty;
    path.push({t:trade.time,value:trade.equity});
    for(const c of closes)if(c.t>trade.time&&c.t<next)path.push({t:c.t,value:cash+units*c.close});
  });
  return path;
}
export type Day={t:number;value:number;moves:{t:number;change:number}[]};
/* Each complete 08:00-to-08:00 WIB day, the forecast's own window: its hourly price changes and the volatility they combine into, the measure the forecast targets. */
export function hourlyDays(bars:{t:number;close:number}[]|undefined):Day[]{
  const HOUR=3_600_000,DAY=24*HOUR,days=new Map<number,Day['moves']>();
  for(let i=1;i<(bars?.length??0);i++){
    const bar=bars![i],before=bars![i-1];
    if(bar.t-before.t!==HOUR)continue;
    const key=Math.floor((bar.t-HOUR)/DAY)*DAY+HOUR;
    days.set(key,[...days.get(key)??[],{t:bar.t,change:bar.close/before.close-1}]);
  }
  return [...days].filter(([,moves])=>moves.length===24)
    .map(([t,moves])=>({t,moves,value:Math.sqrt(moves.reduce((sum,m)=>sum+Math.log1p(m.change)**2,0))}));
}
/* The last complete day, or none when prices are missing and the newest complete day is already an old one. */
export function lastFullDay(days:Day[],now=Date.now()){
  const HOUR=3_600_000,last=days.at(-1);
  return last&&now-(last.t+24*HOUR)<26*HOUR?last:undefined;
}
/* The change over the whole day, from its hourly changes. */
export const dayChange=(d:Day)=>d.moves.reduce((total,m)=>total*(1+m.change),1)-1;
/* The day whose volatility is nearest to the target, or none when even the nearest is more than a quarter off. */
export function closestDay(days:Day[],target:number){
  const gap=(d:Day)=>Math.abs(Math.log(d.value/target));
  const best=days.filter(d=>d.value>0).reduce<Day|undefined>((a,b)=>!a||gap(b)<=gap(a)?b:a,undefined);
  return best&&gap(best)<=Math.log(1.25)?best:undefined;
}
export const quantile=(sorted:number[],p:number)=>sorted[Math.round(p*(sorted.length-1))];
/* Where a volatility falls among the past year's, in tenths. Compare like with like: a day with days, a 7-day average with 7-day averages. */
export function standing(year:number[],value:number){
  const below=Math.round(10*year.filter(v=>v<value).length/year.length);
  return below===10?{key:'highest',n:10}as const:below===0?{key:'lowest',n:10}as const:below===5?{key:'middle',n:5}as const
    :below>5?{key:'higher',n:below}as const:{key:'lower',n:10-below}as const;
}
/* Volatility combines 24 hourly moves; this is the equal move per hour that adds up to it. */
export const hourly=(daily:number)=>daily/Math.sqrt(24);
const SLOT=48*3_600_000,ISSUE=3_600_000;
/* Forecast days fall every second day from 1 January 2020 UTC, which these whole slots match. A forecast counts only if issued in the slot's first hour, 07:00–08:00 WIB.
   Returns the first slot that can still give a scored forecast; it has already started when the window is open now. */
export function nextScoringSlot(now:number,issued=false){
  const slot=Math.floor(now/SLOT)*SLOT;
  return now<slot+ISSUE&&!issued?slot:slot+SLOT;
}
/** Estimate stressed scenario loss and capped position weight from volatility, horizon, and risk budget. */
export function stress(sigma:number,hours:number,bps:number,budget:number,cap:number) {
  if(![sigma,hours,bps,budget,cap].every(Number.isFinite)||sigma<0||hours<=0||bps<0||bps>=10000||budget<=0||budget>1||cap<=0||cap>1) return null;
  const loss=-Math.expm1(-3*Math.max(sigma,.0025)*Math.sqrt(hours)+Math.log1p(-bps/10000));
  return {loss,weight:Math.min(cap,budget/loss)};
}

export type Side = 'BUY'|'SELL';
export type Trade = {time:number; side:Side; qty:number; price:number; fee:number; pnl:number; equity:number};
export type Book = {initial:number; cash:number; units:number; basis:number; realized:number; trades:Trade[]};
/** Create a new virtual portfolio with a validated starting USDT balance. */
export function portfolio(initial:number):Book {
  if(!Number.isFinite(initial)||initial<1||initial>1e9) throw Error('Starting balance must be 1–1,000,000,000 USDT.');
  return {initial,cash:initial,units:0,basis:0,realized:0,trades:[]};
}
/** Apply a simulated BUY or SELL order and update cash, holdings, cost basis, and realized PnL. */
export function fill(book:Book,side:Side,qty:number,price:number,bps:number,time=Date.now()):Book {
  const notional=qty*price,fee=notional*bps/10000;
  if(![qty,price,bps,notional].every(Number.isFinite)||qty<=0||price<=0||bps<0||bps>500) throw Error('Enter a positive amount and a cost from 0 to 500 bps.');
  if(side==='BUY'&&notional+fee>book.cash) throw Error('Insufficient virtual cash.');
  if(side==='SELL'&&qty>book.units) throw Error('Quantity exceeds virtual holdings.');
  const cost=side==='SELL'?book.basis*qty/book.units:0;
  const pnl=side==='SELL'?notional-fee-cost:0;
  const cash=book.cash+(side==='BUY'?-notional-fee:notional-fee);
  const units=book.units+(side==='BUY'?qty:-qty);
  return {initial:book.initial,cash,units,basis:units===0?0:book.basis+(side==='BUY'?notional+fee:-cost),realized:book.realized+pnl,
    trades:[...book.trades,{time,side,qty,price,fee,pnl,equity:cash+units*price}]};
}
/** Estimate stressed scenario loss and capped position weight from volatility, horizon, and risk budget. */
export function stress(sigma:number,hours:number,bps:number,budget:number,cap:number) {
  if(![sigma,hours,bps,budget,cap].every(Number.isFinite)||sigma<0||hours<=0||bps<0||bps>=10000||budget<=0||budget>1||cap<=0||cap>1) return null;
  const loss=-Math.expm1(-3*Math.max(sigma,.0025)*Math.sqrt(hours)+Math.log1p(-bps/10000));
  return {loss,weight:Math.min(cap,budget/loss)};
}

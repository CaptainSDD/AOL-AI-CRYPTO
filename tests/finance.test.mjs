import assert from 'node:assert/strict';
import test from 'node:test';
import {affordable,cents,closestDay,costBasis,dayChange,equityPath,fill,hourly,hourlyDays,inBtc,lastFullDay,nextScoringSlot,portfolio,quantile,restorable,standing,stress,undo} from '../frontend/finance.ts';
import {decimal,parseDecimal,span} from '../frontend/format.ts';
import {rough,translator} from '../frontend/i18n.ts';

test('cash, basis, fees and realized PnL reconcile',()=>{
  let p=fill(portfolio(1000),'BUY',2,100,50);
  assert.equal(p.cash,799);assert.equal(p.basis,201);
  p=fill(p,'SELL',1,110,50);
  assert.ok(Math.abs(p.realized-8.95)<1e-10);assert.equal(p.units,1);
  p=fill(p,'SELL',1,100,50);assert.equal(p.units,0);assert.equal(p.basis,0);
  assert.ok(Math.abs(p.cash-1000-p.realized)<1e-10);
});
test('no leverage, shorting or nonfinite inputs',()=>{
  assert.throws(()=>fill(portfolio(100),'BUY',1,100,10));
  assert.throws(()=>fill(portfolio(100),'SELL',1,100,0));
  assert.throws(()=>fill(portfolio(100),'BUY',Infinity,100,0));
});
test('stress allocation respects cap and budget',()=>{
  const r=stress(.003,168,70,.01,.25);
  assert.ok(r.weight<=.25 && r.weight*r.loss<=.01+1e-14);
  assert.equal(stress(NaN,168,70,.01,.25),null);
});
test('undo restores the book before the last trade',()=>{
  const bought=fill(portfolio(1000),'BUY',2,100,50,1);
  const sold=fill(bought,'SELL',2,110,50,2);
  assert.deepEqual(undo(sold),bought);
  assert.deepEqual(undo(bought),portfolio(1000));
});
test('undone trades can be restored one by one until something else changes the book',()=>{
  const first=fill(portfolio(1000),'BUY',2,100,50,1),second=fill(first,'SELL',.7,110,50,2);
  const undone=[second,undo(second)],empty=undo(undo(second));
  assert.deepEqual(restorable(undone,empty),first);
  assert.deepEqual(restorable(undone.slice(0,-1),first),second);
  assert.equal(restorable([],first),undefined);
  assert.equal(restorable(undone,fill(empty,'BUY',1,90,50,3)),undefined);
  assert.equal(restorable(undone,portfolio(500)),undefined);
  assert.deepEqual(restorable(JSON.parse(JSON.stringify(undone)),JSON.parse(JSON.stringify(empty))),first);
});
test('an amount in USDT never costs more than typed',()=>{
  assert.equal(inBtc(.25,'BTC'),.25);
  assert.ok(Number.isNaN(inBtc(500,'USDT')));
  for(const price of [47176.94,99999.99,61234.5])for(const value of [500,.01,9999.99]){
    const qty=inBtc(value,'USDT',price);
    assert.ok(qty*price<=value&&qty*price>value-price*1.01e-8,price+' '+value);
  }
  const most=cents(1000/(1+10/10000));
  assert.doesNotThrow(()=>fill(portfolio(1000),'BUY',inBtc(most,'USDT',47176.94),47176.94,10));
  assert.equal(cents(0.29),.29);assert.equal(cents(12.349),12.34);
});
test('a volatility is placed among the past year of days in tenths',()=>{
  const year=Array.from({length:100},(_,i)=>i+1);
  assert.deepEqual(standing(year,76.5),{key:'higher',n:8});
  assert.deepEqual(standing(year,20.5),{key:'lower',n:8});
  assert.deepEqual(standing(year,50.5),{key:'middle',n:5});
  assert.equal(standing(year,99).key,'highest');assert.equal(standing(year,2).key,'lowest');
  assert.deepEqual([0,.25,.75,1].map(p=>quantile(year,p)),[1,26,75,100]);
});
test('the equity path shows a fall and recovery between trades',()=>{
  const H=3_600_000,bars=[100,50,100,120].map((close,i)=>({t:i*H,close}));
  const bought=fill(portfolio(1000),'BUY',5,100,0,H/2);
  const path=equityPath(bought,bars,H,3*H+1);
  assert.deepEqual(path,[{t:H/2-60_000,value:1000},{t:H/2,value:1000},{t:H,value:1000},{t:2*H,value:750},{t:3*H,value:1000}]);
  const sold=fill(bought,'SELL',5,50,0,2*H+1);
  assert.deepEqual(equityPath(sold,bars,H,4*H).slice(3),[{t:2*H,value:750},{t:2*H+1,value:750},{t:3*H,value:750},{t:4*H,value:750}]);
  assert.deepEqual(equityPath(bought,undefined,H).map(p=>p.value),[1000,1000]);
  assert.deepEqual(equityPath(portfolio(1000),bars,H),[]);
});
test('the equity path agrees with the book after fees',()=>{
  const H=3_600_000,held=fill(fill(portfolio(1000),'BUY',2,100,50,1),'SELL',.5,120,50,2);
  const last=equityPath(held,[{t:0,close:130}],H,H).at(-1);
  assert.ok(Math.abs(last.value-(held.cash+held.units*130))<1e-9);
});
test('the most the cash can buy stays affordable after a small price rise',()=>{
  for(const [cash,price,bps] of [[10000,47176.94,10],[125.5,47176.94,500],[1e9,20000,0],[1,99999,10],[3021.62,47206.49,50]]){
    const most=affordable(cash,price,bps);
    assert.ok(most>0);assert.doesNotThrow(()=>fill(portfolio(cash),'BUY',most,price*1.0015,bps));
    assert.ok(most*price*(1+bps/10000)>cash*.985,String(most));
  }
  assert.equal(affordable(10000,47176.94,10),.211);
  assert.equal(affordable(0,50000,10),0);assert.equal(affordable(.01,50000,10),0);
});
test('the cost of a part sale matches the realized result',()=>{
  const held=fill(portfolio(1000),'BUY',2,100,50,1),sold=fill(held,'SELL',.5,120,50,2);
  assert.ok(Math.abs(.5*120*(1-.005)-costBasis(held,.5)-sold.realized)<1e-10);
  assert.equal(costBasis(portfolio(1000),1),0);
});
test('a window names its zone once, in either language',()=>{
  const from=Date.UTC(2026,11,23,1);
  assert.equal(span(translator('en'),from,from+86_400_000),'Dec 23, 08:00 – Dec 24, 08:00 WIB');
  assert.equal(span(translator('id'),from,from+86_400_000),'23 Des, 08.00 – 24 Des, 08.00 WIB');
});
test('typed numbers accept a decimal comma or point in either language',()=>{
  for(const locale of ['en-US','id-ID']){
    for(const text of ['0,05','0.05',' 0,05 ',',05','.05'])assert.equal(parseDecimal(text,locale),.05,text+' '+locale);
    assert.equal(parseDecimal('0,125',locale),.125);assert.equal(parseDecimal('0.125',locale),.125);
    assert.equal(parseDecimal('1.234,5',locale),1234.5);assert.equal(parseDecimal('1,234.5',locale),1234.5);
    assert.equal(parseDecimal('1.000.000',locale),1e6);assert.equal(parseDecimal('10000',locale),10000);
    for(const text of ['','abc','1,2,3','1.2.3,4','1e5','12-3',',','1,23.45.6'])assert.ok(Number.isNaN(parseDecimal(text,locale)),text+' '+locale);
    for(const v of [.01,.105864,1.125,10000,.1])assert.equal(parseDecimal(decimal(locale,v),locale),v,v+' '+locale);
  }
  assert.equal(parseDecimal('10,000','en-US'),10000);assert.equal(parseDecimal('10.000','en-US'),10);
  assert.equal(parseDecimal('10.000','id-ID'),10000);assert.equal(parseDecimal('1,125','id-ID'),1.125);
});
test('hourly days combine into daily volatility and skip incomplete days',()=>{
  const H=3_600_000,D=24*H,t0=20000*D,bars=[{t:t0-H,close:100}];
  for(let i=0;i<30;i++)bars.push({t:t0+i*H,close:bars.at(-1).close*(i%2?1/1.01:1.01)});
  const days=hourlyDays(bars);
  assert.equal(days.length,1);assert.equal(days[0].t,t0+H);assert.equal(days[0].moves.length,24);
  assert.ok(Math.abs(hourly(days[0].value)-Math.log(1.01))<1e-12);
  assert.ok(Math.abs(dayChange(days[0]))<1e-12);
  const rising=hourlyDays([...Array(26)].map((_,i)=>({t:t0+i*H,close:100+i})));
  assert.equal(rising.length,1);assert.ok(Math.abs(dayChange(rising[0])-.24)<1e-12);
  assert.deepEqual(hourlyDays(undefined),[]);assert.deepEqual(hourlyDays(bars.filter((_,i)=>i!==5)),[]);
});
test('the last full day is used until the next one should be complete',()=>{
  const H=3_600_000,day=t=>({t,value:.02,moves:[]}),start=Date.UTC(2026,11,23,1),end=start+24*H;
  const days=[day(start-24*H),day(start)];
  assert.equal(lastFullDay(days,end+60_000),days[1]);
  assert.equal(lastFullDay(days,end+25*H),days[1]);
  assert.equal(lastFullDay(days,end+26*H),undefined);
  assert.equal(lastFullDay([],end),undefined);
});
test('closest day is the nearest within a quarter, or none',()=>{
  const days=[.02,.038,.055].map((value,t)=>({t,value,moves:[]}));
  assert.equal(closestDay(days,.0378).value,.038);
  assert.equal(closestDay(days,.09),undefined);assert.equal(closestDay([],.03),undefined);
});
test('the next scoring slot follows the two-day forecast grid',()=>{
  const at=Date.UTC,slot=at(2026,11,25);
  assert.equal(nextScoringSlot(at(2026,11,23,5)),slot);assert.equal(nextScoringSlot(at(2026,11,24,23,59)),slot);
  assert.equal(nextScoringSlot(slot),slot);assert.equal(nextScoringSlot(slot+3_599_999),slot);
  assert.equal(nextScoringSlot(slot+3_600_000),at(2026,11,27));assert.equal(nextScoringSlot(slot+60_000,true),at(2026,11,27));
  assert.equal(nextScoringSlot(at(2020,0,1)),at(2020,0,1));
});
test('joined backend messages are translated in both languages, unknown ones pass through',()=>{
  const old='No compatible checkpoint. Refresh Product Models.',closed='The prospective window for this slot has closed.';
  for(const lang of ['en','id']){
    const t=translator(lang);
    assert.notEqual(t.server(old),old);
    assert.equal(t.server(old+' '+closed),t.server(old)+' '+t.server(closed));
    assert.equal(t.server('Something new. '+closed),'Something new. '+closed);
    assert.equal(t.server(''),'');
  }
});
test('unknown backend messages use the fallback when one is given',()=>{
  for(const lang of ['en','id']){
    const t=translator(lang);
    assert.equal(t.server('Quantile solver failed.','fallback'),'fallback');
    assert.notEqual(t.server('Required hourly candles are missing or misaligned.','fallback'),'fallback');
    assert.notEqual(t.server('Checkpoint unavailable for this slot or generation window.','fallback'),'fallback');
  }
});
test('estimated amounts are whole from 10 up and keep decimals below, in either language',()=>{
  assert.equal(rough('en-US',37.8),'38');assert.equal(rough('en-US',1234.5),'1,235');assert.equal(rough('id-ID',1234.5),'1.235');
  assert.equal(rough('en-US',9.99),'9.99');assert.equal(rough('en-US',9.996),'10');assert.equal(rough('id-ID',.42),'0,42');
});

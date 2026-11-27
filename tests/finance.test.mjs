import assert from 'node:assert/strict';
import test from 'node:test';
import {portfolio,fill,stress} from '../frontend/finance.ts';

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

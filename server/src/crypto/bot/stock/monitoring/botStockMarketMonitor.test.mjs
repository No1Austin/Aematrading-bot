import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshStockWatch} from './botStockMarketMonitor.js';
const now=Date.parse('2026-11-06T20:00:00Z');
const created='2026-11-06T19:00:00Z';
const base={id:'w1',symbol:'AAPL',horizon:'INTRADAY',createdAt:created,status:'WATCHING',events:[]};
test('processes only post-watch completed bars in chronological order',async()=>{
 const seen=[];const store={get:async()=>base,observeMarketBar:async(_o,_id,b)=>{seen.push(b);return {...base,events:[{type:'PRICE_OBSERVATION',source:'ALPACA_CLOSED_BAR',asOf:b.asOf}]}}};
 const bars=['2026-11-06T18:55:00Z','2026-11-06T19:10:00Z','2026-11-06T19:05:00Z','2026-11-06T19:59:00Z'].map(timestamp=>({timestamp,open:100,high:102,low:99,close:101}));
 const result=await refreshStockWatch('u','w1',{store,now,fetchBars:async()=>({approved:true,bars})});
 assert.equal(result.processedBars,2);assert.deepEqual(seen.map(b=>b.asOf),['2026-11-06T19:05:00Z','2026-11-06T19:10:00Z']);
});
test('does not update when no new closed bars',async()=>{
 const store={get:async()=>base,observeMarketBar:async()=>{throw Error('should not run')}};
 const result=await refreshStockWatch('u','w1',{store,now,fetchBars:async()=>({approved:true,bars:[]})});
 assert.equal(result.updated,false);
});
test('does not change terminal watches',async()=>{
 const result=await refreshStockWatch('u','w1',{store:{get:async()=>({...base,status:'CLOSED'})},now,fetchBars:async()=>{throw Error('should not fetch')}});
 assert.equal(result.reason,'WATCH_NOT_ACTIVE');
});

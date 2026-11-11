import test from 'node:test';
import assert from 'node:assert/strict';
import {createWatch,getWatch,listWatches,updateWatch,closeWatch} from './botStockSetupMonitor.js';
const row={symbol:'AAPL',horizon:'INTRADAY',researchDirection:'BULL',setup:{approved:true,entry:100,stop:95,target:110}};
test('creates owner-scoped research watch',()=>{const r=createWatch({owner:'one',row});assert.equal(r.status,'WATCHING');assert.equal(getWatch('two',r.id),null);assert.equal(listWatches('one').some(x=>x.id===r.id),true);});
test('tracks entry touch without implying a fill',()=>{const r=createWatch({owner:'one',row});const x=updateWatch({owner:'one',id:r.id,price:101,asOf:new Date().toISOString()});assert.equal(x.status,'ENTRY_TOUCHED');});
test('ambiguous stop and target in same observation',()=>{const r=createWatch({owner:'one',row});const x=updateWatch({owner:'one',id:r.id,price:100,low:94,high:111,asOf:new Date().toISOString()});assert.equal(x.status,'AMBIGUOUS_BAR');});
test('manual close records outcome',()=>{const r=createWatch({owner:'one',row});const x=closeWatch({owner:'one',id:r.id,outcome:'CANCELLED'});assert.equal(x.status,'CLOSED');assert.equal(x.events.at(-1).outcome,'CANCELLED');});
test('rejects invalid geometry',()=>assert.throws(()=>createWatch({owner:'one',row:{...row,setup:{approved:true,entry:100,stop:105,target:110}}}))); 

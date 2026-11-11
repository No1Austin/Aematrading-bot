import test from 'node:test';
import assert from 'node:assert/strict';
import {selectStockUniverse} from '../server/src/crypto/bot/stock/providers/botStockDynamicUniverse.js';
const assets=Array.from({length:1037},(_,i)=>({symbol:`S${String(i).padStart(4,'0')}`,status:'active',tradable:true,class:'us_equity',exchange:'NASDAQ'}));
test('distributed pages cover whole listing without duplicates',()=>{
 const pages=Array.from({length:11},(_,offset)=>selectStockUniverse(assets,{selection:'distributed',limit:100,offset}).symbols);
 const all=pages.flat();
 assert.equal(all.length,1037);assert.equal(new Set(all).size,1037);
 assert.equal(pages[0].length,100);assert.equal(pages.at(-1).length,37);
 assert.ok(pages[0].some(s=>s>'S0900'));
});
test('alphabetical mode remains backwards compatible',()=>{
 assert.deepEqual(selectStockUniverse(assets,{limit:2,offset:1}).symbols,['S0001','S0002']);
});

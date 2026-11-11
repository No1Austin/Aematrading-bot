import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeStockWatches} from './botStockWatchAnalytics.js';
test('empty dataset has no fabricated win rate',()=>{const a=summarizeStockWatches([]);assert.equal(a.manualOutcomes.reportedWinRate,null);assert.equal(a.sampleSize,0)});
test('separates price touches from user-reported outcomes',()=>{const a=summarizeStockWatches([{horizon:'INTRADAY',direction:'BULL',status:'CLOSED',events:[{type:'PRICE_OBSERVATION',status:'TARGET_TOUCHED',source:'ALPACA_CLOSED_BAR'},{type:'MANUAL_CLOSE',outcome:'LOSS'}]},{horizon:'SWING',direction:'BEAR',status:'WATCHING',events:[]}]);assert.equal(a.observedLevelTouches.targetTouched,1);assert.equal(a.manualOutcomes.LOSS,1);assert.equal(a.manualOutcomes.reportedWinRate,0);assert.equal(a.byHorizon.SWING,1)});
test('does not count duplicate touches twice per watch',()=>{const a=summarizeStockWatches([{status:'WATCHING',events:[{type:'PRICE_OBSERVATION',status:'ENTRY_TOUCHED'},{type:'PRICE_OBSERVATION',status:'ENTRY_TOUCHED'}]}]);assert.equal(a.observedLevelTouches.entryTouched,1)});
test('rejects invalid dataset',()=>assert.throws(()=>summarizeStockWatches(null),/STOCK_ANALYTICS_INPUT_INVALID/));

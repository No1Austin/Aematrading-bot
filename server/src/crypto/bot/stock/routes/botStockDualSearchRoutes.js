/** Stock-only dual-horizon HTTP router. Mount under your existing authenticated stock API. */
import { Router } from 'express';
import { runStockDualMarketSearch } from '../orchestration/botStockDualMarketSearch.js';
import { reviewStockEntrySnapshot } from '../../../../stock/refinement/botStockEntryReview.js';
import { reviewStockCandles } from '../../../../stock/refinement/botStockCandleReview.js';
import { makeStockWatchStore } from '../monitoring/botStockPersistentMonitor.js';
import { refreshStockWatch } from '../monitoring/botStockMarketMonitor.js';
import { summarizeStockWatches } from '../analytics/botStockWatchAnalytics.js';
import {issueStockProof,verifyStockProof} from '../security/botStockResearchProof.js';

export function createStockDualSearchRouter({ requireAccess, runSearch = runStockDualMarketSearch, watchStore } = {}) {
  if (typeof requireAccess !== 'function') throw new Error('STOCK_DUAL_AUTH_REQUIRED');
  const router = Router();
  let store = watchStore;
  const getStore = () => (store ??= makeStockWatchStore());
  router.post('/dual-search', requireAccess, async (req, res) => {
    try {
      const body = req.body ?? {};
      const allowed = ['symbols', 'feed', 'horizons', 'universeMode', 'universeLimit', 'universeOffset', 'rankedLimit'];
      if (Object.keys(body).some(key => !allowed.includes(key))) {
        return res.status(400).json({ error: 'STOCK_DUAL_UNSUPPORTED_OPTION' });
      }
      if (body.symbols !== undefined && (!Array.isArray(body.symbols) || body.symbols.length > 500 || body.symbols.some(s => typeof s !== 'string'))) {
        return res.status(400).json({ error: 'STOCK_DUAL_SYMBOLS_INVALID' });
      }
      if (body.feed !== undefined && !['iex', 'sip'].includes(body.feed)) {
        return res.status(400).json({ error: 'STOCK_DUAL_FEED_INVALID' });
      }
      if (body.horizons !== undefined && (!Array.isArray(body.horizons) || !body.horizons.length || new Set(body.horizons).size !== body.horizons.length || body.horizons.some(h => !['INTRADAY', 'SWING'].includes(h)))) {
        return res.status(400).json({ error: 'STOCK_DUAL_HORIZONS_INVALID' });
      }
      if (body.universeMode !== undefined && !['DYNAMIC','FIXED','RANKED'].includes(body.universeMode)) return res.status(400).json({error:'STOCK_DUAL_UNIVERSE_MODE_INVALID'});
      if (body.universeLimit !== undefined && (!Number.isInteger(body.universeLimit)||body.universeLimit<1||body.universeLimit>500)) return res.status(400).json({error:'STOCK_DUAL_UNIVERSE_LIMIT_INVALID'});
      if (body.universeOffset !== undefined && (!Number.isInteger(body.universeOffset)||body.universeOffset<0)) return res.status(400).json({error:'STOCK_DUAL_UNIVERSE_OFFSET_INVALID'});
      if (body.rankedLimit !== undefined && (!Number.isInteger(body.rankedLimit)||body.rankedLimit<1||body.rankedLimit>50)) return res.status(400).json({error:'STOCK_DUAL_RANKED_LIMIT_INVALID'});
      if (['DYNAMIC','RANKED'].includes(body.universeMode) && body.symbols !== undefined) return res.status(400).json({error:'STOCK_DUAL_UNIVERSE_CONFLICT'});
      const result = await runSearch(body);
      // Issue proofs only for server-produced qualified research, scoped to the user.
      const owner=req.botUser?.id??req.user?.id;
      const setups=(result.setups??[]).map(row=>({...row,researchProof:owner?issueStockProof(row,owner):null}));
      return res.status(result.status === 'ERROR' ? 503 : 200).json({...result,setups});
    } catch (error) {
      return res.status(500).json({ error: 'STOCK_DUAL_SEARCH_FAILED', detail: String(error?.message ?? error) });
    }
  });
  // A snapshot diagnostic, not an authenticated source of trade approval.
  // Requires the same access middleware as stock dual-search.
  router.post('/entry-review', requireAccess, (req, res) => {
    const {row, referencePrice, asOf, maxAgeMinutes} = req.body ?? {};
    if (!row || typeof row !== 'object' || Array.isArray(row) ||
        typeof row.symbol !== 'string' || row.symbol.length > 12 ||
        !row.setup || typeof row.setup !== 'object' || Array.isArray(row.setup) ||
        (referencePrice !== undefined && (typeof referencePrice !== 'number' || !Number.isFinite(referencePrice))) ||
        (maxAgeMinutes !== undefined && (!Number.isFinite(maxAgeMinutes) || maxAgeMinutes < 1 || maxAgeMinutes > 1440))) {
      return res.status(400).json({error:'STOCK_ENTRY_REVIEW_INPUT_INVALID'});
    }
    const review = reviewStockEntrySnapshot(row,{referencePrice,asOf,maxAgeMinutes});
    return res.json({...review,source:'CLIENT_SUPPLIED_SNAPSHOT_UNVERIFIED',tradeApproval:false});
  });
  router.post('/candle-review', requireAccess, async (req,res) => {
    const {row,feed} = req.body ?? {};
    if (!row || typeof row !== 'object' || Array.isArray(row) || !row.setup || typeof row.setup !== 'object' || Array.isArray(row.setup) || (feed !== undefined && !['iex','sip'].includes(feed))) return res.status(400).json({error:'STOCK_CANDLE_REVIEW_INPUT_INVALID'});
    try { return res.json(await reviewStockCandles({row,feed})); }
    catch(error) {
      if (error?.message === 'STOCK_CANDLE_REVIEW_INPUT_INVALID') return res.status(400).json({error:error.message});
      return res.status(503).json({error:'STOCK_CANDLE_REVIEW_UNAVAILABLE'});
    }
  });
  // Durable research watchlist. Authentication middleware must supply Supabase user UUID.
  const identity=req=>req.botUser?.id??req.user?.id??null;
  const guarded=(action)=>async(req,res)=>{
    const owner=identity(req);if(!owner)return res.status(403).json({error:'STOCK_MONITOR_IDENTITY_REQUIRED'});
    try{return res.json(await action(owner,req));}
    catch(e){const code=e.message??'STOCK_MONITOR_ERROR';const status=code==='STOCK_MONITOR_NOT_FOUND'?404:code==='STOCK_MONITOR_DATABASE_UNAVAILABLE'?503:code==='STOCK_MONITOR_CONCURRENT_UPDATE'||code==='STOCK_MONITOR_TERMINAL'?409:400;return res.status(status).json({error:code});}
  };
  router.post('/watches',requireAccess,guarded((owner,req)=>{
    const row=verifyStockProof(req.body?.researchProof,owner);
    return getStore().create(owner,row);
  }));
  router.get('/watches',requireAccess,guarded(async owner=>({watches:await getStore().list(owner),durable:true})));
  router.get('/watches/analytics',requireAccess,guarded(async owner=>summarizeStockWatches(await getStore().list(owner))));
  router.get('/watches/:id',requireAccess,guarded((owner,req)=>getStore().get(owner,req.params.id)));
  router.post('/watches/:id/observe',requireAccess,guarded((owner,req)=>getStore().observe(owner,req.params.id,req.body??{})));
  router.post('/watches/:id/refresh',requireAccess,guarded((owner,req)=>refreshStockWatch(owner,req.params.id,{store:getStore(),feed:req.body?.feed??'iex'})));
  // Explicit, bounded, on-demand batch refresh. No unattended background job.
  router.post('/watches/refresh-active',requireAccess,guarded(async(owner,req)=>{
    const feed=req.body?.feed??'iex';if(!['iex','sip'].includes(feed))throw Error('STOCK_MONITOR_INVALID_FEED');
    const active=(await getStore().list(owner)).filter(w=>['WATCHING','ENTRY_TOUCHED'].includes(w.status)).slice(0,20);
    const results=[];
    for(const watch of active){
      try{const data=await refreshStockWatch(owner,watch.id,{store:getStore(),feed});results.push({id:watch.id,symbol:watch.symbol,updated:data.updated,reason:data.reason??null,processedBars:data.processedBars??0});}
      catch(e){results.push({id:watch.id,symbol:watch.symbol,error:String(e?.message??e)});}
    }
    return {checked:results.length,results,manualExecutionOnly:true};
  }));
  router.post('/watches/:id/close',requireAccess,guarded((owner,req)=>getStore().close(owner,req.params.id,req.body??{})));
  return router;
}
export default createStockDualSearchRouter;

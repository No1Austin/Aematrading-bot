/** Stock-only durable research watchlist. Service-role key MUST remain on the server. */
import {createClient} from '@supabase/supabase-js';
import {randomUUID} from 'node:crypto';
const table='aema_stock_watches';
const price=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const fail=(code)=>{throw new Error(code)};
export function makeStockWatchStore({client}={}){
  const db=client??createClient(process.env.SUPABASE_URL||'',process.env.SUPABASE_SERVICE_ROLE_KEY||'',{auth:{persistSession:false,autoRefreshToken:false}});
  const query=async p=>{const {data,error}=await p;if(error)fail('STOCK_MONITOR_DATABASE_UNAVAILABLE');return data};
  const read=async(owner,id)=>{
    const r=await query(db.from(table).select('*').eq('owner_id',owner).eq('id',id).maybeSingle());
    if(!r)fail('STOCK_MONITOR_NOT_FOUND');return r;
  };
  const present=r=>({id:r.id,symbol:r.symbol,horizon:r.horizon,direction:r.direction,entry:Number(r.entry),stop:Number(r.stop),target:Number(r.target),createdAt:r.created_at,updatedAt:r.updated_at,status:r.status,events:r.events,source:'SERVER_SIGNED_RESEARCH_PROOF',researchOnly:true,manualExecutionOnly:true});
  return {
    async create(owner,row){
      const s=row?.setup,d=row?.researchDirection;
      if(!/^[A-Z][A-Z0-9.-]{0,9}$/.test(row?.symbol??'')||!['INTRADAY','SWING'].includes(row?.horizon)||!['BULL','BEAR'].includes(d)||s?.approved!==true||![s.entry,s.stop,s.target].every(price)||!(d==='BULL'?s.stop<s.entry&&s.entry<s.target:s.target<s.entry&&s.entry<s.stop)||row.crossHorizonConflict)fail('STOCK_MONITOR_INVALID_SETUP');
      const r=await query(db.from(table).insert({id:randomUUID(),owner_id:owner,symbol:row.symbol,horizon:row.horizon,direction:d,entry:s.entry,stop:s.stop,target:s.target,status:'WATCHING',events:[]}).select('*').single());return present(r);
    },
    async list(owner){return (await query(db.from(table).select('*').eq('owner_id',owner).order('created_at',{ascending:false}).limit(200))).map(present)},
    async get(owner,id){return present(await read(owner,id))},
    async observe(owner,id,{price:current,high,low,asOf},source='CLIENT_SUPPLIED_UNVERIFIED'){
      if(!price(current)||(high!==undefined&&!price(high))||(low!==undefined&&!price(low))||(high!==undefined&&low!==undefined&&high<low))fail('STOCK_MONITOR_INVALID_PRICE');
      const t=Date.parse(asOf),now=Date.now();if(!Number.isFinite(t)||t>now+60000||(source!=='ALPACA_CLOSED_BAR'&&now-t>86400000))fail('STOCK_MONITOR_STALE_PRICE');
      const r=await read(owner,id);
      if(['CLOSED','EXPIRED','INVALIDATED','TARGET_TOUCHED','STOP_TOUCHED','AMBIGUOUS_BAR'].includes(r.status))fail('STOCK_MONITOR_TERMINAL');
      const hi=high??current,lo=low??current,bull=r.direction==='BULL';
      const entry=bull?hi>=r.entry:lo<=r.entry,stop=bull?lo<=r.stop:hi>=r.stop,target=bull?hi>=r.target:lo<=r.target;
      const status=stop&&target?'AMBIGUOUS_BAR':stop?'STOP_TOUCHED':target?'TARGET_TOUCHED':entry?'ENTRY_TOUCHED':r.status;
      const event={type:'PRICE_OBSERVATION',price:current,high:hi,low:lo,asOf,status,source};
      const result=await query(db.rpc('aema_stock_watch_transition',{p_owner:owner,p_id:id,p_expected_version:r.version,p_status:status,p_event:event}));
      if(!result)fail('STOCK_MONITOR_CONCURRENT_UPDATE');return present(result);
    },
    async observeMarketBar(owner,id,observation){return this.observe(owner,id,observation,'ALPACA_CLOSED_BAR')},
    async close(owner,id,{outcome,note=''}){
      if(!['WIN','LOSS','BREAKEVEN','CANCELLED','UNKNOWN'].includes(outcome)||typeof note!=='string'||note.length>500)fail('STOCK_MONITOR_INVALID_OUTCOME');
      const r=await read(owner,id);if(r.status==='CLOSED')fail('STOCK_MONITOR_TERMINAL');
      const result=await query(db.rpc('aema_stock_watch_transition',{p_owner:owner,p_id:id,p_expected_version:r.version,p_status:'CLOSED',p_event:{type:'MANUAL_CLOSE',outcome,note,asOf:new Date().toISOString(),source:'USER_REPORTED'}}));
      if(!result)fail('STOCK_MONITOR_CONCURRENT_UPDATE');return present(result);
    }
  };
}

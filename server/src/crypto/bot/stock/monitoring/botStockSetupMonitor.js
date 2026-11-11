/** Research-only stock setup tracker. Process-local, non-durable; no orders or broker positions. */
import { randomUUID } from 'node:crypto';
const records = new Map();
const validPrice = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
const validSymbol = s => typeof s === 'string' && /^[A-Z][A-Z0-9.-]{0,9}$/.test(s);
const own = (record, owner) => record.owner === owner;
export function createWatch({owner,row,now=Date.now()}) {
  const s=row?.setup, direction=row?.researchDirection;
  if (!owner || !validSymbol(row?.symbol) || !['INTRADAY','SWING'].includes(row?.horizon) || !['BULL','BEAR'].includes(direction) || s?.approved!==true || ![s?.entry,s?.stop,s?.target].every(validPrice) || !(direction==='BULL' ? s.stop<s.entry&&s.entry<s.target : s.target<s.entry&&s.entry<s.stop) || row.crossHorizonConflict) throw new Error('STOCK_MONITOR_INVALID_SETUP');
  const id=randomUUID(); const record={id,owner,symbol:row.symbol,horizon:row.horizon,direction,entry:s.entry,stop:s.stop,target:s.target,createdAt:new Date(now).toISOString(),updatedAt:new Date(now).toISOString(),status:'WATCHING',events:[],source:'CLIENT_SUPPLIED_SETUP_UNVERIFIED',researchOnly:true,manualExecutionOnly:true};
  records.set(id,record); return publicRecord(record);
}
function publicRecord(r){const {owner,...safe}=r;return structuredClone(safe);}
export function listWatches(owner){return [...records.values()].filter(r=>own(r,owner)).map(publicRecord);}
export function getWatch(owner,id){const r=records.get(id);return r&&own(r,owner)?publicRecord(r):null;}
export function updateWatch({owner,id,price,high,low,asOf,now=Date.now()}){
  const r=records.get(id);if(!r||!own(r,owner))throw new Error('STOCK_MONITOR_NOT_FOUND');
  if(['CLOSED','EXPIRED','INVALIDATED','TARGET_TOUCHED','STOP_TOUCHED','AMBIGUOUS_BAR'].includes(r.status))throw new Error('STOCK_MONITOR_TERMINAL');
  if(!validPrice(price)|| (high!==undefined&&!validPrice(high))||(low!==undefined&&!validPrice(low))||(high!==undefined&&low!==undefined&&high<low))throw new Error('STOCK_MONITOR_INVALID_PRICE');
  const stamp=Date.parse(asOf);if(!Number.isFinite(stamp)||stamp>now+60000||now-stamp>86400000)throw new Error('STOCK_MONITOR_STALE_PRICE');
  const hi=high??price,lo=low??price;
  const entry=r.direction==='BULL'?hi>=r.entry:lo<=r.entry;
  const stop=r.direction==='BULL'?lo<=r.stop:hi>=r.stop;
  const target=r.direction==='BULL'?hi>=r.target:lo<=r.target;
  let status=r.status;
  if(stop&&target)status='AMBIGUOUS_BAR';
  else if(stop)status='STOP_TOUCHED';
  else if(target)status='TARGET_TOUCHED';
  else if(entry)status='ENTRY_TOUCHED';
  r.status=status;r.updatedAt=new Date(now).toISOString();r.events.push({type:'PRICE_OBSERVATION',price,high:hi,low:lo,asOf,status});
  if(r.events.length>200)r.events.shift();return publicRecord(r);
}
export function closeWatch({owner,id,outcome,note='',now=Date.now()}){
  const r=records.get(id);if(!r||!own(r,owner))throw new Error('STOCK_MONITOR_NOT_FOUND');
  if(r.status==='CLOSED')throw new Error('STOCK_MONITOR_TERMINAL');
  if(!['WIN','LOSS','BREAKEVEN','CANCELLED','UNKNOWN'].includes(outcome)||typeof note!=='string'||note.length>500)throw new Error('STOCK_MONITOR_INVALID_OUTCOME');
  r.events.push({type:'MANUAL_CLOSE',outcome,note,asOf:new Date(now).toISOString()});r.status='CLOSED';r.updatedAt=new Date(now).toISOString();return publicRecord(r);
}

/** On-demand, server-sourced, closed-bar monitoring. No orders, no claimed fills. */
const parseTime = value => {const n=Date.parse(value);return Number.isFinite(n)?n:NaN;};
// Daily bars are only considered complete after the US regular session close,
// and never on the same New York calendar date as their timestamp.
export function isCompletedDailyBar(barTimestamp,now){
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const fields=t=>Object.fromEntries(fmt.formatToParts(t).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
 const a=fields(barTimestamp),b=fields(now);
 const dayA=`${a.year}-${a.month}-${a.day}`,dayB=`${b.year}-${b.month}-${b.day}`;
 return dayA<dayB || (dayA===dayB && (Number(b.hour)>16 || (Number(b.hour)===16&&Number(b.minute)>=15)) && false);
}
const validPrice = x => typeof x==='number'&&Number.isFinite(x)&&x>0;
export async function refreshStockWatch(owner,id,{store,fetchBars,now=Date.now(),feed='iex'}={}) {
  if (!store || !['iex','sip'].includes(feed)) throw new Error('STOCK_MARKET_MONITOR_INVALID_REQUEST');
  const watch=await store.get(owner,id);
  if (!['WATCHING','ENTRY_TOUCHED'].includes(watch.status)) return {watch,updated:false,reason:'WATCH_NOT_ACTIVE'};
  const interval=watch.horizon==='INTRADAY'?300000:86400000;
  const timeframe=watch.horizon==='INTRADAY'?'5Min':'1Day';
  const created=parseTime(watch.createdAt);
  if (!Number.isFinite(created)) throw new Error('STOCK_MARKET_MONITOR_INVALID_WATCH');
  const lastSeen=Math.max(created,...(watch.events??[]).filter(e=>e.type==='PRICE_OBSERVATION'&&e.source==='ALPACA_CLOSED_BAR').map(e=>parseTime(e.asOf)).filter(Number.isFinite));
  const loader=fetchBars??(await import('../../../../data/providers/alpacaHistoricalDataService.js')).getHistoricalBars;
  const response=await loader({symbol:watch.symbol,timeframe,feed,start:new Date(Math.max(created-interval,now-14*86400000)).toISOString(),end:new Date(now).toISOString(),maximumBars:1000});
  if (!response?.approved||!Array.isArray(response.bars)) return {watch,updated:false,reason:'PROVIDER_BARS_UNAVAILABLE',errors:response?.errors??[]};
  const eligible=response.bars.filter(b=>{
    const t=parseTime(b.timestamp);
    return Number.isFinite(t)&&t>=created&&t>lastSeen&&(watch.horizon==='SWING'?isCompletedDailyBar(t,now):t+interval<=now)&&[b.open,b.high,b.low,b.close].every(validPrice)&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close);
  }).sort((a,b)=>parseTime(a.timestamp)-parseTime(b.timestamp));
  if (!eligible.length) return {watch,updated:false,reason:'NO_NEW_CLOSED_BARS'};
  // Do not silently skip unprocessed candles; a long backlog needs explicit review.
  if (eligible.length>100) return {watch,updated:false,reason:'BACKLOG_REQUIRES_REVIEW',pendingBars:eligible.length};
  let current=watch,processed=0;
  for(const bar of eligible){
    current=await store.observeMarketBar(owner,id,{price:bar.close,high:bar.high,low:bar.low,asOf:bar.timestamp});
    processed++;
    if(!['WATCHING','ENTRY_TOUCHED'].includes(current.status))break;
  }
  return {watch:current,updated:true,processedBars:processed,feed,source:'ALPACA_HISTORICAL_CLOSED_BARS',manualExecutionOnly:true,note:'Historical candle touches do not establish fills, execution order, or realized P/L.'};
}

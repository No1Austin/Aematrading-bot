/** Offline, research-only outcome comparison. No trade execution or external writes. */
const finite=x=>typeof x==='number'&&Number.isFinite(x);
export function summarizePrecisionV3Trades(trades=[]){
 const rows=(Array.isArray(trades)?trades:[]).filter(x=>finite(x?.netR));
 const total=rows.reduce((a,x)=>a+x.netR,0);let equity=0,peak=0,maxDrawdownR=0;
 for(const x of rows){equity+=x.netR;peak=Math.max(peak,equity);maxDrawdownR=Math.max(maxDrawdownR,peak-equity)}
 const wins=rows.filter(x=>x.netR>0).length;
 return {sampleSize:rows.length,excluded:(trades?.length??0)-rows.length,winRate:rows.length?wins/rows.length:null,netR:total,expectancyR:rows.length?total/rows.length:null,maxDrawdownR,byStrategy:Object.fromEntries([...new Set(rows.map(x=>x.strategy??'UNKNOWN'))].map(key=>{const subset=rows.filter(x=>(x.strategy??'UNKNOWN')===key);return[key,{count:subset.length,expectancyR:subset.reduce((a,x)=>a+x.netR,0)/subset.length}]}))};
}
export default summarizePrecisionV3Trades;

/** Optional closed-candle entry confirmation. Research-only, no inferred candles. */
import { normalizeClosedCandles } from './botSetupCandleUtils.js';
const n=x=>x===null||x===undefined||x===''?null:Number.isFinite(Number(x))?Number(x):null;
export function evaluateCandleConfirmationV3({candles,interval='5m',direction,nowMs=Date.now(),lookback=6}={}){
 const side=String(direction||'').toUpperCase(),sign=['BULL','LONG'].includes(side)?1:['BEAR','SHORT'].includes(side)?-1:0;
 if(!sign)return {status:'UNAVAILABLE',confirmed:false,reasons:['DIRECTION_UNKNOWN']};
 if(!Array.isArray(candles)||!candles.length)return {status:'UNAVAILABLE',confirmed:false,reasons:['CANDLES_UNAVAILABLE']};
 const closed=normalizeClosedCandles(candles,{interval,nowMs});
 const valid=closed.map(c=>({open:n(c.open),high:n(c.high),low:n(c.low),close:n(c.close),volume:n(c.volume)})).filter(c=>c.open>0&&c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close)&&c.close>0);
 if(valid.length<Math.max(4,lookback))return {status:'UNAVAILABLE',confirmed:false,reasons:['INSUFFICIENT_CLOSED_CANDLES'],closedCount:valid.length};
 const latest=valid.at(-1),prior=valid.slice(-Math.max(4,lookback),-1);
 const high=Math.max(...prior.map(c=>c.high)),low=Math.min(...prior.map(c=>c.low));
 const range=latest.high-latest.low,body=Math.abs(latest.close-latest.open),bodyRatio=range>0?body/range:0;
 const directional=sign*(latest.close-latest.open)>0;
 const breakConfirmed=sign===1?latest.close>high:latest.close<low;
 const rejection=sign===1?latest.low<low&&latest.close>low&&directional:latest.high>high&&latest.close<high&&directional;
 const confirmed=directional&&bodyRatio>=0.35&&(breakConfirmed||rejection);
 return {status:confirmed?'CONFIRMED':'WAIT',confirmed,reasons:confirmed?[]:['CANDLE_CONFIRMATION_PENDING'],evidence:{bodyRatio,breakConfirmed,rejection,referenceHigh:high,referenceLow:low,closedCount:valid.length},paperOnly:true};
}
export default evaluateCandleConfirmationV3;

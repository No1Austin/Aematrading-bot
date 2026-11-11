/** Research-only V3 entry precision assessment. Never changes strategy geometry. */
const finite = v => v === null || v === undefined || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null);
const positive = v => { const n=finite(v); return n !== null && n>0 ? n : null; };
export function evaluatePrecisionV3({selectedResult={},market={},direction,options={}}={}) {
  const side=String(direction||'').toUpperCase();
  const sign=['BULL','LONG'].includes(side)?1:['BEAR','SHORT'].includes(side)?-1:0;
  const entry=positive(selectedResult.preferredEntry), stop=positive(selectedResult.stop??selectedResult.invalidation?.price);
  const targets=(Array.isArray(selectedResult.targets)?selectedResult.targets:[]).map(t=>positive(typeof t==='object'?(t?.price??t?.target):t)).filter(v=>v!==null);
  const current=positive(sign===1?(market.ask??market.lastPrice??market.price):(market.bid??market.lastPrice??market.price));
  const spreadPct=finite(market.spreadPercent??market.spread?.percent);
  const slipPct=finite(sign===1?(market.slippage?.buy?.percent??market.slippage?.buyPercent):(market.slippage?.sell?.percent??market.slippage?.sellPercent));
  const feePct=finite(options.roundTripFeePercent);
  const maxChaseR=finite(options.maxChaseR)??0.25;
  const minNetRR=finite(options.minNetRR)??1.5;
  const maxCostRiskFraction=finite(options.maxCostRiskFraction)??0.25;
  const blockers=[], warnings=[];
  if(!sign) blockers.push('V3_DIRECTION_UNKNOWN');
  if(!entry||!stop||!targets.length) blockers.push('V3_GEOMETRY_MISSING');
  const risk=entry&&stop?sign*(entry-stop):null;
  if(risk!==null&&risk<=0) blockers.push('V3_INVALID_STOP_SIDE');
  const favorable=entry&&sign?targets.map(t=>({target:t,reward:sign*(t-entry)})).filter(t=>t.reward>0):[];
  if(targets.length&&!favorable.length) blockers.push('V3_NO_FAVORABLE_TARGET');
  const chaseR=risk>0&&current?sign*(current-entry)/risk:null;
  if(chaseR!==null&&chaseR>maxChaseR) blockers.push('V3_ENTRY_TOO_EXTENDED');
  if(current&&stop&&sign*(current-stop)<=0) blockers.push('V3_STRUCTURE_INVALIDATED');
  const costKnown=spreadPct!==null&&slipPct!==null&&feePct!==null;
  const costPrice=costKnown&&entry?entry*(Math.max(0,spreadPct)+2*Math.max(0,slipPct)+Math.max(0,feePct))/100:null;
  const costRiskFraction=risk>0&&costPrice!==null?costPrice/risk:null;
  if(costRiskFraction!==null&&costRiskFraction>maxCostRiskFraction) blockers.push('V3_COST_TOO_HIGH_RELATIVE_TO_STOP');
  if(!costKnown) warnings.push('V3_NET_ECONOMICS_UNAVAILABLE');
  const economics=favorable.map(t=>({target:t.target,grossRR:risk>0?t.reward/risk:null,netRR:risk>0&&costPrice!==null?(t.reward-costPrice)/(risk+costPrice):null}));
  if(economics.length&&costKnown&&!economics.some(t=>t.netRR>=minNetRR)) blockers.push('V3_INSUFFICIENT_NET_REWARD');
  if(economics.length&&!costKnown&&!economics.some(t=>t.grossRR>=minNetRR)) blockers.push('V3_INSUFFICIENT_GROSS_REWARD');
  return {approved:blockers.length===0,status:blockers.length?'INVALIDATED':chaseR!==null&&chaseR< -0.15?'WAIT':'READY',blockers,warnings,entry,stop,currentPrice:current,chaseR,costKnown,costRiskFraction,economics,version:'V3_SHADOW_CAPABLE',paperOnly:true};
}
export default evaluatePrecisionV3;

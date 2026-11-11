#!/usr/bin/env node
// AEMA stock API smoke test. No trades, database writes, or crypto calls.
const base = (process.env.AEMA_BASE_URL || 'http://localhost:10000').replace(/\/$/, '');
const prefix = (process.env.AEMA_STOCK_PATH || '/api/crypto/bot/stock').replace(/\/$/, '');
const token = process.env.AEMA_ACCESS_TOKEN || '';
const runResearch = process.env.AEMA_RUN_RESEARCH === '1';
let failed = 0;
async function check(label, method, path, body, expected) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const headers = {accept:'application/json'};
    if (token) headers.authorization = `Bearer ${token}`;
    if (body) headers['content-type']='application/json';
    const response = await fetch(`${base}${prefix}${path}`, {method,headers,body:body?JSON.stringify(body):undefined,signal:controller.signal});
    const raw = await response.text();
    let payload; try {payload=JSON.parse(raw)} catch {payload={preview:raw.slice(0,180)}}
    const ok = expected(response.status, payload);
    console.log(`${ok?'PASS':'FAIL'} ${label}: HTTP ${response.status} ${JSON.stringify(payload).slice(0,300)}`);
    if(!ok) failed++;
  } catch(e) {failed++; console.log(`FAIL ${label}: ${e.message}`)}
  finally {clearTimeout(timer)}
}
console.log(`Testing ${base}${prefix} (no writes or order requests)`);
if (!token) {
  await check('Unauthenticated watchlist denied','GET','/watches',null,s=>[401,403].includes(s));
  await check('Unauthenticated research denied','POST','/dual-search',{symbols:['AAPL'],horizons:['INTRADAY']},s=>[401,403].includes(s));
  console.log('Set AEMA_ACCESS_TOKEN to test authenticated read-only endpoints.');
} else {
  await check('Watchlist','GET','/watches',null,(s,p)=>s===200&&Array.isArray(p.watches));
  await check('Analytics','GET','/watches/analytics',null,s=>s===200);
  if(runResearch) await check('Stock research (may consume Alpaca quota)','POST','/dual-search',{symbols:['AAPL'],horizons:['INTRADAY']},s=>s===200);
  else console.log('Research skipped. Set AEMA_RUN_RESEARCH=1 to enable a one-symbol research request.');
}
console.log(failed ? `Finished: ${failed} check(s) failed.` : 'Finished: all attempted checks passed.');
process.exitCode=failed?1:0;

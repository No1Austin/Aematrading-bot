/** Research-only stock watchlist analytics. Never equate touched levels with fills. */
const horizons = ['INTRADAY', 'SWING'];
const directions = ['BULL', 'BEAR'];
const terminal = ['CLOSED', 'EXPIRED', 'INVALIDATED', 'TARGET_TOUCHED', 'STOP_TOUCHED', 'AMBIGUOUS_BAR'];
const countBy = (rows, key, values) => Object.fromEntries(values.map(v => [v, rows.filter(r => r[key] === v).length]));
export function summarizeStockWatches(watches = []) {
  if (!Array.isArray(watches)) throw new Error('STOCK_ANALYTICS_INPUT_INVALID');
  const rows = watches.filter(r => r && typeof r === 'object');
  const outcomes = {WIN:0, LOSS:0, BREAKEVEN:0, CANCELLED:0, UNKNOWN:0};
  const observed = {entryTouched:0, stopTouched:0, targetTouched:0, ambiguous:0};
  const sources = {alpacaClosedBar:0, clientSupplied:0};
  let manuallyClosed = 0;
  for (const row of rows) {
    const events = Array.isArray(row.events) ? row.events : [];
    const market = events.filter(e => e?.type === 'PRICE_OBSERVATION');
    if (market.some(e => e.status === 'ENTRY_TOUCHED')) observed.entryTouched++;
    if (market.some(e => e.status === 'STOP_TOUCHED')) observed.stopTouched++;
    if (market.some(e => e.status === 'TARGET_TOUCHED')) observed.targetTouched++;
    if (market.some(e => e.status === 'AMBIGUOUS_BAR')) observed.ambiguous++;
    if (market.some(e => e.source === 'ALPACA_CLOSED_BAR')) sources.alpacaClosedBar++;
    if (market.some(e => e.source !== 'ALPACA_CLOSED_BAR')) sources.clientSupplied++;
    const close = [...events].reverse().find(e => e?.type === 'MANUAL_CLOSE');
    if (close) { manuallyClosed++; if (Object.hasOwn(outcomes, close.outcome)) outcomes[close.outcome]++; else outcomes.UNKNOWN++; }
  }
  const decided = outcomes.WIN + outcomes.LOSS;
  return {
    researchOnly:true, manualExecutionOnly:true,
    sampleSize:rows.length, sampleLimit:200, truncated:rows.length >= 200,
    byHorizon:countBy(rows,'horizon',horizons),
    byDirection:countBy(rows,'direction',directions),
    byStatus:countBy(rows,'status',[...new Set([...terminal,'WATCHING','ENTRY_TOUCHED',...rows.map(r=>r.status).filter(Boolean)])]),
    observedLevelTouches:observed, observationSources:sources,
    manualOutcomes:{...outcomes,manuallyClosed,decided,reportedWinRate:decided ? outcomes.WIN / decided : null},
    caveats:['Client-supplied setups are not server-verified research results.', 'Market level touches are not broker fills or realized profit.', 'Reported win rate is based only on user-entered WIN/LOSS closures and is not independently verified.', 'Only the most recent 200 watchlist records are included; no strategy attribution is available in the existing watch schema.']
  };
}

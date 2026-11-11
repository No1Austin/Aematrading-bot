import {useMemo,useState} from 'react';
import {directionOf,fmt,setupOf,scoreOf} from './ResearchUi.jsx';
import './StockSetupSections.css';

const array = value => Array.isArray(value) ? value : [];
const first = (...values) => values.find(value => value !== undefined && value !== null && value !== '');
const text = value => typeof value === 'string' ? value : value && typeof value === 'object' ? String(first(value.code,value.reason,value.message,value.label,JSON.stringify(value))) : String(value ?? '');
const pretty = value => text(value).replace(/_/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2');
const numeric = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
const price = value => numeric(value) === null ? 'Not ready' : fmt(value);
const setupKey = (row,index) => [row.symbol ?? row.setup?.symbol ?? 'unknown',row.horizon ?? row.setup?.horizon ?? '',row.setupId ?? row.id ?? index].join(':');
const statusOf = row => String(first(row.setupStatus,row.setup?.setupStatus,row.status,row.setup?.status,'')).toUpperCase();
const blockersOf = row => {
  const candidates = [row.rejectionReasons,row.blockers,row.reasons,row.diagnosticSetup?.blockers,row.setup?.blockers,row.reason,row.rejectionReason];
  const raw = candidates.find(x => (Array.isArray(x) && x.length) || (typeof x === 'string' && x.trim()) || (x && typeof x === 'object'));
  return array(raw).length ? array(raw).map(pretty) : raw ? [pretty(raw)] : [];
};
const isDeveloping = row => /FORMING|DEVELOPING|WATCHING|PENDING|WAITING|INCOMPLETE/.test(statusOf(row)) || row.developing === true || row.isDeveloping === true;
const validGeometry = row => {
  const s = setupOf(row), entry = numeric(first(s.entry?.price,s.entry)), stop = numeric(first(s.stop?.price,s.stop));
  const goal = numeric(first(s.target?.price,s.target,s.targets?.[0]?.price,s.targets?.[0]));
  const direction = directionOf(row);
  return s.approved === true && entry > 0 && stop > 0 && goal > 0 && (direction === 'BULL' ? stop < entry && entry < goal : direction === 'BEAR' ? goal < entry && entry < stop : false);
};
export function categorizeStockResearch(result){
  const qualified = [], developing = [], rejected = [];
  const seen = new Set();
  const add = (kind,row) => {
    if (!row || typeof row !== 'object') return;
    const key = setupKey(row,'');
    if (seen.has(key)) return;
    seen.add(key);
    ({qualified,developing,rejected}[kind]).push(row);
  };
  // Explicitly qualified API results are authoritative for classification; geometry gates only actions.
  for (const row of array(result?.setups)) add(isDeveloping(row) ? 'developing' : 'qualified',row);
  for (const key of ['qualifiedSetups','approvedSetups']) for (const row of array(result?.[key])) add('qualified',row);
  for (const key of ['developingSetups','formingSetups','watchlist','developing','pendingSetups']) for (const row of array(result?.[key])) add('developing',row);
  for (const key of ['noSetup','rejectedSetups','rejected','unqualifiedSetups']) for (const row of array(result?.[key])) add(isDeveloping(row) ? 'developing' : 'rejected',row);
  return {qualified,developing,rejected};
}
function StockSetupCard({row,kind,index,onRefine,onSave,actionBusy,review}){
  const s = setupOf(row),direction = directionOf(row),blockers = blockersOf(row);
  const targetList = array(first(s.targets,s.targetsDetailed));
  const tp = index => first(targetList[index]?.price,targetList[index],index===0?s.target?.price:undefined,index===0?s.target:undefined);
  const status = first(row.setupStatus,s.setupStatus,row.status,kind==='developing'?'FORMING':kind==='qualified'?'QUALIFIED':'NOT QUALIFIED');
  const strategy = first(s.strategy?.name,s.strategy?.id,s.strategy,s.strategySelection?.selectedStrategy,row.strategy,'Not selected yet');
  const canAct = kind==='qualified' && validGeometry(row);
  const id = setupKey(row,index);
  const quality = first(scoreOf(s),scoreOf(row));
  return <article className={`stock-result-card stock-result-${kind}`}>
    <div className="stock-result-header"><div><span className={`stock-result-direction ${direction==='BULL'?'bull':direction==='BEAR'?'bear':''}`}>{direction}</span><h3>{row.symbol??s.symbol??'Unknown symbol'}</h3><p>{pretty(strategy)} · {pretty(first(row.horizon,s.horizon,'Horizon not provided'))}</p></div><span className="stock-result-state">{pretty(status)}</span></div>
    <div className="stock-result-qual"><span>SETUP STATUS <strong>{pretty(status)}</strong></span><span>FINAL QUALIFICATION <strong>{kind==='qualified'?'QUALIFIED':'NOT QUALIFIED'}</strong></span></div>
    {kind!=='qualified'&&<div className="stock-result-reasons"><strong>BACKEND REJECTION REASONS</strong>{blockers.length?<ul>{blockers.map((reason,i)=><li key={i}>{reason}</li>)}</ul>:<p>Backend did not provide candidate-level rejection reasons.</p>}</div>}
    {kind==='developing'&&<p className="stock-result-watching"><strong>WATCHING FOR</strong> {pretty(first(row.watchingFor,row.strategiesToWatch,s.watchingFor,'Conditions not supplied by backend'))}</p>}
    <div className="stock-result-prices">{[
      ['Current',first(row.currentPrice,row.price,s.currentPrice)],
      ['Entry zone',s.entryZone?.low!=null&&s.entryZone?.high!=null?`${price(s.entryZone.low)} – ${price(s.entryZone.high)}`:null],
      ['Preferred entry',first(s.entry?.price,s.entry)],
      ['Stop / invalidation',first(s.stop?.price,s.stop)],
      ['TP1',tp(0)],['TP2 / TP3',[tp(1),tp(2)].filter(x=>numeric(x)!==null).map(price).join(' / ')||null],
      ['Risk / reward',first(s.riskReward,s.rewardRiskRatio)],['Quality',quality]
    ].map(([label,value])=><div key={label}><small>{label}</small><strong>{typeof value==='string'&&numeric(value)===null ? value : price(value)}</strong></div>)}</div>
    <div className="stock-result-actions"><button type="button" disabled={!canAct||!!actionBusy} onClick={()=>onRefine?.(row,id)}>✦ Refine Entry</button><button type="button" disabled={!canAct||!row.researchProof||!!actionBusy} onClick={()=>onSave?.(row,id)}>Save to watchlist</button></div>
    <small className="stock-result-foot">Research only · No orders or execution{!canAct?' · Awaiting approved entry, stop and target':''}</small>
    {review&&<details><summary>Independent candle review</summary><pre>{JSON.stringify(review,null,2)}</pre></details>}
  </article>;
}
export default function StockSetupSections({result,searchText='',onRefine,onSave,actionBusy,reviews={}}){
  const [tab,setTab] = useState('qualified');
  const [sort,setSort] = useState('quality');
  const groups = useMemo(()=>categorizeStockResearch(result),[result]);
  const rows = useMemo(()=>{
    const term = searchText.trim().toLowerCase();
    const list = groups[tab].filter(row=>!term||String(row.symbol??row.setup?.symbol??'').toLowerCase().includes(term));
    return sort==='quality'?[...list].sort((a,b)=>(scoreOf(setupOf(b))??scoreOf(b)??-1)-(scoreOf(setupOf(a))??scoreOf(a)??-1)):list;
  },[groups,tab,sort,searchText]);
  return <section className="stock-result-section" aria-label="Stock research setups">
    <div className="stock-result-toolbar"><div className="stock-result-tabs" role="tablist" aria-label="Stock setup qualification">
      {[['qualified','Qualified setups'],['developing','Developing setups'],['rejected','Rejected / No setup']].map(([key,label])=><button key={key} role="tab" type="button" aria-selected={tab===key} className={tab===key?'active':''} onClick={()=>setTab(key)}>{label} ({groups[key].length})</button>)}
    </div><select aria-label="Sort stock results" value={sort} onChange={event=>setSort(event.target.value)}><option value="quality">Quality score</option><option value="original">Original order</option></select></div>
    {rows.length?<div className="stock-result-grid">{rows.map((row,index)=><StockSetupCard key={setupKey(row,index)} row={row} kind={tab} index={index} onRefine={onRefine} onSave={onSave} actionBusy={actionBusy} review={reviews[setupKey(row,index)]}/>)}</div>:<div className="stock-result-empty"><h3>{!result?'Run a stock market search':searchText?'No matching stocks':tab==='qualified'?'No qualified stock setups':tab==='developing'?'No developing setups returned':'No rejected candidates returned'}</h3><p>{!result?'Results will appear here after the first search.':tab==='developing'?'Developing candidates appear when the backend returns forming or pending setups.':'Check research diagnostics for additional details.'}</p></div>}
  </section>;
}

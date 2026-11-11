import {useMemo,useState} from 'react';
import {Activity,Search,SlidersHorizontal,Layers3,Check,Target,FlaskConical,FileText,ChartNoAxesCombined,X,ChevronDown,ChevronRight,RefreshCw,Clock3,ShieldCheck,LayoutGrid,List,AlertTriangle,Database,ArrowRight,TrendingUp,TrendingDown,Info} from 'lucide-react';
import BotSidebar from '../components/BotSidebar.jsx';
import StockWatchlist from '../components/StockWatchlist.jsx';
import StockPerformanceDashboard from '../components/StockPerformanceDashboard.jsx';
import StockSetupSections,{categorizeStockResearch} from '../components/StockSetupSections.jsx';
import StockPipelineDiagnostics from '../components/StockPipelineDiagnostics.jsx';
import {searchBotStockDualMarket,saveBotStockWatch,reviewBotStockCandles} from '../services/botApi.js';
import {directionOf,fmt,setupOf,scoreOf} from '../components/ResearchUi.jsx';
import './BotStockResearch.css';
const CACHE_KEY='aema-stock-dual-research-v2';
const restore=()=>{try{return JSON.parse(sessionStorage.getItem(CACHE_KEY)||'null')}catch{return null}};
const arr=x=>Array.isArray(x)?x:[];
const label=x=>String(x??'').replace(/_/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2');
const stringify=x=>Array.isArray(x)?x.map(stringify).join(' · '):x&&typeof x==='object'?(x.code||x.reason||x.message||JSON.stringify(x)):String(x??'');
const strategy=x=>{const s=setupOf(x);const v=s.strategy??s.strategySelection?.selectedStrategy??x.strategy;return typeof v==='object'?(v?.id??v?.name??'Unspecified'):v??'Unspecified'};
const target=x=>{const s=setupOf(x);return s.target??s.targets?.[0]?.price??s.targets?.[0]??s.targetsDetailed?.[0]?.price??null};
const quality=x=>scoreOf(setupOf(x))??scoreOf(x);
const blockersOf=x=>arr(x.blockers??x.reasons??x.rejectionReasons??x.diagnosticSetup?.blockers??x.setup?.blockers).map(stringify).filter(Boolean);
const developingOf=result=>{
 const explicit=[...arr(result?.developingSetups),...arr(result?.watchlist),...arr(result?.formingSetups)];
 const inferred=arr(result?.noSetup).filter(x=>/FORMING|DEVELOPING|WATCHING|PENDING/i.test(String(x.setupStatus??x.status??x.diagnosticSetup?.status??'')));
 const seen=new Set();return [...explicit,...inferred].filter(x=>{const k=[x.symbol,x.horizon,x.setupId??x.id??''].join('|');if(seen.has(k))return false;seen.add(k);return true});
};
function StockResearchCard({item,index,isRejected=false,isDeveloping=false,actionBusy,stockRow,reviewSetup,saveSetup,reviews}){
 const s=setupOf(item),d=directionOf(item),key=String(item.setupId??item.id??index);
 const blocks=blockersOf(item);const valid=stockRow(item);const entry=s.entry?.price??s.entry;
 const stop=s.stop?.price??s.stop;const targets=arr(s.targets??s.targetsDetailed);
 const tp=(i)=>targets[i]?.price??targets[i]??(i===0?target(item):null);
 const status=String(item.setupStatus??s.setupStatus??item.status??(isDeveloping?'FORMING':isRejected?'NOT QUALIFIED':'QUALIFIED'));
 return <article className="as-setup as-research-detail" key={key}>
  <div className="as-setup-top"><div><strong>{item.symbol??s.symbol??'Unknown'}</strong><small>{label(strategy(item))} · {label(item.horizon??s.horizon??'Horizon unavailable')}</small></div><span className={`as-direction ${d==='BEAR'?'bear':d==='BULL'?'bull':'neutral'}`}>{d}</span></div>
  <div className="as-research-status"><span>SETUP STATUS <b>{label(status)}</b></span><span>FINAL QUALIFICATION <b>{valid&&!isRejected&&!isDeveloping?'QUALIFIED':'NOT QUALIFIED'}</b></span></div>
  {(isRejected||isDeveloping)&&<div className="as-research-blockers"><strong>BACKEND REJECTION REASONS</strong>{blocks.length?<ul>{blocks.map((b,i)=><li key={i}>{label(b)}</li>)}</ul>:<p>{item.reason?label(stringify(item.reason)):'No candidate-level rejection reasons supplied by backend.'}</p>}</div>}
  {isDeveloping&&<p className="as-research-watch">WATCHING FOR: {stringify(item.watchingFor??item.strategiesToWatch??s.watchingFor??'Conditions not provided by backend')}</p>}
  <div className="as-price-grid"><span>Current<strong>{fmt(item.currentPrice??item.price??s.currentPrice)}</strong></span><span>Entry zone<strong>{stringify(s.entryZone?.low!=null&&s.entryZone?.high!=null?`${fmt(s.entryZone.low)} – ${fmt(s.entryZone.high)}`:'Not ready')}</strong></span><span>Preferred entry<strong>{fmt(entry)}</strong></span><span>Stop / invalidation<strong className="as-red">{fmt(stop)}</strong></span><span>TP1<strong className="as-green">{fmt(tp(0))}</strong></span><span>TP2 / TP3<strong>{[tp(1),tp(2)].filter(x=>x!=null).map(fmt).join(' / ')||'Not ready'}</strong></span><span>R:R<strong>{fmt(s.riskReward)}</strong></span><span>Quality<strong>{quality(item)??'—'}</strong></span></div>
  <small className="as-setup-footer">Research only · No execution · {item.researchProof?'Server proof available':'Not eligible for saving'}</small>
  <div className="as-research-actions"><button type="button" disabled={!!actionBusy||!valid} onClick={()=>reviewSetup(item,key)}>✦ Refine Entry</button><button type="button" disabled={!!actionBusy||!valid||!item.researchProof} onClick={()=>saveSetup(item,key)}>Save to watchlist</button></div>
  {!valid&&<small className="as-setup-footer">Refinement requires a qualified setup with approved entry, stop, and target levels.</small>}
  {reviews[key]&&<details><summary>Independent candle review · original qualification unchanged</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(reviews[key],null,2)}</pre></details>}
 </article>
}
const stages=[['Universe','universe',Layers3],['Intraday','intradaySetups',Check],['Swing','swingSetups',Target],['Conflicts','crossHorizonConflicts',FlaskConical],['Failed tracks','failedTracks',FileText],['Qualified','qualifiedSetups',ChartNoAxesCombined],['Rejected','noSetup',X]];
function countFor(c,k,sets,failed){if(k==='universe')return c[k]??0;if(k==='qualifiedSetups')return c[k]??sets.length;if(k==='noSetup')return c[k]??failed.length;if(k==='researchCompleted')return c[k]??c.researched??0;return c[k]??0}
function statusDate(date){if(!date)return 'Not yet searched';const d=new Date(date);return Number.isNaN(d.getTime())?'Unknown time':d.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}
function Metric({title,value,Icon,index}){return <div className={`as-metric as-metric-${index}`}><div className="as-metric-head"><span className="as-metric-icon"><Icon size={17}/></span><span className="as-metric-name">{title}</span></div><strong>{value}</strong><span className="as-metric-caption">{['Universe selected','Intraday setups','Swing setups','Directional conflicts','Research errors','BULL / BEAR','Not qualified'][index]}</span><div className="as-metric-bars" aria-hidden="true"><i/><i/><i/><i/></div></div>}
export default function BotStockResearch(){
 const [result,setResult]=useState(restore),[busy,setBusy]=useState(false),[error,setError]=useState(''),[timeframe,setTimeframe]=useState('5Min');
 const [watchRevision,setWatchRevision]=useState(0),[actionBusy,setActionBusy]=useState(''),[actionMessage,setActionMessage]=useState(''),[reviews,setReviews]=useState({});
 const [tab,setTab]=useState('qualified'),[diagnostics,setDiagnostics]=useState('summary'),[showFilters,setShowFilters]=useState(false),[searchText,setSearchText]=useState(''),[sort,setSort]=useState('quality'),[view,setView]=useState('grid');
 const {qualified:setups,rejected,developing}=useMemo(()=>categorizeStockResearch(result),[result]);const counts=result?.counts??{};
 const numbers=stages.map(([t,k,Icon])=>({title:t,key:k,Icon,value:k==='universe'?(result?.universe?.selected??0):countFor(counts,k,setups,rejected)}));
 const filtered=useMemo(()=>{let v=tab==='qualified'?setups:tab==='rejected'?rejected:tab==='developing'?developing:[];if(searchText.trim())v=v.filter(x=>String(x.symbol??setupOf(x)?.symbol??'').toLowerCase().includes(searchText.trim().toLowerCase()));if(tab==='qualified'&&sort==='quality')v=[...v].sort((a,b)=>(Number(quality(b))||0)-(Number(quality(a))||0));return v},[setups,rejected,developing,tab,searchText,sort]);
 async function search(){setBusy(true);setError('');try{const data=await searchBotStockDualMarket({universeMode:'RANKED',universeLimit:100,rankedLimit:30,horizons:timeframe==='1Day'?['SWING']:['INTRADAY','SWING'],feed:'iex'});if(!data||typeof data!=='object'||!Array.isArray(data.setups))throw Error('Unexpected stock search response');setResult(data);setReviews({});try{sessionStorage.setItem(CACHE_KEY,JSON.stringify(data))}catch{}}catch(e){setError(e?.message??'Stock market search failed')}finally{setBusy(false)}}
 // Only explicit, fully specified, approved setups can be saved. Never fabricate levels or approvals.
 function stockRow(item){
  const s=setupOf(item),direction=directionOf(item),symbol=String(item.symbol??s.symbol??'').toUpperCase();
  const num=v=>typeof v==='number'?v:typeof v==='string'&&v.trim()?Number(v):NaN;
  const entry=num(s.entry?.price??s.entry),stop=num(s.stop?.price??s.stop),goal=num(target(item));
  const horizon=String(item.horizon??s.horizon??'').toUpperCase();
  const approved=s.approved===true;
  if(!/^[A-Z][A-Z0-9.-]{0,9}$/.test(symbol)||!['BULL','BEAR'].includes(direction)||!['INTRADAY','SWING'].includes(horizon)||!approved||![entry,stop,goal].every(v=>Number.isFinite(v)&&v>0)||!(direction==='BULL'?stop<entry&&entry<goal:goal<entry&&entry<stop))return null;
  return {symbol,horizon,researchDirection:direction,setup:{approved:true,entry,stop,target:goal},crossHorizonConflict:Boolean(item.crossHorizonConflict??s.crossHorizonConflict)};
 }
 async function saveSetup(item,key){const row=stockRow(item);if(!row){setActionMessage('This setup lacks explicit approval or valid price levels and cannot be saved.');return}setActionBusy(key);setActionMessage('');try{if(!item.researchProof)throw Error('Missing server-signed research proof. Run a new dual-market search.');await saveBotStockWatch(item.researchProof);setWatchRevision(x=>x+1);setActionMessage(`${row.symbol} saved to stock watchlist. Research only; no trade placed.`)}catch(e){setActionMessage(`Save failed: ${e.message}`)}finally{setActionBusy('')}}
 async function reviewSetup(item,key){const row=stockRow(item);if(!row){setActionMessage('Candle review requires a qualified, explicitly approved setup with valid price levels.');return}setActionBusy(key);setActionMessage('');try{const review=await reviewBotStockCandles(row);setReviews(old=>({...old,[key]:review}));setActionMessage(`${row.symbol} candle review complete. This is not trade approval.`)}catch(e){setActionMessage(`Candle review failed: ${e.message}`)}finally{setActionBusy('')}}
 const summary=[['Developing setups',developing.length],['Eligible',counts.eligible??'—'],['Researched',counts.researched??counts.researchCompleted??'—'],['Direction qualified',counts.directionQualified??'—'],['Failed research tracks',counts.failedTracks??0],['Cross-horizon conflicts',counts.crossHorizonConflicts??0],['Rejected setups',rejected.length]];
 return <div className="aema-stock-shell"><BotSidebar/><main className="aema-stock-main">
  <div className="as-topbar"><div className="as-top-search"><Search size={17}/><input aria-label="Filter displayed symbols" placeholder="Filter results by symbol..." value={searchText} onChange={e=>setSearchText(e.target.value)}/></div><div className="as-top-right"><span className="as-top-pill"><span className="as-dot"/> STOCK RESEARCH</span><span className="as-top-time"><Clock3 size={14}/> {statusDate(result?.completedAt)}</span><span className="as-avatar">A</span></div></div>
  <header className="as-heading"><div><div className="as-eyebrow">S T O C K &nbsp; R E S E A R C H</div><h1>US Stock Market Search</h1><p>Independent Alpaca-powered BULL/BEAR research. Full stock strategy fork; no orders or execution.</p></div><span className="as-research-badge"><ShieldCheck size={14}/> RESEARCH ONLY</span></header>
  <section className="as-command"><label className="as-timeframe">Research Mode<select value={timeframe} onChange={e=>setTimeframe(e.target.value)} disabled={busy}><option value="5Min">Intraday + Swing</option><option value="1Day">Swing only</option></select></label><button className="as-search-button" type="button" onClick={search} disabled={busy}><Search size={18}/>{busy?'Searching Market…':'Search Market'}</button><button className={`as-filter-button ${showFilters?'is-active':''}`} type="button" onClick={()=>setShowFilters(v=>!v)} aria-expanded={showFilters}><SlidersHorizontal size={17}/> View Options</button></section>
  {showFilters&&<div className="as-options"><span>Results display</span><button type="button" onClick={()=>setView('grid')} className={view==='grid'?'selected':''}><LayoutGrid size={15}/> Cards</button><button type="button" onClick={()=>setView('list')} className={view==='list'?'selected':''}><List size={15}/> List</button><span>These controls affect display only, not backend research filters.</span></div>}
  {busy&&<div className="as-notice" role="status"><RefreshCw className="as-spin" size={17}/> Scanning stocks and validating research setups…</div>}
  {error&&<div className="as-notice as-error" role="alert"><AlertTriangle size={17}/>{error}</div>}
  {actionMessage&&<div className="as-notice" role="status">{actionMessage}</div>}
  <section className="as-metrics" aria-label="Stock research funnel metrics">{numbers.map((m,i)=><Metric key={m.key} title={m.title} value={result?m.value:'—'} Icon={m.Icon} index={i}/>)}</section>
  <div className="as-workspace"><div className="as-left">
   <section className="as-panel as-pipeline"><div className="as-section-heading"><h2>Research Pipeline <Info size={15}/></h2><span>{result?label(result.status??'Completed'):'Awaiting first search'}</span></div><div className="as-pipeline-track">{numbers.map((m,i)=><div className={`as-step as-step-${i}`} key={m.key}><div className="as-step-circle">{result?m.value:'—'}</div><span>{m.title}</span>{i<6&&<ArrowRight className="as-step-arrow" size={15}/>}</div>)}</div></section>
   <StockPipelineDiagnostics result={result}/>
   <section className="as-panel as-results">
   <StockSetupSections result={result} searchText={searchText} onRefine={reviewSetup} onSave={saveSetup} actionBusy={actionBusy} reviews={reviews}/>

   </section>
  </div><aside className="as-right">
   <section className="as-panel as-diagnostics"><div className="as-section-heading"><h2>Diagnostics &amp; Filters</h2><SlidersHorizontal size={16}/></div><div className="as-diag-tabs">{['summary','rejections','failures'].map(x=><button key={x} className={diagnostics===x?'active':''} onClick={()=>setDiagnostics(x)}>{label(x)}</button>)}</div>
    {diagnostics==='summary'?<><div className="as-diag-metrics">{summary.map(([k,v])=><div key={k}><small>{k}</small><strong>{result?v:'—'}</strong></div>)}</div><details><summary>Stage diagnostics <ChevronRight size={15}/></summary><div className="as-detail-grid">{Object.entries(counts).filter(([,v])=>typeof v!=='object').map(([k,v])=><div key={k}><span>{label(k)}</span><b>{String(v)}</b></div>)}</div></details><details><summary>Discovery diagnostics <ChevronRight size={15}/></summary><pre>{JSON.stringify(result?.discoveryDiagnostics??{},null,2)}</pre></details><details><summary>Setup accounting <ChevronRight size={15}/></summary><pre>{JSON.stringify(result?.setupAccounting??{},null,2)}</pre></details></>:diagnostics==='rejections'?<div className="as-diag-list">{rejected.length?rejected.map((x,i)=><details key={i}><summary>{x.symbol??'Unknown'} · {label(x.reason??'Not qualified')} <ChevronRight size={14}/></summary><p>{stringify(x.blockers??x.reasons??x.error??'No detailed blockers provided')}</p></details>):<p>No rejection records returned.</p>}</div>:<div className="as-diag-list">{[...arr(result?.researchFailures),...arr(result?.setupFailures)].length?[...arr(result?.researchFailures),...arr(result?.setupFailures)].map((x,i)=><p key={i}>{x.symbol??'Unknown'}: {stringify(x.error??x.reason)}</p>):<p>No research or setup failures returned.</p>}</div>}
   </section>
   <section className="as-panel as-context"><div className="as-section-heading"><h2>Market Context</h2><span className="as-context-badge">RESEARCH</span></div><p>Quote availability and market-session status are determined by the backend. A closed market does not imply an engine failure.</p><div className="as-context-rows"><span>Last updated<b>{statusDate(result?.completedAt)}</b></span><span>Data source<b>{result?.provider??'—'}</b></span><span>Universe size<b>{result?`${result?.universe?.selected??0} stocks`:'—'}</b></span><span>Research mode<b>{timeframe==='1Day'?'Swing only':'Intraday + Swing'}</b></span><span>Execution<b>Disabled</b></span></div></section>
  </aside></div>
  <StockWatchlist revision={watchRevision}/>
  <StockPerformanceDashboard revision={watchRevision}/>
 </main></div>
}

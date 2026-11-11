import {useCallback,useEffect,useState} from 'react';
import {getBotStockWatchAnalytics} from '../services/botApi.js';

const groups = [
  ['Research horizon','byHorizon'],
  ['Direction','byDirection'],
  ['Watch status','byStatus'],
  ['Observed price levels','observedLevelTouches'],
  ['Observation sources','observationSources'],
  ['Manual outcomes','manualOutcomes'],
];
const prettify = s => String(s).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ');
const pct = n => typeof n === 'number' && Number.isFinite(n) ? `${(n*100).toFixed(1)}%` : 'Not available';
function Breakdown({title,values}){
  const entries=Object.entries(values??{}).filter(([k,v])=>Number.isFinite(v)&&v>=0&&!['reportedWinRate','manuallyClosed','decided'].includes(k));
  const max=Math.max(1,...entries.map(([,v])=>v));
  return <section style={{border:'1px solid var(--border-color,#8884)',borderRadius:12,padding:16,minWidth:0}}>
    <h3 style={{margin:'0 0 14px',fontSize:16}}>{title}</h3>
    {entries.length===0?<p>No records available.</p>:entries.map(([name,value])=><div key={name} style={{marginBottom:12}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:12,fontSize:13}}><span>{prettify(name)}</span><strong>{value}</strong></div>
      <div role="img" aria-label={`${prettify(name)}: ${value}`} style={{height:8,background:'var(--surface-muted,#8882)',borderRadius:6,overflow:'hidden',marginTop:5}}><div style={{width:`${100*value/max}%`,height:'100%',background:'var(--accent-color,#3978c6)',borderRadius:6}}/></div>
    </div>)}
  </section>;
}
export default function StockPerformanceDashboard({revision=0}){
  const [data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try { const response=await getBotStockWatchAnalytics();
      if(!response||typeof response!=='object'||response.researchOnly!==true)throw new Error('Unexpected analytics response');
      setData(response);
    } catch(e){setError(e?.message||'Could not load stock analytics')}finally{setLoading(false)}
  },[]);
  useEffect(()=>{load()},[load,revision]);
  const outcomes=data?.manualOutcomes;
  return <section className="as-panel" aria-label="Stock performance analytics" style={{padding:20,marginTop:20}}>
    <div className="as-section-heading"><h2>Stock Research Performance</h2><button type="button" onClick={load} disabled={loading}>{loading?'Loading…':'Refresh analytics'}</button></div>
    <p>Watchlist research diagnostics only. Price touches are not executions, and manual outcomes are not broker-verified.</p>
    {error&&<p role="alert" style={{color:'crimson'}}>{error}</p>}
    {data&&<>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:12,margin:'16px 0'}}>
        {[
          ['Watches analyzed',data.sampleSize??0],
          ['Manually closed',outcomes?.manuallyClosed??0],
          ['WIN / LOSS reports',outcomes?.decided??0],
          ['Reported win rate',pct(outcomes?.reportedWinRate)],
        ].map(([label,value])=><div key={label} style={{border:'1px solid var(--border-color,#8884)',borderRadius:10,padding:14}}><div style={{fontSize:12,opacity:.8}}>{label}</div><strong style={{fontSize:24}}>{value}</strong></div>)}
      </div>
      {data.truncated&&<p role="status" style={{fontWeight:600}}>Limited sample: analytics includes at most {data.sampleLimit??200} recent watches. Results are not a complete history.</p>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))',gap:14}}>
        {groups.map(([title,key])=><Breakdown key={key} title={title} values={data[key]}/>)}
      </div>
      {Array.isArray(data.caveats)&&data.caveats.length>0&&<details style={{marginTop:16}}><summary>Data quality and interpretation</summary><ul>{data.caveats.map((c,i)=><li key={i}>{c}</li>)}</ul></details>}
    </>}
    {!data&&!loading&&!error&&<p>No analytics available.</p>}
  </section>;
}

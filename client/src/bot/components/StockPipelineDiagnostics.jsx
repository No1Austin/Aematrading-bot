import React, {useMemo, useState} from 'react';
import './StockPipelineDiagnostics.css';
const list = v => Array.isArray(v) ? v : [];
const human = v => String(v ?? '').replace(/_/g,' ').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
const num = v => Number.isFinite(Number(v)) ? Number(v).toLocaleString() : '—';
const summarize = track => {
  const counts = track?.counts ?? {};
  const rejected = list(track?.discoveryDiagnostics?.rejected);
  const noSetup = list(track?.noSetup);
  const frequencies = new Map();
  for(const record of [...rejected,...noSetup]){
    const blockers = list(record?.blockers).length ? record.blockers : list(record?.reasons);
    for(const reason of blockers){const key=String(reason);frequencies.set(key,(frequencies.get(key)||0)+1);}
  }
  return {counts,rejected,noSetup,blockers:[...frequencies].sort((a,b)=>b[1]-a[1])};
};
export default function StockPipelineDiagnostics({result}){
  const [expanded,setExpanded]=useState('INTRADAY');
  const tracks = result?.tracks ?? {};
  const data = useMemo(()=>Object.fromEntries(['INTRADAY','SWING'].map(h=>[h,summarize(tracks[h])])),[result]);
  if(!result) return <section className="spd-panel"><h2>Stock Research Diagnostics</h2><p>Run Search Market to see the backend research funnel, rejection reasons and data quality.</p></section>;
  const universe=result.universe??{},ranking=result.ranking??{};
  const total=Number(universe.totalEligible)||0, scanned=Number(ranking.scanned)||0;
  const coverage=total>0?100*scanned/total:null;
  return <section className="spd-panel" aria-label="Stock research diagnostics">
    <div className="spd-heading"><div><h2>Stock Research Diagnostics</h2><p>Live backend analysis · {result.completedAt?new Date(result.completedAt).toLocaleString():'Search completed'}</p></div><span className="spd-status">{human(result.status??'UNKNOWN')}</span></div>
    <div className="spd-grid">
      <div className="spd-stat"><small>Eligible universe</small><strong>{num(universe.totalEligible)}</strong></div>
      <div className="spd-stat"><small>Ranked symbols scanned</small><strong>{num(ranking.scanned)}</strong></div>
      <div className="spd-stat"><small>Ranking eligible</small><strong>{num(ranking.eligible)}</strong></div>
      <div className="spd-stat"><small>Selected for research</small><strong>{num(universe.selected)}</strong></div>
      <div className="spd-stat"><small>Universe scan coverage</small><strong>{coverage===null?'—':`${coverage.toFixed(2)}%`}</strong></div>
    </div>
    {coverage!==null&&<div className="spd-coverage"><div style={{width:`${Math.min(100,coverage)}%`}}/></div>}
    {coverage!==null&&coverage<5&&<p className="spd-warning">Limited market coverage: only {num(scanned)} of {num(total)} eligible symbols were scanned for ranking. Review the universe sampling strategy if this was not intentional.</p>}
    {list(ranking.warnings).map((warning,i)=><p className="spd-warning" key={i}>{String(warning)}</p>)}
    {list(ranking.providerErrors).map((error,i)=><p className="spd-warning" key={`e${i}`}>Provider: {typeof error==='string'?error:JSON.stringify(error)}</p>)}
    <div className="spd-track-tabs">{['INTRADAY','SWING'].map(h=><button type="button" key={h} className={expanded===h?'active':''} onClick={()=>setExpanded(h)}>{human(h)} · {num(data[h].counts.qualifiedSetups)} qualified</button>)}</div>
    {['INTRADAY','SWING'].filter(h=>h===expanded).map(h=>{const d=data[h],c=d.counts,track=tracks[h];return <div key={h}>
      {!track?<p>No {h.toLowerCase()} track returned by backend.</p>:<>
        <div className="spd-funnel">{[['Universe','universe'],['Hard eligible','hardEligible'],['Opportunity qualified','opportunityQualified'],['Research completed','researchCompleted'],['Directions evaluated','directionQualified'],['Setups built','setupsBuilt'],['Qualified setups','qualifiedSetups']].map(([name,key])=><div key={key}><small>{name}</small><strong>{num(c[key])}</strong></div>)}</div>
        <div className="spd-subheading"><h3>Top rejection reasons</h3><small>{d.rejected.length} discovery rejections · {d.noSetup.length} setup rejections</small></div>
        {d.blockers.length?<div className="spd-reasons">{d.blockers.slice(0,12).map(([reason,count])=><div key={reason}><span>{human(reason)}</span><strong>{count}</strong></div>)}</div>:<p>No rejection reasons reported.</p>}
        {d.rejected.length>0&&<details className="spd-details"><summary>Discovery rejected symbols ({d.rejected.length})</summary><div className="spd-symbols">{d.rejected.map((x,i)=><div key={`${x.symbol}-${i}`}><b>{x.symbol??'Unknown'}</b><span>{x.barCount!=null?`${x.barCount} bars · `:''}{list(x.reasons).map(human).join(', ')||human(x.reason)}</span></div>)}</div></details>}
        {d.noSetup.length>0&&<details className="spd-details"><summary>Setup rejected directions ({d.noSetup.length})</summary><div className="spd-symbols">{d.noSetup.map((x,i)=><div key={`${x.symbol}-${x.direction}-${i}`}><b>{x.symbol??'Unknown'} {x.direction??''}</b><span>{x.strategy?`${human(x.strategy)} · `:''}{list(x.blockers).map(human).join(', ')||human(x.reason)}</span></div>)}</div></details>}
        {list(track.discoveryDiagnostics?.warnings).map((w,i)=><p className="spd-warning" key={i}>{String(w)}</p>)}
      </>}
    </div>})}
    <p className="spd-footnote">Rejection counts represent reasons across evaluated candidates; one candidate can have multiple blockers. Research only—rejected candidates are not approved trades.</p>
  </section>;
}

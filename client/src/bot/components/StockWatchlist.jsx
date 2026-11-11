import {useCallback,useEffect,useState} from 'react';
import {listBotStockWatches,refreshBotStockWatch,closeBotStockWatch,refreshActiveBotStockWatches} from '../services/botApi.js';

const when=x=>x?new Date(x).toLocaleString():'—';
const latestEvent=w=>Array.isArray(w.events)?w.events.at(-1):null;
export default function StockWatchlist({revision=0}){
  const [watches,setWatches]=useState([]),[loading,setLoading]=useState(false);
  const [busyId,setBusyId]=useState(null),[error,setError]=useState(''),[message,setMessage]=useState('');
  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try{const result=await listBotStockWatches();setWatches(Array.isArray(result?.watches)?result.watches:[])}
    catch(e){setError(e.message||'Unable to load watches')}
    finally{setLoading(false)}
  },[]);
  useEffect(()=>{load()},[load,revision]);
  async function refresh(w){setBusyId(w.id);setError('');setMessage('');try{
    await refreshBotStockWatch(w.id);await load();setMessage(`${w.symbol}: completed market candles checked`);
  }catch(e){setError(`${w.symbol}: ${e.message}`)}finally{setBusyId(null)}}
  async function refreshAll(){setBusyId('all');setError('');setMessage('');try{
    const result=await refreshActiveBotStockWatches();await load();
    setMessage(`Checked ${result.checked} active watches; ${result.results.filter(x=>x.error).length} errors. No orders placed.`);
  }catch(e){setError(e.message)}finally{setBusyId(null)}}
  async function close(w){
    const outcome=window.prompt('Record outcome: WIN, LOSS, BREAKEVEN, CANCELLED, or UNKNOWN');
    if(outcome===null)return;
    const normalized=outcome.trim().toUpperCase();
    if(!['WIN','LOSS','BREAKEVEN','CANCELLED','UNKNOWN'].includes(normalized)){setError('Invalid outcome');return}
    const note=window.prompt('Optional note (max 500 characters)','');if(note===null)return;
    if(note.length>500){setError('Note is too long');return}
    setBusyId(w.id);setError('');setMessage('');try{
      await closeBotStockWatch(w.id,{outcome:normalized,note});await load();setMessage(`${w.symbol}: outcome recorded`);
    }catch(e){setError(`${w.symbol}: ${e.message}`)}finally{setBusyId(null)}
  }
  return <section className="as-panel" aria-label="Stock setup watchlist" style={{padding:20,marginTop:20}}>
    <div className="as-section-heading"><h2>Stock Setup Watchlist</h2><button type="button" onClick={load} disabled={loading||!!busyId}>{loading?'Loading…':'Reload watches'}</button><button type="button" onClick={refreshAll} disabled={loading||!!busyId}>Refresh active (max 20)</button></div>
    <p>Saved research setups only. Refresh checks completed Alpaca candles on demand. Price touches are not fills, and outcomes are manually reported.</p>
    {error&&<p role="alert" style={{color:'crimson'}}>{error}</p>}{message&&<p role="status">{message}</p>}
    {!loading&&watches.length===0&&<p>No saved stock watches yet. This panel displays setups saved through the authenticated stock watch API.</p>}
    <div style={{display:'grid',gap:12}}>{watches.map(w=>{
      const event=latestEvent(w),disabled=!!busyId||w.status==='CLOSED';
      return <article key={w.id} style={{border:'1px solid #8885',borderRadius:10,padding:14}}>
        <div style={{display:'flex',gap:12,justifyContent:'space-between',flexWrap:'wrap'}}><strong>{w.symbol} · {w.direction} · {w.horizon}</strong><span>{w.status}</span></div>
        <p>Entry {w.entry} · Stop {w.stop} · Target {w.target}</p>
        <p>Created {when(w.createdAt)} · Last event {event?.type??'None'} {event?.asOf?`(${when(event.asOf)})`:''}</p>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          <button type="button" disabled={disabled} onClick={()=>refresh(w)}>{busyId===w.id?'Working…':'Refresh candles'}</button>
          <button type="button" disabled={disabled} onClick={()=>close(w)}>Record manual outcome</button>
        </div>
      </article>
    })}</div>
  </section>
}

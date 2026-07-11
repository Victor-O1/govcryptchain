'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSocket } from '../../../hooks/useSocket';
import LiveFeed from '../../../components/LiveFeed';
import BlockchainExplorer from '../../../components/BlockchainExplorer';
import { apiFetch, loadIdentity, signBidTx, signBucketTx, genId } from '../../../lib/clientApi';

const idEq = (a,b)=> String(a)===String(b);

export default function CompanyDashboard() {
  const router = useRouter();
  const [user,setUser]   = useState(null);
  const [token,setToken] = useState('');
  const [pk,setPk]       = useState('');
  const [tab,setTab]     = useState('tenders');
  const [tenders,setTenders]   = useState([]);
  const [tMeta,setTMeta]       = useState({ page:1, hasMore:false });
  const [myBids,setMyBids]     = useState([]);
  const [myBuckets,setMyBuckets] = useState([]);
  const [msg,setMsg]           = useState(null);
  const [loading,setLoading]   = useState(false);
  const [bidModal,setBidModal] = useState(null);
  const [bucketModal,setBucketModal] = useState(null);
  const [bForm,setBF]          = useState({ bidAmount:'',proposal:'',deliveryDays:'' });
  const [workItems,setWI]      = useState([{task:'',cost:'',duration:''}]);

  useEffect(()=>{
    const { user:u, token:t, pk:p } = loadIdentity();
    if (!u || u.role!=='company'){ router.push('/auth'); return; }
    setToken(t); setPk(p);
    // always pull the live PoA score from the server (source of truth)
    apiFetch('/api/auth/me',{ token:t }).then(d=>{ if(d.user){ setUser(d.user); localStorage.setItem('govchain_user',JSON.stringify(d.user)); } else setUser(u); }).catch(()=>setUser(u));
    fetchTenders(t,1);
  },[]);

  const { connected,events,mode } = useSocket(user?.role,user?.id,token);
  useEffect(()=>{
    if (!events.length||!token) return;
    const ev=events[0];
    if (['TENDER_PUBLISHED','TENDER_CLOSED','CONTRACT_AWARDED','BID_STATUS_UPDATE','FUND_DECISION'].includes(ev.type)){
      fetchTenders(token,1); fetchMyBids(token);
      if (ev.type==='FUND_DECISION'){ fetchMyBuckets(token); refreshMe(); }
      if (ev.type==='CONTRACT_AWARDED') refreshMe();
    }
  },[events]);

  const refreshMe = ()=> apiFetch('/api/auth/me',{ token }).then(d=>{ if(d.user){ setUser(d.user); localStorage.setItem('govchain_user',JSON.stringify(d.user)); }});
  const fetchTenders = async (t,page=1)=>{
    const d = await apiFetch(`/api/tenders?page=${page}&limit=10`,{ token:t });
    setTenders(prev => page===1 ? (d.tenders||[]) : [...prev,...(d.tenders||[])]);
    if (d.meta) setTMeta(d.meta);
  };
  const fetchMyBids    = t => apiFetch('/api/bids?limit=50',{ token:t }).then(d=>setMyBids(d.bids||[]));
  const fetchMyBuckets = t => apiFetch('/api/workbuckets?limit=50',{ token:t }).then(d=>setMyBuckets(d.buckets||[]));

  async function submitBid(tenderId){
    if (!pk) { setMsg({type:'error',text:'Private key not loaded — cannot sign. Re-login and restore your key.'}); return; }
    setLoading(true);
    try {
      const bidId = genId('BID');
      const bidAmount = parseFloat(bForm.bidAmount);
      const deliveryDays = parseInt(bForm.deliveryDays);
      const tx = signBidTx({ address:user.address, pk, bidId, tenderId, bidAmount, deliveryDays });
      const res = await apiFetch('/api/bids',{ method:'POST', token, body:{ tenderId, bidAmount, proposal:bForm.proposal, deliveryDays, tx } });
      if (res.error){ setMsg({type:'error',text:res.error}); return; }
      setMsg({type:'success',text:`Bid submitted! Block #${res.blockchainRecord.blockIndex} mined. Tx: ${res.blockchainRecord.txHash?.slice(0,20)}…`});
      setBidModal(null); setBF({bidAmount:'',proposal:'',deliveryDays:''}); fetchMyBids(token);
    } catch(e){ setMsg({type:'error',text:e.message}); }
    finally { setLoading(false); }
  }

  async function createBucket(tenderId){
    if (!pk) { setMsg({type:'error',text:'Private key not loaded — cannot sign.'}); return; }
    setLoading(true);
    try {
      const items = workItems.map(i=>({ ...i, cost:parseFloat(i.cost) }));
      const totalFundsRequested = items.reduce((s,i)=>s+(i.cost||0),0);
      const bucketId = genId('WB');
      const tx = signBucketTx({ address:user.address, pk, bucketId, tenderId, totalFundsRequested, itemCount:items.length });
      const res = await apiFetch('/api/workbuckets',{ method:'POST', token, body:{ tenderId, workItems:items, tx } });
      if (res.error){ setMsg({type:'error',text:res.error}); return; }
      setMsg({type:'success',text:`Work bucket submitted! Block #${res.blockchainRecord.blockIndex} mined.`});
      setBucketModal(null); fetchMyBuckets(token);
    } catch(e){ setMsg({type:'error',text:e.message}); }
    finally { setLoading(false); }
  }

  if (!user) return null;

  const awardedTenders = tenders.filter(t=>t.awardedTo && idEq(t.awardedTo._id||t.awardedTo.id, user.id));
  const cred = user.poaCredential || {};
  const TABS = [['tenders','📋 Open Tenders'],['mybids','📤 My Bids'],['workbuckets','🗂 Work Buckets'],['blockchain','⛓ Blockchain'],['identity','🔐 My Identity']];

  return (
    <div>
      <div className="gh">
        <div className="gh-top">
          <div className="gh-emblem">🏢</div>
          <div className="gh-title"><h1>GovChain — Company Portal</h1><p>Bid on government tenders · Blockchain-verified · Real-time notifications</p></div>
          <div style={{ marginLeft:'auto',textAlign:'right' }}>
            <div style={{ color:'white',fontSize:13,fontWeight:600 }}>{user.name}</div>
            <div style={{ color:'rgba(255,255,255,.6)',fontSize:11 }}>PoA {cred.reputationScore ?? 60} · {cred.level ?? 'SILVER'}</div>
            <div style={{ color:'rgba(0,212,255,.8)',fontSize:10,fontFamily:'monospace',marginTop:2 }}>{user.address?.slice(0,18)}…</div>
          </div>
        </div>
        <nav className="gh-nav">
          {TABS.map(([k,l])=><button key={k} className={tab===k?'active':''} onClick={()=>{ setTab(k); if(k==='mybids')fetchMyBids(token); if(k==='workbuckets')fetchMyBuckets(token); if(k==='identity')refreshMe(); }}>{l}</button>)}
          <button onClick={()=>{ localStorage.clear(); router.push('/auth'); }} style={{ marginLeft:'auto',color:'rgba(255,100,100,.8)' }}>Sign Out</button>
        </nav>
      </div>
      <div className="tricolor"/>

      <div className="page">
        {msg&&<div className={`alert alert-${msg.type}`}>{msg.text} <button onClick={()=>setMsg(null)} style={{ float:'right',background:'none',border:'none',cursor:'pointer',fontWeight:700 }}>×</button></div>}

        {tab==='tenders'&&<>
          <div className="sec-hdr"><h2>Open Government Tenders</h2><p>Submit bids — Ed25519 signed in your browser and recorded on blockchain</p></div>
          <div className="stats">
            <div className="stat"><div className="n">{tenders.filter(t=>t.status==='OPEN'||t.status==='UNDER_REVIEW').length}</div><div className="l">Open Tenders</div></div>
            <div className="stat or"><div className="n">{cred.reputationScore ?? 60}</div><div className="l">PoA Score · {cred.level ?? 'SILVER'}</div></div>
            <div className="stat gr"><div className="n">{awardedTenders.length}</div><div className="l">Contracts Won</div></div>
          </div>
          {tenders.filter(t=>t.status==='OPEN'||t.status==='UNDER_REVIEW').map(t=>(
            <div key={t._id} className="card">
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start' }}>
                <div style={{ flex:1 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:6 }}>
                    <span style={{ fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:16,color:'#003087' }}>{t.title}</span>
                    <span className={`badge b-${t.status?.toLowerCase().replace('_','-')}`}>{t.status?.replace('_',' ')}</span>
                  </div>
                  <div style={{ fontSize:12,color:'#5A6A8A',marginBottom:6 }}>ID: {t.tenderId} · Dept: {t.department} · Type: {t.workType}</div>
                  <div style={{ fontSize:13,marginBottom:8 }}>{t.description}</div>
                  <div style={{ fontWeight:700,color:'#003087',fontSize:15 }}>Max Fund: ₹{t.maxFund?.toLocaleString('en-IN')}</div>
                  {t.deadline&&<div style={{ fontSize:12,color:'#5A6A8A',marginTop:4 }}>Deadline: {new Date(t.deadline).toLocaleDateString('en-IN')}</div>}
                </div>
                <button className="btn btn-orange" onClick={()=>setBidModal(t)}>Submit Bid</button>
              </div>
              {t.blockchainTx&&<div className="cpanel">
                <div style={{ display:'flex',gap:8,flexWrap:'wrap',marginBottom:6 }}>
                  <span className="ctag">⛓ Block #{t.blockchainTx.blockIndex}</span><span className="ctag">✍️ Ed25519</span><span className="ctag">🔑 Curve25519</span>
                </div>
                <div className="cl">TENDER TX HASH (BLAKE3)</div><div className="cv b">{t.blockchainTx.txHash}</div>
              </div>}
            </div>
          ))}
          {tenders.filter(t=>t.status==='OPEN'||t.status==='UNDER_REVIEW').length===0&&<div className="alert alert-info">No open tenders at this time.</div>}
          {tMeta.hasMore&&<button className="btn btn-grey" style={{ display:'block',margin:'0 auto' }} onClick={()=>fetchTenders(token,tMeta.page+1)}>Load More Tenders</button>}
        </>}

        {tab==='mybids'&&<>
          <div className="sec-hdr"><h2>My Submitted Bids</h2><p>All bids signed with your Ed25519 private key and verified on-chain</p></div>
          {myBids.length===0&&<div className="alert alert-info">You have not submitted any bids yet.</div>}
          {myBids.map(b=>(
            <div key={b._id} className="card">
              <div style={{ display:'flex',justifyContent:'space-between' }}>
                <div>
                  <div style={{ fontWeight:700,color:'#003087',marginBottom:4 }}>{b.bidId}</div>
                  <div style={{ fontSize:13,marginBottom:4 }}>Tender: {b.tenderId} · Amount: <strong>₹{b.bidAmount?.toLocaleString('en-IN')}</strong> · Delivery: {b.deliveryDays}d</div>
                  <div style={{ fontSize:13,color:'#5A6A8A' }}>{b.proposal}</div>
                </div>
                <span className={`badge b-${b.status?.toLowerCase()}`}>{b.status}</span>
              </div>
              <div className="cpanel">
                <div style={{ display:'flex',gap:8,marginBottom:6 }}><span className="ctag">✍️ Ed25519</span><span className="ctag">⛓ BLAKE3</span><span className="ctag">🏆 PoA @ bid: {b.poaSnapshot?.reputationScore} ({b.poaSnapshot?.level})</span></div>
                <div className="cl">TX HASH</div><div className="cv">{b.blockchainTx?.txHash}</div>
                <div className="cl">SIGNATURE (Ed25519)</div><div className="cv">{b.blockchainTx?.signature?.slice(0,52)}…</div>
              </div>
            </div>
          ))}
        </>}

        {tab==='workbuckets'&&<>
          <div className="sec-hdr"><h2>Work Buckets</h2><p>Create work buckets for awarded projects and request funds (capped at the awarded amount)</p></div>
          {awardedTenders.length>0&&(
            <div className="alert alert-success">
              You have been awarded {awardedTenders.length} contract(s).{' '}
              {awardedTenders.map(t=><button key={t._id} className="btn btn-green btn-sm" style={{ marginLeft:8 }} onClick={()=>{ setBucketModal(t); setWI([{task:'',cost:'',duration:''}]); }}>Create Work Bucket for {t.tenderId}</button>)}
            </div>
          )}
          {myBuckets.length===0&&<div className="alert alert-info">No work buckets submitted yet.</div>}
          {myBuckets.map(b=>(
            <div key={b._id} className="card">
              <div style={{ display:'flex',justifyContent:'space-between' }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:700,color:'#003087',fontSize:15,marginBottom:4 }}>{b.bucketId}</div>
                  <div style={{ fontSize:12,color:'#5A6A8A',marginBottom:8 }}>Tender: {b.tenderId} · Total: <strong>₹{b.totalFundsRequested?.toLocaleString('en-IN')}</strong></div>
                  <table className="gtable" style={{ fontSize:12 }}>
                    <thead><tr><th>Task</th><th>Cost (₹)</th><th>Duration</th></tr></thead>
                    <tbody>{b.workItems?.map((item,i)=><tr key={i}><td>{item.task}</td><td>{item.cost?.toLocaleString('en-IN')}</td><td>{item.duration}</td></tr>)}</tbody>
                  </table>
                </div>
                <div style={{ textAlign:'right',marginLeft:16 }}>
                  <span className={`badge b-${b.status?.toLowerCase()}`}>{b.status}</span>
                  {b.govResponse&&<div style={{ fontSize:12,color:'#5A6A8A',marginTop:6,maxWidth:180 }}>{b.govResponse}</div>}
                </div>
              </div>
              <div className="cpanel">
                <div style={{ display:'flex',gap:8,marginBottom:6 }}><span className="ctag">✍️ Ed25519</span><span className="ctag">⛓ On-Chain</span></div>
                <div className="cl">TX HASH</div><div className="cv">{b.blockchainTx?.txHash}</div>
              </div>
            </div>
          ))}
        </>}

        {tab==='blockchain'&&<>
          <div className="sec-hdr"><h2>Blockchain Explorer & Security</h2><p>Chain explorer · Attack simulator · Merkle audit · Bloom filter</p></div>
          <BlockchainExplorer token={token}/>
        </>}

        {tab==='identity'&&<>
          <div className="sec-hdr"><h2>Cryptographic Identity & Live PoA</h2></div>
          <div className="card">
            <div className="cpanel">
              <div className="cl">ALGORITHM</div><div className="cv b">Curve25519 / Ed25519</div>
              <div className="cl">PUBLIC KEY</div><div className="cv">{user.publicKey}</div>
              <div className="cl">WALLET ADDRESS (BLAKE3)</div><div className="cv b">{user.address}</div>
              <div className="cl">PROOF-OF-AUTHORITY SCORE (live from DB) · TIER {cred.level ?? 'SILVER'}</div>
              <div style={{ display:'flex',alignItems:'center',gap:12,marginBottom:12,marginTop:4 }}>
                <div style={{ flex:1,height:10,background:'#1a2a5e',borderRadius:5 }}>
                  <div style={{ width:`${cred.reputationScore ?? 60}%`,height:'100%',background:'#00D4FF',borderRadius:5 }}/>
                </div>
                <span style={{ color:'#00D4FF',fontFamily:'monospace',fontWeight:700 }}>{cred.reputationScore ?? 60}/100</span>
              </div>
              <div className="cl">TRACK RECORD</div>
              <div className="cv">✔ {cred.approvedCount ?? 0} approvals · ✖ {cred.rejectedCount ?? 0} rejections · 🏆 {cred.contractsWon ?? 0} contracts won · ₹{(cred.totalFundsReceived ?? 0).toLocaleString('en-IN')} received</div>
              <div className="cl">PoA CREDENTIAL HASH (BLAKE3 of your credential state)</div><div className="cv">{cred.credentialHash || 'Not yet issued'}</div>
              <div className="cl">PoA STATUS</div>
              <div className="cv" style={{ color:cred.isVerified?'#00FF88':'#FF9933' }}>{cred.isVerified?'✓ Government Verified (earned by track record)':'⏳ Not yet verified — reach GOLD (75+) with 3+ approvals'}</div>
            </div>
          </div>
          {cred.history?.length>0&&<div className="card">
            <div style={{ fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:15,color:'#003087',marginBottom:10 }}>Reputation History</div>
            <table className="gtable" style={{ fontSize:12 }}>
              <thead><tr><th>When</th><th>Event</th><th>Change</th><th>New Score</th><th>Note</th></tr></thead>
              <tbody>{[...cred.history].reverse().map((h,i)=>(
                <tr key={i}><td>{new Date(h.at).toLocaleString('en-IN',{hour12:false})}</td><td>{h.outcome}</td>
                  <td style={{ color:h.delta>=0?'#138808':'#CC0000',fontWeight:700 }}>{h.delta>=0?'+':''}{h.delta}</td>
                  <td>{h.newScore}</td><td style={{ fontSize:11,color:'#5A6A8A' }}>{h.note}</td></tr>
              ))}</tbody>
            </table>
          </div>}
        </>}
      </div>

      {/* BID MODAL */}
      {bidModal&&<div className="overlay" onClick={()=>setBidModal(null)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <h3>📤 Submit Bid — {bidModal.title}</h3>
          <div className="alert alert-info" style={{ marginBottom:16 }}>Max Fund: ₹{bidModal.maxFund?.toLocaleString('en-IN')}</div>
          <div className="gform">
            <label>Bid Amount (₹)</label><input type="number" value={bForm.bidAmount} onChange={e=>setBF(f=>({...f,bidAmount:e.target.value}))} placeholder="Enter your bid amount"/>
            <label>Technical Proposal</label><textarea rows={4} value={bForm.proposal} onChange={e=>setBF(f=>({...f,proposal:e.target.value}))} placeholder="Describe your approach, experience, and methodology…"/>
            <label>Delivery Timeline (days)</label><input type="number" value={bForm.deliveryDays} onChange={e=>setBF(f=>({...f,deliveryDays:e.target.value}))} placeholder="e.g. 180"/>
            <div className="cpanel" style={{ marginBottom:14 }}>
              <div className="cl">SIGNING</div><div className="cv b">Signed in YOUR browser with Ed25519 — private key never leaves your device</div>
              <div className="cl">PoA ATTACHED</div><div className="cv">Score: {cred.reputationScore ?? 60}/100 ({cred.level ?? 'SILVER'}) will be snapshotted onto this bid</div>
            </div>
            <div style={{ display:'flex',gap:12 }}>
              <button className="btn btn-orange" onClick={()=>submitBid(bidModal.tenderId)} disabled={loading}>{loading?'Signing & Mining…':'Sign & Submit Bid'}</button>
              <button className="btn btn-grey" onClick={()=>setBidModal(null)}>Cancel</button>
            </div>
          </div>
        </div>
      </div>}

      {/* WORK BUCKET MODAL */}
      {bucketModal&&<div className="overlay" onClick={()=>setBucketModal(null)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <h3>🗂 Create Work Bucket — {bucketModal.tenderId}</h3>
          <div className="alert alert-info" style={{ marginBottom:12 }}>Requests are capped at the awarded amount: ₹{(bucketModal.awardedAmount??bucketModal.maxFund)?.toLocaleString('en-IN')}</div>
          <div className="gform">
            {workItems.map((item,i)=>(
              <div key={i} style={{ background:'#F8FAFF',border:'1px solid #C5D0E8',borderRadius:2,padding:12,marginBottom:10 }}>
                <div style={{ fontWeight:600,fontSize:13,marginBottom:8,color:'#003087' }}>Work Item #{i+1}</div>
                <label>Task Description</label>
                <input value={item.task} onChange={e=>{ const w=[...workItems];w[i].task=e.target.value;setWI(w); }} placeholder="e.g. Foundation work, Road construction…"/>
                <div className="g2">
                  <div><label>Cost (₹)</label><input type="number" value={item.cost} onChange={e=>{ const w=[...workItems];w[i].cost=e.target.value;setWI(w); }} placeholder="Amount"/></div>
                  <div><label>Duration</label><input value={item.duration} onChange={e=>{ const w=[...workItems];w[i].duration=e.target.value;setWI(w); }} placeholder="e.g. 30 days"/></div>
                </div>
              </div>
            ))}
            <button className="btn btn-grey btn-sm" style={{ marginBottom:12 }} onClick={()=>setWI([...workItems,{task:'',cost:'',duration:''}])}>+ Add Work Item</button>
            <div style={{ fontWeight:700,color:'#003087',marginBottom:12 }}>Total: ₹{workItems.reduce((s,i)=>s+(parseFloat(i.cost)||0),0).toLocaleString('en-IN')}</div>
            <div style={{ display:'flex',gap:12 }}>
              <button className="btn btn-navy" onClick={()=>createBucket(bucketModal.tenderId)} disabled={loading}>{loading?'Signing & Mining…':'Submit Work Bucket'}</button>
              <button className="btn btn-grey" onClick={()=>setBucketModal(null)}>Cancel</button>
            </div>
          </div>
        </div>
      </div>}

      <footer className="gov-footer"><strong>GovChain — Company Portal</strong><br/>BLAKE3 · Ed25519 · Curve25519 · ChaCha20-Poly1305 · PoW · MongoDB Atlas</footer>
      <LiveFeed connected={connected} events={events} mode={mode}/>
    </div>
  );
}

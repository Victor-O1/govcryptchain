'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSocket } from '../../../hooks/useSocket';
import LiveFeed from '../../../components/LiveFeed';
import BlockchainExplorer from '../../../components/BlockchainExplorer';
import { apiFetch, loadIdentity, signTenderTx, signAwardTx, signFundTx, genId } from '../../../lib/clientApi';

export default function GovDashboard() {
  const router = useRouter();
  const [user,setUser]   = useState(null);
  const [token,setToken] = useState('');
  const [pk,setPk]       = useState('');
  const [tab,setTab]     = useState('tenders');
  const [tenders,setTenders]   = useState([]);
  const [tMeta,setTMeta]       = useState({ page:1, totalPages:1, hasMore:false });
  const [bids,setBids]         = useState([]);
  const [buckets,setBuckets]   = useState([]);
  const [bMeta,setBMeta]       = useState({ page:1, totalPages:1, hasMore:false });
  const [msg,setMsg]           = useState(null);
  const [loading,setLoading]   = useState(false);
  const [showNewTender,setSNT] = useState(false);
  const [showBidModal,setSBM]  = useState(null);
  const [showFundModal,setSFM] = useState(null);
  const [bidSort,setBidSort]   = useState({ by:'bidAmount',order:'asc' });
  const [tForm,setTF]          = useState({ title:'',description:'',department:'',workType:'',maxFund:'',deadline:'',sensitiveDetails:'' });

  useEffect(()=>{
    const { user:u, token:t, pk:p } = loadIdentity();
    if (!u || u.role!=='government'){ router.push('/auth'); return; }
    setUser(u); setToken(t); setPk(p);
    // prefill department + keep it locked to the account's department
    setTF(f=>({ ...f, department:u.department||'' }));
    fetchTenders(t,1);
  },[]);

  const { connected,events,mode } = useSocket(user?.role,user?.id,token);
  useEffect(()=>{
    if (!events.length||!token) return;
    const ev=events[0];
    if (['BID_SUBMITTED','WORK_BUCKET_CREATED','TENDER_AWARDED','FUND_DECISION_PUBLIC'].includes(ev.type)){
      fetchTenders(token,1);
      if (showBidModal) fetchBids(showBidModal,token);
      if (tab==='workbuckets') fetchBuckets(token,1);
    }
  },[events]);

  const fetchTenders = async (t,page=1)=>{
    const d = await apiFetch(`/api/tenders?page=${page}&limit=10`,{ token:t });
    setTenders(prev => page===1 ? (d.tenders||[]) : [...prev,...(d.tenders||[])]);
    if (d.meta) setTMeta(d.meta);
  };
  const fetchBids = (tid,t,s=bidSort)=> apiFetch(`/api/bids?tenderId=${tid}&sortBy=${s.by}&order=${s.order}&limit=50`,{ token:t }).then(d=>setBids(d.bids||[]));
  const fetchBuckets = async (t,page=1)=>{
    const d = await apiFetch(`/api/workbuckets?page=${page}&limit=10`,{ token:t });
    setBuckets(prev => page===1 ? (d.buckets||[]) : [...prev,...(d.buckets||[])]);
    if (d.meta) setBMeta(d.meta);
  };

  async function createTender(){
    if (!pk) { setMsg({type:'error',text:'Private key not loaded — cannot sign. Re-login and restore your key.'}); return; }
    setLoading(true);
    try {
      const tenderId = genId('TND');
      const maxFund  = parseFloat(tForm.maxFund);
      const tx = signTenderTx({ address:user.address, pk, tenderId, title:tForm.title, department:tForm.department, maxFund });
      const res = await apiFetch('/api/tenders',{ method:'POST', token, body:{ ...tForm, maxFund, tx } });
      if (res.error){ setMsg({type:'error',text:res.error}); return; }
      setMsg({type:'success',text:`Tender published! Block #${res.blockchainRecord.blockIndex} mined (${res.blockchainRecord.powAttempts} PoW attempts)`});
      setSNT(false); setTF({title:'',description:'',department:user.department||'',workType:'',maxFund:'',deadline:'',sensitiveDetails:''});
      fetchTenders(token,1);
    } catch(e){ setMsg({type:'error',text:e.message}); }
    finally { setLoading(false); }
  }

  async function awardBid(bid){
    if (!confirm('Award contract to this company?')) return;
    if (!pk) { setMsg({type:'error',text:'Private key not loaded — cannot sign.'}); return; }
    setLoading(true);
    try {
      const tx = signAwardTx({ address:user.address, pk, tenderId:bid.tenderId, bidId:bid.bidId, awardedAmount:bid.bidAmount, companyAddress:bid.company?.address });
      const res = await apiFetch(`/api/bids/${bid.bidId}/award`,{ method:'POST', token, body:{ tx } });
      if (res.error){ setMsg({type:'error',text:res.error}); return; }
      setMsg({type:'success',text:`Contract awarded! Block #${res.blockchainRecord.blockIndex} mined.`});
      setSBM(null); fetchTenders(token,1);
    } catch(e){ setMsg({type:'error',text:e.message}); }
    finally { setLoading(false); }
  }

  async function decideFund(bucket,decision,govResponse){
    if (!pk) { setMsg({type:'error',text:'Private key not loaded — cannot sign.'}); return; }
    setLoading(true);
    try {
      const tx = signFundTx({ address:user.address, pk, decision, bucketId:bucket.bucketId, totalFundsRequested:bucket.totalFundsRequested, companyAddress:bucket.company?.address });
      const res = await apiFetch(`/api/workbuckets/${bucket.bucketId}/fund`,{ method:'POST', token, body:{ decision, govResponse, tx } });
      if (res.error){ setMsg({type:'error',text:res.error}); return; }
      setMsg({type:'success',text:`Funds ${decision.toLowerCase()}! Block #${res.blockchainRecord.blockIndex} mined. Company reputation is now ${res.poa?.reputationScore} (${res.poa?.level}).`});
      setSFM(null); fetchBuckets(token,1);
    } catch(e){ setMsg({type:'error',text:e.message}); }
    finally { setLoading(false); }
  }

  async function closeTender(tenderId){
    if (!confirm('Close this tender? It will stop accepting bids.')) return;
    const res = await apiFetch(`/api/tenders/${tenderId}/close`,{ method:'POST', token });
    if (res.error){ setMsg({type:'error',text:res.error}); return; }
    setMsg({type:'success',text:'Tender closed.'}); fetchTenders(token,1);
  }

  if (!user) return null;

  const TABS = [['tenders','📋 Tenders'],['bids_review','📥 Bid Review'],['workbuckets','🗂 Work Buckets'],['blockchain','⛓ Blockchain'],['crypto','🔐 Crypto Info']];

  return (
    <div>
      <div className="gh">
        <div className="gh-top">
          <div className="gh-emblem">🏛️</div>
          <div className="gh-title"><h1>Government of India — GovChain Tender Management System</h1><p>Blockchain-powered · Transparent · Immutable · Real-time</p></div>
          <div style={{ marginLeft:'auto',textAlign:'right' }}>
            <div style={{ color:'white',fontSize:13,fontWeight:600 }}>{user.name}</div>
            <div style={{ color:'rgba(255,255,255,.6)',fontSize:11 }}>{user.department}</div>
            <div style={{ color:'rgba(0,212,255,.8)',fontSize:10,fontFamily:'monospace',marginTop:2 }}>{user.address?.slice(0,18)}…</div>
          </div>
        </div>
        <nav className="gh-nav">
          {TABS.map(([k,l])=><button key={k} className={tab===k?'active':''} onClick={()=>{ setTab(k); if(k==='workbuckets')fetchBuckets(token,1); }}>{l}</button>)}
          <button onClick={()=>{ localStorage.clear(); router.push('/auth'); }} style={{ marginLeft:'auto',color:'rgba(255,100,100,.8)' }}>Sign Out</button>
        </nav>
      </div>
      <div className="tricolor"/>

      <div className="page">
        {msg&&<div className={`alert alert-${msg.type}`}>{msg.text} <button onClick={()=>setMsg(null)} style={{ float:'right',background:'none',border:'none',cursor:'pointer',fontWeight:700 }}>×</button></div>}

        {/* TENDERS */}
        {tab==='tenders'&&<>
          <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20 }}>
            <div className="sec-hdr" style={{ marginBottom:0 }}><h2>Active Tenders</h2><p>Issued on the blockchain — Ed25519 signed · PoW mined</p></div>
            <button className="btn btn-orange" onClick={()=>setSNT(true)}>+ Issue New Tender</button>
          </div>
          <div className="stats">
            <div className="stat"><div className="n">{tenders.length}</div><div className="l">Loaded Tenders</div></div>
            <div className="stat or"><div className="n">{tenders.filter(t=>t.status==='OPEN'||t.status==='UNDER_REVIEW').length}</div><div className="l">Open / Reviewing</div></div>
            <div className="stat gr"><div className="n">{tenders.filter(t=>t.status==='AWARDED').length}</div><div className="l">Awarded</div></div>
            <div className="stat"><div className="n">₹{(tenders.reduce((s,t)=>s+(t.maxFund||0),0)/1e7).toFixed(1)}Cr</div><div className="l">Loaded Budget</div></div>
          </div>
          {tenders.map(t=>(
            <div key={t._id} className="card">
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start' }}>
                <div style={{ flex:1 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:6 }}>
                    <span style={{ fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:16,color:'#003087' }}>{t.title}</span>
                    <span className={`badge b-${t.status?.toLowerCase().replace('_','-')}`}>{t.status?.replace('_',' ')}</span>
                  </div>
                  <div style={{ fontSize:12,color:'#5A6A8A',marginBottom:6 }}><strong>ID:</strong> {t.tenderId} · <strong>Dept:</strong> {t.department} · <strong>Type:</strong> {t.workType}</div>
                  <div style={{ fontSize:13,marginBottom:8 }}>{t.description}</div>
                  <div style={{ fontSize:14,fontWeight:700,color:'#003087' }}>Max Fund: ₹{t.maxFund?.toLocaleString('en-IN')}</div>
                  {t.deadline&&<div style={{ fontSize:12,color:'#5A6A8A',marginTop:4 }}>Deadline: {new Date(t.deadline).toLocaleDateString('en-IN')}</div>}
                  {t.awardedTo&&<div style={{ fontSize:12,color:'#138808',marginTop:4 }}>Awarded to: <strong>{t.awardedTo.name}</strong> · ₹{t.awardedAmount?.toLocaleString('en-IN')}</div>}
                </div>
                <div style={{ display:'flex',flexDirection:'column',gap:6 }}>
                  {(t.status==='OPEN'||t.status==='UNDER_REVIEW')&&<button className="btn btn-navy btn-sm" onClick={()=>{ setSBM(t.tenderId); fetchBids(t.tenderId,token); }}>View Bids</button>}
                  {(t.status==='OPEN'||t.status==='UNDER_REVIEW')&&<button className="btn btn-grey btn-sm" onClick={()=>closeTender(t.tenderId)}>Close</button>}
                </div>
              </div>
              {t.blockchainTx&&<div className="cpanel">
                <div style={{ display:'flex',gap:8,flexWrap:'wrap',marginBottom:8 }}>
                  {['BLAKE3','Ed25519','Curve25519','ChaCha20','PoW Block #'+t.blockchainTx.blockIndex].map(a=><span key={a} className="ctag">⛓ {a}</span>)}
                </div>
                <div className="cl">TX HASH (BLAKE3)</div><div className="cv">{t.blockchainTx.txHash}</div>
                <div className="cl">SIGNATURE (Ed25519)</div><div className="cv">{t.blockchainTx.signature?.slice(0,48)}…</div>
                {t.decryptedDetails&&<><div className="cl" style={{ marginTop:6 }}>🔓 DECRYPTED SENSITIVE DETAILS (ChaCha20-Poly1305 · your department only)</div>
                  <div className="cv" style={{ color:'#FF9933',background:'rgba(255,153,0,.06)',padding:8,borderRadius:3,border:'1px solid rgba(255,153,0,.2)' }}>{t.decryptedDetails}</div></>}
              </div>}
            </div>
          ))}
          {tMeta.hasMore&&<button className="btn btn-grey" style={{ display:'block',margin:'0 auto' }} onClick={()=>fetchTenders(token,tMeta.page+1)}>Load More Tenders</button>}
        </>}

        {/* BIDS */}
        {tab==='bids_review'&&<>
          <div className="sec-hdr"><h2>Bid Review Panel</h2><p>Sort by fund amount or Proof-of-Authority reputation score</p></div>
          <div style={{ display:'flex',gap:12,alignItems:'center',marginBottom:16,background:'white',padding:16,border:'1px solid #C5D0E8',borderRadius:2,flexWrap:'wrap' }}>
            <strong style={{ fontSize:13 }}>Select Tender:</strong>
            <select style={{ padding:'6px 12px',border:'1px solid #C5D0E8',borderRadius:2,fontSize:13 }}
              onChange={e=>{ if(e.target.value){ setSBM(e.target.value); fetchBids(e.target.value,token); }}}>
              <option value="">-- Choose Tender --</option>
              {tenders.map(t=><option key={t._id} value={t.tenderId}>{t.tenderId} — {t.title}</option>)}
            </select>
            {showBidModal&&<>
              <strong style={{ fontSize:13 }}>Sort by:</strong>
              <select style={{ padding:'6px 12px',border:'1px solid #C5D0E8',borderRadius:2,fontSize:13 }} value={bidSort.by}
                onChange={e=>{ const s={...bidSort,by:e.target.value}; setBidSort(s); fetchBids(showBidModal,token,s); }}>
                <option value="bidAmount">Fund Amount</option>
                <option value="reputationScore">PoA Score</option>
              </select>
              <select style={{ padding:'6px 12px',border:'1px solid #C5D0E8',borderRadius:2,fontSize:13 }} value={bidSort.order}
                onChange={e=>{ const s={...bidSort,order:e.target.value}; setBidSort(s); fetchBids(showBidModal,token,s); }}>
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select>
            </>}
          </div>
          {bids.length>0&&<div style={{ overflowX:'auto' }}><table className="gtable">
            <thead><tr><th>Bid ID</th><th>Company</th><th>Amount</th><th>PoA Score</th><th>Tier</th><th>Verified</th><th>Delivery</th><th>Status</th><th>TX Hash</th><th>Action</th></tr></thead>
            <tbody>{bids.map(b=>(
              <tr key={b._id}>
                <td><code style={{ fontSize:11 }}>{b.bidId}</code></td>
                <td><div style={{ fontWeight:600 }}>{b.company?.name}</div><div style={{ fontSize:10,color:'#5A6A8A',fontFamily:'monospace' }}>{b.company?.address?.slice(0,16)}…</div></td>
                <td><strong>₹{b.bidAmount?.toLocaleString('en-IN')}</strong></td>
                <td>
                  <div style={{ display:'flex',alignItems:'center',gap:6 }}>
                    <div style={{ width:50,height:6,background:'#E8F0FF',borderRadius:3 }}>
                      <div style={{ width:`${b.company?.poaCredential?.reputationScore??b.poaSnapshot?.reputationScore??60}%`,height:'100%',background:'#003087',borderRadius:3 }}/>
                    </div>
                    <span style={{ fontSize:12 }}>{b.company?.poaCredential?.reputationScore??b.poaSnapshot?.reputationScore??60}/100</span>
                  </div>
                </td>
                <td><span className="ctag">{b.company?.poaCredential?.level??b.poaSnapshot?.level??'SILVER'}</span></td>
                <td>{(b.company?.poaCredential?.isVerified||b.poaSnapshot?.isVerified)?<span className="badge b-selected">✓ Yes</span>:<span className="badge b-review">Pending</span>}</td>
                <td>{b.deliveryDays}d</td>
                <td><span className={`badge b-${b.status?.toLowerCase()}`}>{b.status}</span></td>
                <td><span className="txhash">{b.blockchainTx?.txHash?.slice(0,14)}…</span></td>
                <td>{b.status==='SUBMITTED'&&<button className="btn btn-green btn-sm" onClick={()=>awardBid(b)} disabled={loading}>Award</button>}</td>
              </tr>
            ))}</tbody>
          </table></div>}
          {showBidModal&&bids.length===0&&<div className="alert alert-info">No bids for this tender yet.</div>}
        </>}

        {/* WORK BUCKETS */}
        {tab==='workbuckets'&&<>
          <div className="sec-hdr"><h2>Work Bucket Fund Allocation</h2><p>Review and approve/reject fund requests from awarded companies</p></div>
          {buckets.length===0&&<div className="alert alert-info">No work buckets submitted yet.</div>}
          {buckets.map(b=>(
            <div key={b._id} className="card">
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start' }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:16,color:'#003087',marginBottom:6 }}>Work Bucket: {b.bucketId}</div>
                  <div style={{ fontSize:12,color:'#5A6A8A',marginBottom:8 }}>Tender: <strong>{b.tenderId}</strong> · Company: <strong>{b.company?.name}</strong></div>
                  <div style={{ overflowX:'auto',marginBottom:10 }}>
                    <table className="gtable" style={{ fontSize:12 }}>
                      <thead><tr><th>Task</th><th>Cost (₹)</th><th>Duration</th></tr></thead>
                      <tbody>{b.workItems?.map((item,i)=><tr key={i}><td>{item.task}</td><td>{item.cost?.toLocaleString('en-IN')}</td><td>{item.duration}</td></tr>)}</tbody>
                    </table>
                  </div>
                  <div style={{ fontWeight:700,color:'#003087' }}>Total Requested: ₹{b.totalFundsRequested?.toLocaleString('en-IN')}</div>
                </div>
                <div style={{ textAlign:'right',marginLeft:16 }}>
                  <span className={`badge b-${b.status?.toLowerCase()}`} style={{ display:'block',marginBottom:8 }}>{b.status}</span>
                  {b.status==='PENDING'&&<button className="btn btn-navy btn-sm" onClick={()=>setSFM(b)}>Allocate Funds</button>}
                  {b.govResponse&&<div style={{ fontSize:12,color:'#5A6A8A',marginTop:6,maxWidth:180 }}>{b.govResponse}</div>}
                </div>
              </div>
              <div className="cpanel">
                <div style={{ display:'flex',gap:8,marginBottom:8 }}><span className="ctag">✍️ Ed25519</span><span className="ctag">⛓ BLAKE3</span><span className="ctag">⛏ On-Chain</span></div>
                <div className="cl">TX HASH</div><div className="cv">{b.blockchainTx?.txHash}</div>
              </div>
            </div>
          ))}
          {bMeta.hasMore&&<button className="btn btn-grey" style={{ display:'block',margin:'0 auto' }} onClick={()=>fetchBuckets(token,bMeta.page+1)}>Load More</button>}
        </>}

        {/* BLOCKCHAIN */}
        {tab==='blockchain'&&<>
          <div className="sec-hdr"><h2>Blockchain Explorer & Security</h2><p>Immutable on-chain record · Attack simulator · Merkle audit · Bloom filter</p></div>
          <BlockchainExplorer token={token}/>
        </>}

        {/* CRYPTO INFO */}
        {tab==='crypto'&&<>
          <div className="sec-hdr"><h2>Your Cryptographic Identity</h2><p>Keys generated using Curve25519 · Signatures: Ed25519 · Hashing: BLAKE3</p></div>
          <div className="card">
            <div className="cpanel">
              <div className="cl">ALGORITHM</div><div className="cv b">Curve25519 Key Generation + Ed25519 Signatures</div>
              <div className="cl">PUBLIC KEY (Curve25519)</div><div className="cv">{user.publicKey}</div>
              <div className="cl">WALLET ADDRESS (BLAKE3)</div><div className="cv b">{user.address}</div>
              <div className="cl">ROLE</div><div className="cv">{user.role.toUpperCase()} — {user.department}</div>
              <div className="cl">PRIVATE KEY</div>
              <div className="cv" style={{ color:pk?'#00FF88':'#FF6B6B' }}>{pk?'✓ In this browser only — used to sign locally, never sent to the server':'✗ Not loaded — cannot sign transactions'}</div>
            </div>
          </div>
        </>}
      </div>

      {/* NEW TENDER MODAL */}
      {showNewTender&&<div className="overlay" onClick={()=>setSNT(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <h3>📋 Issue New Tender</h3>
          <div className="gform">
            <label>Tender Title</label><input value={tForm.title} onChange={e=>setTF(f=>({...f,title:e.target.value}))} placeholder="e.g. National Highway Construction Phase 4"/>
            <label>Description</label><textarea rows={3} value={tForm.description} onChange={e=>setTF(f=>({...f,description:e.target.value}))} placeholder="Detailed scope of work…"/>
            <div className="g2">
              <div><label>Department (locked to your account)</label><input value={tForm.department} disabled/></div>
              <div><label>Work Type</label><input value={tForm.workType} onChange={e=>setTF(f=>({...f,workType:e.target.value}))} placeholder="e.g. Infrastructure"/></div>
            </div>
            <div className="g2">
              <div><label>Maximum Fund (₹)</label><input type="number" value={tForm.maxFund} onChange={e=>setTF(f=>({...f,maxFund:e.target.value}))} placeholder="e.g. 50000000"/></div>
              <div><label>Deadline</label><input type="date" value={tForm.deadline} onChange={e=>setTF(f=>({...f,deadline:e.target.value}))}/></div>
            </div>
            <label>Sensitive Details (encrypted with ChaCha20-Poly1305 · department-scoped key)</label>
            <textarea rows={2} value={tForm.sensitiveDetails} onChange={e=>setTF(f=>({...f,sensitiveDetails:e.target.value}))} placeholder="Internal financial notes — encrypted before storage, only visible to your department…"/>
            <div className="cpanel" style={{ marginBottom:14 }}>
              <div className="cl">SIGNING</div><div className="cv b">Signed in YOUR browser with Ed25519 — the private key never leaves your device</div>
              <div className="cl">ENCRYPTION</div><div className="cv">Sensitive details → ChaCha20-Poly1305 AEAD (department-scoped secret key)</div>
              <div className="cl">CONSENSUS</div><div className="cv">PoW block mined (difficulty = 3 leading zeros)</div>
            </div>
            <div style={{ display:'flex',gap:12 }}>
              <button className="btn btn-orange" onClick={createTender} disabled={loading}>{loading?'Signing & Mining…':'Sign & Publish Tender'}</button>
              <button className="btn btn-grey" onClick={()=>setSNT(false)}>Cancel</button>
            </div>
          </div>
        </div>
      </div>}

      {/* FUND MODAL */}
      {showFundModal&&<FundModal bucket={showFundModal} onClose={()=>setSFM(null)} onDecide={decideFund} loading={loading}/>}

      <footer className="gov-footer"><strong>Government of India — GovChain Tender Management System</strong><br/>BLAKE3 · Ed25519 · Curve25519 · ChaCha20-Poly1305 · PoW · MongoDB Atlas</footer>
      <LiveFeed connected={connected} events={events} mode={mode}/>
    </div>
  );
}

function FundModal({ bucket, onClose, onDecide, loading }) {
  const [decision,setD] = useState('');
  const [reason,setR]   = useState('');
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={e=>e.stopPropagation()}>
        <h3>💰 Fund Allocation Decision</h3>
        <p style={{ marginBottom:16,color:'#5A6A8A',fontSize:13 }}>
          Bucket: <strong>{bucket.bucketId}</strong> · Company: <strong>{bucket.company?.name}</strong><br/>
          Amount: <strong>₹{bucket.totalFundsRequested?.toLocaleString('en-IN')}</strong>
        </p>
        <div className="gform">
          <label>Decision</label>
          <select value={decision} onChange={e=>setD(e.target.value)}>
            <option value="">-- Select --</option>
            <option value="APPROVED">Approve Funds (raises company reputation)</option>
            <option value="REJECTED">Reject Request (lowers company reputation)</option>
          </select>
          <label>Official Remarks</label>
          <textarea rows={3} value={reason} onChange={e=>setR(e.target.value)} placeholder="Official remarks…"/>
          <p style={{ fontSize:11,color:'#5A6A8A',marginBottom:12 }}>This decision is Ed25519 signed in your browser, BLAKE3 hashed, PoW mined into the blockchain, and updates the company's Proof-of-Authority score. Permanent and immutable.</p>
          <div style={{ display:'flex',gap:12 }}>
            <button className={`btn ${decision==='APPROVED'?'btn-green':'btn-red'}`} disabled={!decision||loading} onClick={()=>onDecide(bucket,decision,reason)}>
              {loading?'Processing…':`Confirm ${decision||'Decision'}`}
            </button>
            <button className="btn btn-grey" onClick={onClose}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

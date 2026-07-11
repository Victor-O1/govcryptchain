'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSocket } from '../../../hooks/useSocket';
import LiveFeed from '../../../components/LiveFeed';
import BlockchainExplorer from '../../../components/BlockchainExplorer';
import { apiFetch, loadIdentity } from '../../../lib/clientApi';

export default function PublicPortal() {
  const router = useRouter();
  const [user,setUser]       = useState(null);
  const [tab,setTab]         = useState('overview');
  const [tenders,setTenders] = useState([]);
  const [tMeta,setTMeta]     = useState({ page:1, hasMore:false });
  const [bids,setBids]       = useState([]);
  const [buckets,setBuckets] = useState([]);
  const [chain,setChain]     = useState(null);
  const [expanded,setExp]    = useState(null);

  useEffect(()=>{
    const { user:u } = loadIdentity();
    if (!u || u.role!=='public'){ router.push('/auth'); return; }
    setUser(u); fetchAll();
  },[]);

  const { connected,events,mode } = useSocket('public',null,null);
  useEffect(()=>{ if(events.length>0) fetchAll(); },[events]);

  async function fetchAll(){
    const [td,bd,wb,ch] = await Promise.all([
      apiFetch('/api/tenders?page=1&limit=10'),
      apiFetch('/api/bids?limit=100'),
      apiFetch('/api/workbuckets?limit=100'),
      apiFetch('/api/blockchain?verify=true&limit=20'),
    ]);
    setTenders(td.tenders||[]); setTMeta(td.meta||{page:1,hasMore:false});
    setBids(bd.bids||[]); setBuckets(wb.buckets||[]); setChain(ch);
  }
  async function loadMoreTenders(){
    const d = await apiFetch(`/api/tenders?page=${tMeta.page+1}&limit=10`);
    setTenders(prev=>[...prev,...(d.tenders||[])]); if(d.meta) setTMeta(d.meta);
  }

  if (!user) return null;

  const totalBudget   = tenders.reduce((s,t)=>s+(t.maxFund||0),0);
  const totalApproved = buckets.filter(b=>b.status==='APPROVED').reduce((s,b)=>s+(b.totalFundsRequested||0),0);
  const bidsByTender  = bids.reduce((m,b)=>{ if(!m[b.tenderId])m[b.tenderId]=[]; m[b.tenderId].push(b); return m; },{});

  const companyMap = {};
  bids.forEach(b=>{ if(!companyMap[b.companyAddress]) companyMap[b.companyAddress]=b; });
  const companies = Object.values(companyMap);

  const TABS = [['overview','📊 Dashboard'],['tenders','📋 Tenders & Bids'],['funds','💰 Fund Allocations'],['companies','🏢 Companies'],['blockchain','⛓ Blockchain'],['about','ℹ️ Crypto Stack']];

  return (
    <div>
      <div className="gh">
        <div className="gh-top">
          <div className="gh-emblem">🇮🇳</div>
          <div className="gh-title"><h1>Government of India — Public Tender Transparency Portal</h1><p>All tender, bid, fund, and blockchain data — publicly verifiable in real time</p></div>
          <div style={{ marginLeft:'auto',display:'flex',alignItems:'center',gap:12 }}>
            <div style={{ color:connected?'#00FF88':'#FF9933',fontSize:11,fontFamily:'monospace' }}>● {connected?'Live':'Reconnecting'}</div>
            <button onClick={()=>{ localStorage.clear(); router.push('/auth'); }} style={{ background:'none',border:'1px solid rgba(255,255,255,.3)',color:'white',padding:'6px 14px',cursor:'pointer',borderRadius:2,fontSize:12 }}>Sign Out</button>
          </div>
        </div>
        <nav className="gh-nav">
          {TABS.map(([k,l])=><button key={k} className={tab===k?'active':''} onClick={()=>setTab(k)}>{l}</button>)}
        </nav>
      </div>
      <div className="tricolor"/>
      <div style={{ background:'#003087',padding:'8px 24px',display:'flex',alignItems:'center',gap:8,flexWrap:'wrap' }}>
        <span style={{ color:'rgba(255,255,255,.6)',fontSize:11,fontFamily:'monospace' }}>🔒 Ed25519 signed · BLAKE3 hashed · PoW mined · Public & Immutable</span>
        <span style={{ marginLeft:'auto',color:chain?.integrityReport?.allValid?'#00FF88':'#FF6B6B',fontSize:11,fontFamily:'monospace' }}>⛓ {chain?.stats?.totalBlocks||0} blocks · {chain?.integrityReport?.allValid?'✓ Chain Intact':'⚠ Issue'}</span>
      </div>

      <div className="page">

        {tab==='overview'&&<>
          <div className="sec-hdr"><h2>Public Dashboard</h2><p>Live snapshot of all government tender activities</p></div>
          <div className="stats">
            {[['Loaded Tenders',tenders.length,''],['Open',tenders.filter(t=>t.status==='OPEN'||t.status==='UNDER_REVIEW').length,'or'],['Awarded',tenders.filter(t=>t.status==='AWARDED').length,'gr'],
              ['Total Bids',bids.length,''],['Work Buckets',buckets.length,''],['Funds Released','₹'+(totalApproved/1e7).toFixed(2)+'Cr','gr']].map(([l,v,c])=>(
              <div key={l} className={`stat ${c}`}><div className="n" style={{ fontSize:22 }}>{v}</div><div className="l">{l}</div></div>
            ))}
          </div>
          <div className="card">
            <div style={{ fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:16,color:'#003087',marginBottom:16 }}>💰 Budget Transparency</div>
            <div className="g2">
              <div>
                {[['Loaded Budget',totalBudget],['Awarded Contracts',tenders.filter(t=>t.status==='AWARDED').reduce((s,t)=>s+(t.awardedAmount||t.maxFund||0),0)],
                  ['Work Bucket Requests',buckets.reduce((s,b)=>s+(b.totalFundsRequested||0),0)],['Funds Released',totalApproved]].map(([l,v])=>(
                  <div key={l} style={{ display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:'1px solid #E8F0FF' }}>
                    <span style={{ fontSize:13,color:'#5A6A8A' }}>{l}</span>
                    <span style={{ fontWeight:700,color:'#003087' }}>₹{v.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
              <div style={{ background:'#F8FAFF',border:'1px solid #C5D0E8',borderRadius:4,padding:16 }}>
                <div style={{ fontSize:12,color:'#5A6A8A',marginBottom:10 }}>Budget Utilisation (of loaded tenders)</div>
                {[['Awarded',tenders.filter(t=>t.status==='AWARDED').reduce((s,t)=>s+(t.awardedAmount||t.maxFund||0),0),'#003087'],['Funds Released',totalApproved,'#138808']].map(([l,v,c])=>(
                  <div key={l} style={{ marginBottom:12 }}>
                    <div style={{ display:'flex',justifyContent:'space-between',fontSize:12,marginBottom:4 }}>
                      <span>{l}</span><span style={{ fontWeight:600 }}>{totalBudget?((v/totalBudget)*100).toFixed(1):0}%</span>
                    </div>
                    <div style={{ height:8,background:'#E8F0FF',borderRadius:4 }}>
                      <div style={{ width:`${totalBudget?Math.min((v/totalBudget)*100,100):0}%`,height:'100%',background:c,borderRadius:4,transition:'width .5s' }}/>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="card">
            <div style={{ fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:16,color:'#003087',marginBottom:12 }}>🕐 Recent Blockchain Activity</div>
            {chain?.blocks?.slice(0,6).map(block=>(
              <div key={block._id??block.index} style={{ display:'flex',gap:12,padding:'7px 0',borderBottom:'1px solid #E8F0FF',alignItems:'center',fontSize:12 }}>
                <div style={{ background:'#003087',color:'white',borderRadius:2,padding:'2px 8px',fontSize:11,fontFamily:'monospace',flexShrink:0 }}>#{block.index}</div>
                <div style={{ fontWeight:600,color:'#003087' }}>{block.transactions?.[0]?.type||'GENESIS'}</div>
                <div style={{ fontFamily:'monospace',color:'#5A6A8A',flex:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',fontSize:11 }}>{block.hash?.slice(0,28)}…</div>
                <div style={{ color:'#5A6A8A',flexShrink:0 }}>{new Date(block.timestamp).toLocaleTimeString('en-IN',{hour12:false})}</div>
              </div>
            ))}
          </div>
        </>}

        {tab==='tenders'&&<>
          <div className="sec-hdr"><h2>All Tenders & Bids</h2><p>Complete transparent record of every tender and bid</p></div>
          {tenders.map(t=>(
            <div key={t._id} className="card">
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10 }}>
                <div style={{ flex:1 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:4 }}>
                    <span style={{ fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:16,color:'#003087' }}>{t.title}</span>
                    <span className={`badge b-${t.status?.toLowerCase().replace('_','-')}`}>{t.status?.replace('_',' ')}</span>
                  </div>
                  <div style={{ fontSize:12,color:'#5A6A8A',marginBottom:6 }}>{t.tenderId} · {t.department} · {t.workType}</div>
                  <div style={{ fontSize:13,marginBottom:8 }}>{t.description}</div>
                  <div style={{ display:'flex',gap:20,fontSize:13,flexWrap:'wrap' }}>
                    <span><strong>Max Fund:</strong> ₹{t.maxFund?.toLocaleString('en-IN')}</span>
                    <span><strong>By:</strong> {t.issuedBy?.name}</span>
                    {t.awardedTo&&<span style={{ color:'#138808' }}><strong>Awarded:</strong> {t.awardedTo?.name} (₹{t.awardedAmount?.toLocaleString('en-IN')})</span>}
                    {t.deadline&&<span><strong>Deadline:</strong> {new Date(t.deadline).toLocaleDateString('en-IN')}</span>}
                  </div>
                </div>
                <button className="btn btn-navy btn-sm" onClick={()=>setExp(expanded===t.tenderId?null:t.tenderId)}>
                  {expanded===t.tenderId?'Hide':'Bids ('+(bidsByTender[t.tenderId]?.length||0)+')'}
                </button>
              </div>
              {expanded===t.tenderId&&(
                <div style={{ borderTop:'2px solid #E8F0FF',paddingTop:12,marginTop:4 }}>
                  <div style={{ fontWeight:600,color:'#003087',fontSize:13,marginBottom:8 }}>📤 Bids ({bidsByTender[t.tenderId]?.length||0})</div>
                  {(!bidsByTender[t.tenderId]||bidsByTender[t.tenderId].length===0)&&<div style={{ fontSize:12,color:'#5A6A8A',fontStyle:'italic' }}>No bids yet.</div>}
                  {bidsByTender[t.tenderId]?.map(b=>(
                    <div key={b.bidId} style={{ background:'#F8FAFF',border:'1px solid #C5D0E8',borderRadius:2,padding:10,marginBottom:8 }}>
                      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center' }}>
                        <div>
                          <code style={{ fontSize:11,color:'#003087',fontWeight:700 }}>{b.bidId}</code>
                          <span style={{ marginLeft:12,fontSize:13,fontWeight:600 }}>₹{b.bidAmount?.toLocaleString('en-IN')}</span>
                          <span style={{ marginLeft:12,fontSize:12,color:'#5A6A8A' }}>{b.companyName}</span>
                          <span style={{ marginLeft:12,fontSize:12,color:'#5A6A8A' }}>{b.deliveryDays}d</span>
                        </div>
                        <div style={{ display:'flex',alignItems:'center',gap:8 }}>
                          <div style={{ display:'flex',alignItems:'center',gap:4 }}>
                            <div style={{ width:40,height:5,background:'#E8F0FF',borderRadius:2 }}>
                              <div style={{ width:`${b.poaSnapshot?.reputationScore||0}%`,height:'100%',background:'#003087',borderRadius:2 }}/>
                            </div>
                            <span style={{ fontSize:11,color:'#5A6A8A' }}>PoA {b.poaSnapshot?.reputationScore} ({b.poaSnapshot?.level})</span>
                          </div>
                          <span className={`badge b-${b.status?.toLowerCase()}`}>{b.status}</span>
                        </div>
                      </div>
                      <div style={{ fontSize:10,color:'#8899BB',fontFamily:'monospace',marginTop:6 }}>✍️ Ed25519 · tx: {b.blockchainTx?.txHash?.slice(0,34)}…</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="cpanel">
                <div style={{ display:'flex',gap:8,flexWrap:'wrap',marginBottom:6 }}>
                  <span className="ctag">⛏ Block #{t.blockchainTx?.blockIndex}</span><span className="ctag">⛓ BLAKE3</span><span className="ctag">✍️ Ed25519</span>
                </div>
                <div className="cl">TX HASH (Tamper-Proof Fingerprint)</div><div className="cv">{t.blockchainTx?.txHash}</div>
              </div>
            </div>
          ))}
          {tMeta.hasMore&&<button className="btn btn-grey" style={{ display:'block',margin:'0 auto' }} onClick={loadMoreTenders}>Load More Tenders</button>}
        </>}

        {tab==='funds'&&<>
          <div className="sec-hdr"><h2>Fund Allocations & Work Buckets</h2><p>All fund requests and government decisions — publicly recorded on blockchain</p></div>
          <div className="stats">
            <div className="stat"><div className="n">{buckets.length}</div><div className="l">Total Buckets</div></div>
            <div className="stat or"><div className="n">{buckets.filter(b=>b.status==='PENDING').length}</div><div className="l">Pending</div></div>
            <div className="stat gr"><div className="n">{buckets.filter(b=>b.status==='APPROVED').length}</div><div className="l">Approved</div></div>
            <div className="stat"><div className="n">₹{(totalApproved/1e7).toFixed(2)}Cr</div><div className="l">Total Released</div></div>
          </div>
          {buckets.length===0&&<div className="alert alert-info">No work buckets submitted yet.</div>}
          {buckets.map(b=>{
            const tender=tenders.find(t=>t.tenderId===b.tenderId);
            return (
              <div key={b._id} className="card">
                <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10 }}>
                  <div style={{ flex:1 }}>
                    <div style={{ fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:15,color:'#003087',marginBottom:4 }}>{b.bucketId}</div>
                    <div style={{ fontSize:12,color:'#5A6A8A',marginBottom:8 }}>Tender: <strong>{b.tenderId}</strong> — {tender?.title||''} · Company: <strong>{b.company?.name}</strong></div>
                    <div style={{ fontWeight:700,color:'#003087',marginBottom:10 }}>Total Requested: ₹{b.totalFundsRequested?.toLocaleString('en-IN')}</div>
                    <table className="gtable" style={{ fontSize:12 }}>
                      <thead><tr><th>Task</th><th>Cost (₹)</th><th>Duration</th></tr></thead>
                      <tbody>{b.workItems?.map((item,i)=><tr key={i}><td>{item.task}</td><td>{item.cost?.toLocaleString('en-IN')}</td><td>{item.duration}</td></tr>)}</tbody>
                    </table>
                  </div>
                  <div style={{ textAlign:'right',marginLeft:16 }}>
                    <span className={`badge b-${b.status?.toLowerCase()}`} style={{ display:'block',marginBottom:8 }}>{b.status}</span>
                    {b.govResponse&&<div style={{ fontSize:12,color:'#5A6A8A',maxWidth:180 }}><strong>Govt:</strong> {b.govResponse}</div>}
                  </div>
                </div>
                <div className="cpanel">
                  <div style={{ display:'flex',gap:8,marginBottom:6 }}><span className="ctag">✍️ Ed25519</span><span className="ctag">⛓ On-Chain</span></div>
                  <div className="cl">TX HASH</div><div className="cv">{b.blockchainTx?.txHash}</div>
                </div>
              </div>
            );
          })}
        </>}

        {tab==='companies'&&<>
          <div className="sec-hdr"><h2>Registered Companies</h2><p>All companies with their Proof-of-Authority credentials</p></div>
          <div className="alert alert-info">PoA scores are publicly visible for transparency. Scores are earned by delivering approved work and attached to every bid on-chain.</div>
          {companies.length===0&&<div className="alert alert-warn">No companies have submitted bids yet.</div>}
          {companies.map(c=>{
            const cBids    = bids.filter(b=>b.companyAddress===c.companyAddress);
            const won      = cBids.filter(b=>b.status==='SELECTED').length;
            const cBuckets = buckets.filter(wb=>wb.company?.address===c.companyAddress);
            const fundsRec = cBuckets.filter(wb=>wb.status==='APPROVED').reduce((s,wb)=>s+(wb.totalFundsRequested||0),0);
            return (
              <div key={c.companyAddress} className="card">
                <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start' }}>
                  <div>
                    <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:6 }}>
                      <span style={{ fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:16,color:'#003087' }}>{c.companyName}</span>
                      <span className="ctag">{c.poaSnapshot?.level||'SILVER'}</span>
                      {c.poaSnapshot?.isVerified&&<span className="badge b-selected">✓ Verified</span>}
                    </div>
                    <div style={{ display:'flex',gap:20,fontSize:13,marginBottom:10,flexWrap:'wrap' }}>
                      <span>Bids: <strong>{cBids.length}</strong></span>
                      <span style={{ color:'#138808' }}>Won: <strong>{won}</strong></span>
                      {fundsRec>0&&<span>Funds Received: <strong>₹{fundsRec.toLocaleString('en-IN')}</strong></span>}
                    </div>
                    <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                      <span style={{ fontSize:12,color:'#5A6A8A' }}>PoA Score (at last bid):</span>
                      <div style={{ width:120,height:8,background:'#E8F0FF',borderRadius:4 }}>
                        <div style={{ width:`${c.poaSnapshot?.reputationScore||0}%`,height:'100%',background:'#003087',borderRadius:4 }}/>
                      </div>
                      <span style={{ fontWeight:700,color:'#003087' }}>{c.poaSnapshot?.reputationScore}/100</span>
                    </div>
                  </div>
                </div>
                <div className="cpanel">
                  <div className="cl">WALLET ADDRESS (Curve25519 / BLAKE3)</div><div className="cv b">{c.companyAddress}</div>
                  <div className="cl">PoA CREDENTIAL HASH</div><div className="cv">{c.poaSnapshot?.credentialHash||'Not yet issued'}</div>
                </div>
              </div>
            );
          })}
        </>}

        {tab==='blockchain'&&<>
          <div className="sec-hdr"><h2>Blockchain Explorer & Security</h2><p>Every transaction immutable and publicly verifiable · Attack simulator · Merkle audit</p></div>
          <BlockchainExplorer/>
        </>}

        {tab==='about'&&<>
          <div className="sec-hdr"><h2>Cryptographic Stack</h2><p>How this system uses blockchain cryptography for transparency</p></div>
          <div className="card">
            <table className="gtable">
              <thead><tr><th>Component</th><th>Algorithm</th><th>Where Used</th></tr></thead>
              <tbody>
                {[['Hashing','BLAKE3','Block hashes, TX hashes, wallet addresses, tamper detection'],['Signatures','Ed25519','Signed in the browser for tenders, bids, awards, fund decisions'],['Key Generation','Curve25519','Wallet key pairs — private key stays in the user\'s browser'],['Encryption','ChaCha20-Poly1305','Sensitive tender details (department-scoped secret key)'],['Consensus','Proof-of-Work','Every TX mined into a block (difficulty = 3 leading zeros)'],['Replay Guard','Unique TX index','Every processed tx hash recorded — replays rejected'],['Authority','Proof-of-Authority (PoA)','Live reputation earned by delivering approved work'],['Real-time','Authenticated WebSocket','Live event streaming over private + public rooms']].map(([c,a,u])=>(
                  <tr key={c}><td><strong>{c}</strong></td><td><span className="ctag">{a}</span></td><td style={{ fontSize:13 }}>{u}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>}
      </div>

      <footer className="gov-footer"><strong>Government of India — GovChain Public Transparency Portal</strong><br/>BLAKE3 · Ed25519 · Curve25519 · ChaCha20-Poly1305 · PoW · MongoDB Atlas</footer>
      <LiveFeed connected={connected} events={events} mode={mode}/>
    </div>
  );
}

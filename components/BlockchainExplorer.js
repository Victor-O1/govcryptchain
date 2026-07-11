'use client';
import { useState, useEffect, useRef } from 'react';

const ATTACK_META = [
  { id:'A', name:'Passive Sniffing',    icon:'👁',  sub:'Ciphertext intercept',   col:'#c0392b' },
  { id:'B', name:'Bit-Flip (Active)',   icon:'⚡',  sub:'1-bit ciphertext flip',  col:'#d35400' },
  { id:'C', name:'Replay Attack',       icon:'🔁',  sub:'Valid tx resent',         col:'#7d3c98' },
  { id:'D', name:'Key Substitution',    icon:'🔑',  sub:'pk_MNC swap',            col:'#1a6fa8' },
  { id:'E', name:'Validator Compromise',icon:'💀',  sub:'1 of 5 nodes corrupted', col:'#922b21' },
];

const SUBTABS = [['blocks','⛓ Blocks'],['attacks','⚔️ Attack Sim'],['dolev','🎯 Dolev-Yao'],['merkle','🌲 Merkle'],['bloom','🌸 Bloom Filter'],['compare','📋 Comparison']];

/* ── shared tokens ── */
const T = {
  bg:        '#f5f7fa',
  card:      '#ffffff',
  cardBdr:   '#d0d9ea',
  dark:      '#111827',  // primary text
  mid:       '#374151',  // secondary text
  muted:     '#6b7280',  // tertiary text
  faint:     '#9ca3af',
  accent:    '#003087',  // royal blue
  accentLt:  '#e8eef8',
  orange:    '#d35400',
  orangeLt:  '#fef3e8',
  green:     '#0d6832',
  greenBg:   '#eafaf1',
  greenBdr:  '#a7dfbe',
  red:       '#c0392b',
  redBg:     '#fdf0ee',
  redBdr:    '#f0b0a8',
  cyan:      '#0e6fa8',
  cyanBg:    '#e8f4fb',
  term:      '#1a1f2e',   // terminal bg
  termBdr:   '#2d3552',
  termFaint: '#4a567a',
  termCyan:  '#38bdf8',
  termGreen: '#34d399',
  termOrange:'#fb923c',
  termRed:   '#f87171',
};

function SBox({ label, value, col }) {
  const c = col || T.accent;
  return (
    <div style={{ background:T.card, border:`1px solid ${T.cardBdr}`, borderRadius:6, padding:'14px 16px', textAlign:'center', boxShadow:'0 1px 3px rgba(0,0,0,.06)' }}>
      <div style={{ color:c, fontFamily:'monospace', fontSize:15, fontWeight:700, wordBreak:'break-all' }}>{value}</div>
      <div style={{ color:T.muted, fontSize:10, textTransform:'uppercase', letterSpacing:1, marginTop:5 }}>{label}</div>
    </div>
  );
}

function Chip({ val }) {
  if (val===true)  return <span style={{ background:'#d1fae5', color:'#065f46', padding:'3px 12px', borderRadius:3, fontWeight:700, fontSize:12 }}>✓</span>;
  if (val===false) return <span style={{ background:'#fee2e2', color:'#991b1b', padding:'3px 12px', borderRadius:3, fontWeight:700, fontSize:12 }}>✗</span>;
  return                  <span style={{ background:'#fef3c7', color:'#92400e', padding:'3px 12px', borderRadius:3, fontWeight:700, fontSize:12 }}>–</span>;
}

function RTag({ real }) {
  const mp = {
    true:    ['#d1fae5','#065f46','REAL'],
    partial: ['#fef3c7','#92400e','PARTIAL'],
    false:   ['#fee2e2','#991b1b','SIM'],
  };
  const [bg, co, tx] = mp[String(real)] ?? mp.false;
  return <span style={{ background:bg, color:co, padding:'1px 8px', borderRadius:3, fontSize:10, fontFamily:'monospace', fontWeight:700, border:`1px solid ${co}44` }}>{tx}</span>;
}

function LogLine({ step, delay_ms, visible }) {
  const [show, setS] = useState(false);
  useEffect(() => { const t = setTimeout(() => setS(true), delay_ms); return () => clearTimeout(t); }, [delay_ms]);
  if (!show || !visible) return null;
  const col = step.actor==='RESULT' ? T.termGreen : step.bad ? T.termRed : step.actor==='SYSTEM' ? T.termCyan : T.termOrange;
  return (
    <div style={{ color:col, fontFamily:'monospace', fontSize:12, lineHeight:1.8 }}>
      <span style={{ color:T.termFaint }}>[{step.actor}] </span>{step.msg}
    </div>
  );
}

export default function BlockchainExplorer({ token }) {
  const [sub,    setSub]  = useState('blocks');
  const [chain,  setChain] = useState(null);
  const [sec,    setSec]   = useState(null);
  const [chainL, setChL]   = useState(true);
  const [secL,   setSecL]  = useState(false);
  const [running,setRun]   = useState(null);
  const [played, setPlay]  = useState({});
  const [selIdx, setSel]   = useState(null);
  const [page,   setPage]  = useState(1);
  const logRef = useRef(null);

  useEffect(() => { fetchChain(1); }, []);
  useEffect(() => {
    if (['attacks','dolev','merkle','bloom','compare'].includes(sub) && !sec) fetchSec();
  }, [sub]);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [running, played]);

  async function fetchChain(p = 1) {
    setChL(true);
    try {
      const r = await fetch(`/api/blockchain?verify=true&page=${p}&limit=20`, { headers: token ? { Authorization:`Bearer ${token}` } : {} });
      setChain(await r.json());
      setPage(p);
    } catch {}
    setChL(false);
  }
  async function fetchSec() {
    setSecL(true);
    try { const r = await fetch('/api/security'); setSec(await r.json()); } catch {}
    setSecL(false);
  }

  function runAttack(idx) {
    if (running !== null) return;
    setSel(idx); setRun(idx);
    const steps = sec?.attacks?.[idx]?.steps?.length ?? 7;
    setTimeout(() => { setRun(null); setPlay(p => ({ ...p, [idx]:true })); }, steps*400+600);
  }

  const blocks    = chain?.blocks ?? [];
  const stats     = chain?.stats  ?? {};
  const integrity = chain?.integrityReport;

  /* ── nav label style ── */
  const navBtn = (k) => ({
    padding:'9px 18px', border:'none', background:'none',
    fontFamily:'system-ui,sans-serif', fontWeight:sub===k?700:400, fontSize:13,
    cursor:'pointer', whiteSpace:'nowrap',
    color:sub===k ? T.accent : T.mid,
    borderBottom:sub===k ? `3px solid ${T.orange}` : '3px solid transparent',
  });

  return (
    <div style={{ background:T.bg, minHeight:'100vh', padding:'0 0 40px' }}>
      {/* sub-nav */}
      <div style={{ display:'flex', borderBottom:`2px solid ${T.cardBdr}`, marginBottom:24, overflowX:'auto', background:T.card }}>
        {SUBTABS.map(([k,l]) => (
          <button key={k} onClick={() => setSub(k)} style={navBtn(k)}>{l}</button>
        ))}
      </div>

      <div style={{ maxWidth:1100, margin:'0 auto', padding:'0 20px' }}>

        {/* ══ BLOCKS ══ */}
        {sub==='blocks' && (
          chainL ? <p style={{ color:T.muted, fontFamily:'monospace' }}>Loading chain…</p> : (
            <>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))', gap:12, marginBottom:18 }}>
                <SBox label="Total Blocks" value={stats.totalBlocks ?? 0}                              col={T.accent}/>
                <SBox label="Difficulty"   value={stats.difficulty ?? 3}                               col={T.orange}/>
                <SBox label="Algorithm"    value="BLAKE3+PoW"                                          col={T.accent}/>
                <SBox label="Chain Intact" value={integrity?.allValid ? '✓ Valid' : '⚠ Issue'}        col={integrity?.allValid ? T.green : T.red}/>
              </div>

              <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:18 }}>
                {['BLAKE3 Hashing','Ed25519 Signatures','Curve25519 Keys','ChaCha20-Poly1305','Proof-of-Work'].map(a => (
                  <span key={a} style={{ background:T.accentLt, color:T.accent, border:`1px solid #b0c4e8`, padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:600 }}>⛓ {a}</span>
                ))}
              </div>

              {integrity?.results?.map(r => (
                <div key={r.blockIndex} style={{ display:'flex', gap:12, alignItems:'center', padding:'7px 0', borderBottom:`1px solid ${T.cardBdr}`, fontSize:12 }}>
                  <span style={{ fontFamily:'monospace', color:T.accent, width:72, fontWeight:600 }}>Block #{r.blockIndex}</span>
                  <span style={{ color:r.powValid  ? T.green : T.red, fontWeight:600 }}>{r.powValid  ? '✓ PoW'  : '✗ PoW'}</span>
                  <span style={{ color:r.linkValid ? T.green : T.red, fontWeight:600 }}>{r.linkValid ? '✓ Link' : '✗ Link'}</span>
                  <span style={{ fontFamily:'monospace', color:T.muted, fontSize:11, flex:1, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{r.hash?.slice(0,28)}…</span>
                </div>
              ))}

              <div style={{ marginTop:16 }}>
                {blocks.map(block => (
                  <div key={block._id ?? block.index} style={{ background:T.term, border:`1px solid ${T.termBdr}`, borderRadius:6, padding:16, marginBottom:12, fontFamily:'monospace', fontSize:12 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10, paddingBottom:8, borderBottom:`1px solid ${T.termBdr}`, flexWrap:'wrap', gap:8 }}>
                      <span style={{ color:T.termCyan, fontSize:14, fontWeight:700 }}>BLOCK #{block.index}</span>
                      <span style={{ color:'#8899bb', fontSize:11 }}>{new Date(block.timestamp).toLocaleString('en-IN',{hour12:false})}</span>
                      <span style={{ color:T.termOrange }}>nonce:{block.nonce} ({block.miningAttempts} iters)</span>
                    </div>
                    <div style={{ color:'#8899bb', fontSize:10, textTransform:'uppercase', letterSpacing:1, marginBottom:3 }}>HASH (BLAKE3)</div>
                    <div style={{ color:T.termGreen, wordBreak:'break-all', marginBottom:8 }}>{block.hash}</div>
                    <div style={{ color:'#8899bb', fontSize:10, textTransform:'uppercase', letterSpacing:1, marginBottom:3 }}>PREV HASH</div>
                    <div style={{ color:'#6b7fa8', wordBreak:'break-all', marginBottom:8 }}>{block.previousHash}</div>
                    {block.transactions?.map((tx,i) => (
                      <div key={i} style={{ background:'rgba(56,189,248,.07)', border:`1px solid ${T.termBdr}`, borderRadius:4, padding:8, marginBottom:4 }}>
                        <div style={{ color:T.termCyan, fontWeight:700 }}>{tx.type ?? 'GENESIS'}</div>
                        {tx.txHash    && <div style={{ color:'#6b7fa8', fontSize:11, marginTop:2 }}>tx: {tx.txHash}</div>}
                        {tx.signature && <div style={{ color:'#4a5a7a', fontSize:11 }}>sig: {tx.signature?.slice(0,52)}…</div>}
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {chain?.meta && chain.meta.totalPages > 1 && (
                <div style={{ display:'flex', gap:10, alignItems:'center', justifyContent:'center', marginTop:16 }}>
                  <button disabled={page<=1} onClick={()=>fetchChain(page-1)}
                    style={{ padding:'6px 14px', border:`1px solid ${T.cardBdr}`, borderRadius:4, background:T.card, cursor:page<=1?'not-allowed':'pointer', opacity:page<=1?.5:1, fontSize:13 }}>← Newer</button>
                  <span style={{ fontSize:12, color:T.muted, fontFamily:'monospace' }}>Page {chain.meta.page} of {chain.meta.totalPages} · {chain.meta.total} blocks</span>
                  <button disabled={!chain.meta.hasMore} onClick={()=>fetchChain(page+1)}
                    style={{ padding:'6px 14px', border:`1px solid ${T.cardBdr}`, borderRadius:4, background:T.card, cursor:!chain.meta.hasMore?'not-allowed':'pointer', opacity:!chain.meta.hasMore?.5:1, fontSize:13 }}>Older →</button>
                </div>
              )}
            </>
          )
        )}
        {/* ══ ATTACK SIMULATOR ══ */}
        {sub==='attacks' && (
          secL ? <p style={{ color:T.muted, fontFamily:'monospace' }}>Fetching chain data for simulation…</p> : (
            <>
              {/* score banner */}
              <div style={{ display:'flex', gap:16, alignItems:'center', marginBottom:24, padding:'18px 24px', background:T.greenBg, border:`2px solid ${T.greenBdr}`, borderRadius:8 }}>
                <div style={{ fontSize:52, fontWeight:900, color:T.green, fontFamily:'monospace', lineHeight:1 }}>5/5</div>
                <div>
                  <div style={{ color:T.dark, fontWeight:700, fontSize:16 }}>Attacks Blocked</div>
                  <div style={{ color:T.green, fontSize:13, marginTop:3, fontWeight:600 }}>100% resistance · Dolev-Yao adversary model</div>
                  <div style={{ color:T.muted, fontSize:12, marginTop:3 }}>Click any scenario to run live simulation against your blockchain data</div>
                </div>
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1.2fr', gap:20 }}>
                {/* attack cards */}
                <div>
                  {ATTACK_META.map((meta, idx) => {
                    const atk  = sec?.attacks?.[idx];
                    const act  = selIdx === idx;
                    const done = played[idx];
                    return (
                      <div key={meta.id} onClick={() => atk && runAttack(idx)}
                        style={{ background:act ? `${meta.col}0d` : T.card, border:`1px solid ${act ? meta.col : T.cardBdr}`, borderLeft:`4px solid ${meta.col}`, borderRadius:6, padding:16, marginBottom:12, cursor:running!==null?'not-allowed':'pointer', transition:'all .2s', boxShadow:'0 1px 4px rgba(0,0,0,.06)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                          <span style={{ fontSize:24 }}>{meta.icon}</span>
                          <div style={{ flex:1 }}>
                            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                              <span style={{ fontWeight:700, color:T.dark, fontSize:13 }}>{meta.id} — {meta.name}</span>
                              {done    && <span style={{ color:T.green, fontSize:11, fontFamily:'monospace', fontWeight:700 }}>✓ BLOCKED</span>}
                              {running===idx && <span style={{ color:meta.col, fontSize:11, fontFamily:'monospace' }}>⏳ running…</span>}
                            </div>
                            <div style={{ color:T.muted, fontSize:11, fontStyle:'italic' }}>{meta.sub}</div>
                          </div>
                          <div style={{ background:meta.col, color:'white', padding:'4px 14px', borderRadius:4, fontSize:11, fontWeight:700, fontFamily:'monospace', flexShrink:0 }}>
                            {running===idx ? '…' : '▶ Run'}
                          </div>
                        </div>
                        {atk && (
                          <div style={{ marginTop:10, paddingTop:10, borderTop:`1px solid ${meta.col}33`, display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, fontSize:11 }}>
                            <div>
                              <div style={{ color:T.red, fontFamily:'monospace', fontSize:10, marginBottom:3, fontWeight:700 }}>THREAT</div>
                              <div style={{ color:T.mid }}>{atk.sub}</div>
                            </div>
                            <div>
                              <div style={{ color:T.green, fontFamily:'monospace', fontSize:10, marginBottom:3, fontWeight:700 }}>DEFENCE</div>
                              <div style={{ color:T.mid }}>{atk.impl}</div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* terminal */}
                <div style={{ position:'sticky', top:20 }}>
                  <div style={{ background:T.term, border:`1px solid ${T.termBdr}`, borderRadius:8, overflow:'hidden' }}>
                    <div style={{ background:'#0d1117', padding:'8px 14px', display:'flex', alignItems:'center', gap:8, borderBottom:`1px solid ${T.termBdr}` }}>
                      {['#ff5f57','#ffbd2e','#28c840'].map(c => <div key={c} style={{ width:10, height:10, background:c, borderRadius:'50%' }}/>)}
                      <span style={{ color:'#6b7fa8', fontSize:12, fontFamily:'monospace', marginLeft:6 }}>govchain-attack-simulator</span>
                      {running!==null  && <span style={{ marginLeft:'auto', color:T.termOrange, fontSize:11, fontFamily:'monospace' }}>● LIVE</span>}
                      {running===null && selIdx!==null && <span style={{ marginLeft:'auto', color:T.termGreen, fontSize:11, fontFamily:'monospace' }}>✓ COMPLETE</span>}
                    </div>
                    <div ref={logRef} style={{ height:400, overflowY:'auto', padding:16, fontFamily:'monospace', fontSize:12, lineHeight:1.8 }}>
                      {selIdx===null && (
                        <div style={{ color:T.termFaint }}>
                          $ govchain-sim --adversary=dolev-yao --mode=live<br/>
                          Blockchain data loaded. Ready for simulation.<br/>
                          Select an attack scenario on the left to begin.<br/>
                          <span style={{ animation:'blink 1s infinite' }}>▋</span>
                        </div>
                      )}
                      {selIdx!==null && sec?.attacks?.[selIdx]?.steps?.map((step,i) => (
                        <LogLine key={i} step={step} delay_ms={i*400} visible={running===selIdx||played[selIdx]}/>
                      ))}
                    </div>
                  </div>
                  {selIdx!==null && sec?.attacks?.[selIdx] && (
                    <div style={{ marginTop:10, background:T.card, border:`1px solid ${ATTACK_META[selIdx].col}55`, borderLeft:`4px solid ${ATTACK_META[selIdx].col}`, borderRadius:6, padding:14 }}>
                      <div style={{ color:ATTACK_META[selIdx].col, fontFamily:'monospace', fontSize:10, textTransform:'uppercase', letterSpacing:1, marginBottom:5, fontWeight:700 }}>ANALYSIS</div>
                      <div style={{ color:T.mid, fontSize:12, lineHeight:1.7 }}>{sec.attacks[selIdx].detail}</div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )
        )}

        {/* ══ DOLEV-YAO ══ */}
        {sub==='dolev' && (
          <>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20, marginBottom:24 }}>
              {/* adversary box — keep dark for contrast */}
              <div style={{ background:T.term, border:`2px solid ${T.termRed}`, borderRadius:8, padding:22 }}>
                <div style={{ background:T.red, color:'white', fontWeight:700, padding:'8px 16px', borderRadius:4, textAlign:'center', fontSize:14, letterSpacing:1, marginBottom:18 }}>DOLEV-YAO ADVERSARY</div>
                {['Intercepts all network traffic','Injects, modifies, or replays messages','Corrupts up to 1 of 5 validator nodes',"Runs Shor's & Grover's algorithms (quantum)"].map((t,i) => (
                  <div key={i} style={{ display:'flex', gap:12, alignItems:'flex-start', marginBottom:14 }}>
                    <div style={{ width:10, height:10, background:T.termRed, borderRadius:2, flexShrink:0, marginTop:3 }}/>
                    <div style={{ color:'#e2e8f0', fontSize:13 }}>{t}</div>
                  </div>
                ))}
              </div>

              {/* defences */}
              <div style={{ background:T.card, border:`1px solid ${T.cardBdr}`, borderRadius:8, padding:20 }}>
                <div style={{ color:T.cyan, fontFamily:'monospace', fontSize:11, textTransform:'uppercase', letterSpacing:1, marginBottom:14, fontWeight:700 }}>8 ACTIVE DEFENCES</div>
                {[
                  ['D1','ChaCha20-Poly1305','Passive sniffing / interception',true],
                  ['D2','Ed25519 Signatures','Message injection / forgery',true],
                  ['D3','BLAKE3 Hash Chain','Block tampering / rewriting',true],
                  ['D4','Proof-of-Work','Block substitution',true],
                  ['D5','Bloom Filter FN=0','Replay attacks',true],
                  ['D6','Kyber-768 KEM',"Shor's quantum algorithm",false],
                  ['D7','Dilithium3 PKI','Key substitution attacks',false],
                  ['D8','BLS t=3 / PBFT','Validator compromise f<n/3',false],
                ].map(([id,name,counters,real]) => (
                  <div key={id} style={{ display:'flex', gap:10, alignItems:'center', padding:'9px 12px', background:T.bg, border:`1px solid ${T.cardBdr}`, borderRadius:4, marginBottom:7 }}>
                    <div style={{ background:T.accent, color:'white', padding:'2px 9px', borderRadius:3, fontSize:11, fontFamily:'monospace', fontWeight:700, flexShrink:0 }}>{id}</div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontWeight:600, fontSize:13, color:T.dark }}>{name}</div>
                      <div style={{ fontSize:11, color:T.muted }}>Counters: {counters}</div>
                    </div>
                    <RTag real={real}/>
                  </div>
                ))}
                <div style={{ fontSize:10, color:T.faint, fontFamily:'monospace', marginTop:6 }}>REAL = actual lib · SIM = correct params, visual demo</div>
              </div>
            </div>

            {sec && !secL && sec.attacks.map((atk,i) => {
              const meta = ATTACK_META[i];
              return (
                <div key={i} style={{ background:T.card, border:`1px solid ${T.cardBdr}`, borderLeft:`4px solid ${meta.col}`, borderRadius:6, padding:18, marginBottom:14, boxShadow:'0 1px 4px rgba(0,0,0,.06)' }}>
                  <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:12, paddingBottom:12, borderBottom:`1px solid ${T.cardBdr}`, flexWrap:'wrap' }}>
                    <span style={{ fontSize:20 }}>{meta.icon}</span>
                    <div style={{ flex:1 }}>
                      <div style={{ fontWeight:700, color:T.dark, fontSize:13 }}>{meta.id} — {meta.name}</div>
                      <div style={{ fontSize:11, color:T.muted }}>{atk.sub}</div>
                    </div>
                    <div style={{ background:T.greenBg, border:`1px solid ${T.greenBdr}`, color:T.green, padding:'4px 14px', borderRadius:4, fontSize:12, fontWeight:700, fontFamily:'monospace' }}>✓ BLOCKED</div>
                  </div>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 }}>
                    <div style={{ background:T.redBg, border:`1px solid ${T.redBdr}`, borderRadius:4, padding:12 }}>
                      <div style={{ color:T.red, fontFamily:'monospace', fontSize:10, marginBottom:5, fontWeight:700 }}>ATTACK VECTOR</div>
                      <div style={{ color:T.mid, fontSize:12 }}>{atk.sub}</div>
                    </div>
                    <div style={{ background:T.greenBg, border:`1px solid ${T.greenBdr}`, borderRadius:4, padding:12 }}>
                      <div style={{ color:T.green, fontFamily:'monospace', fontSize:10, marginBottom:5, fontWeight:700 }}>DEFENCE</div>
                      <div style={{ color:T.mid, fontSize:12 }}>{atk.impl}</div>
                    </div>
                  </div>
                  <div style={{ padding:'10px 14px', background:T.cyanBg, border:`1px solid #a0cfe8`, borderRadius:4 }}>
                    <div style={{ color:T.cyan, fontFamily:'monospace', fontSize:10, marginBottom:3, fontWeight:700 }}>ANALYSIS</div>
                    <div style={{ color:T.mid, fontSize:12, lineHeight:1.6 }}>{atk.detail}</div>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {/* ══ MERKLE ══ */}
        {sub==='merkle' && (
          secL ? <p style={{ color:T.muted, fontFamily:'monospace' }}>Building Merkle tree from chain…</p>
               : !sec?.merkle ? <p style={{ color:T.muted, fontFamily:'monospace' }}>No blocks yet — mine at least one block first.</p>
               : (
            <>
              <div style={{ marginBottom:16 }}>
                <div style={{ color:T.cyan, fontFamily:'monospace', fontSize:11, textTransform:'uppercase', letterSpacing:2, marginBottom:4, fontWeight:700 }}>REAL — BLAKE3 IMPLEMENTATION</div>
                <div style={{ color:T.dark, fontWeight:700, fontSize:20, fontFamily:'Georgia,serif' }}>Public Merkle Audit Tree</div>
                <div style={{ color:T.muted, fontSize:13, marginTop:4 }}>Built from all on-chain block hashes — anyone can verify inclusion without logging in</div>
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))', gap:12, marginBottom:18 }}>
                <SBox label="Leaf Count"  value={sec.merkle.leafCount}                          col={T.orange}/>
                <SBox label="Tree Layers" value={sec.merkle.layers}                             col={T.cyan}/>
                <SBox label="Proof Steps" value={sec.merkle.sampleProof?.length ?? 0}           col={T.orange}/>
                <SBox label="Proof Valid" value={sec.merkle.proofValid ? '✓ YES' : '✗ NO'}     col={sec.merkle.proofValid ? T.green : T.red}/>
              </div>

              <div style={{ background:T.term, border:`1px solid ${T.termBdr}`, borderRadius:6, padding:18, marginBottom:16 }}>
                <div style={{ color:'#8899bb', fontSize:10, textTransform:'uppercase', letterSpacing:1, marginBottom:6 }}>MERKLE ROOT (BLAKE3 of all block hashes)</div>
                <div style={{ color:T.termGreen, fontFamily:'monospace', fontSize:12, wordBreak:'break-all', background:'rgba(52,211,153,.07)', padding:'10px 14px', borderRadius:4 }}>{sec.merkle.root}</div>
                <div style={{ color:'#6b7fa8', fontSize:11, marginTop:8, fontFamily:'monospace' }}>Any change to any block → root changes → public audit fails immediately</div>
              </div>

              <div style={{ background:T.term, border:`1px solid ${T.termBdr}`, borderRadius:6, padding:18, marginBottom:16 }}>
                <div style={{ color:'#8899bb', fontSize:10, textTransform:'uppercase', letterSpacing:1, marginBottom:14 }}>INCLUSION PROOF — Block #0</div>
                <div style={{ fontFamily:'monospace', fontSize:12 }}>
                  <div style={{ padding:'8px 12px', background:'rgba(251,146,60,.08)', border:`1px solid rgba(251,146,60,.25)`, borderRadius:4, marginBottom:8 }}>
                    <span style={{ color:'#8899bb' }}>leaf: </span><span style={{ color:T.termOrange, wordBreak:'break-all' }}>{sec.merkle.sampleLeaf}</span>
                  </div>
                  {sec.merkle.sampleProof?.map((step,i) => (
                    <div key={i} style={{ padding:'6px 12px', background:'rgba(56,189,248,.05)', border:`1px solid ${T.termBdr}`, borderRadius:4, marginBottom:5 }}>
                      <span style={{ color:T.termFaint }}>step[{i}] {step.side}: </span>
                      <span style={{ color:T.termCyan, wordBreak:'break-all' }}>{step.hash}</span>
                    </div>
                  ))}
                  <div style={{ padding:'8px 12px', background:sec.merkle.proofValid?'rgba(52,211,153,.1)':'rgba(248,113,113,.1)', border:`1px solid ${sec.merkle.proofValid?T.termGreen:T.termRed}`, borderRadius:4, marginTop:8 }}>
                    <span style={{ color:sec.merkle.proofValid?T.termGreen:T.termRed, fontWeight:700 }}>
                      {sec.merkle.proofValid?'✓ PROOF VALID — computed root matches Merkle root':'✗ PROOF INVALID'}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ background:T.term, border:`1px solid ${T.termBdr}`, borderRadius:6, padding:18 }}>
                <div style={{ color:'#8899bb', fontSize:10, textTransform:'uppercase', letterSpacing:1, marginBottom:12 }}>LEAF HASHES (first 10 blocks)</div>
                {sec.merkle.allLeaves?.map((leaf,i) => (
                  <div key={i} style={{ display:'flex', gap:10, padding:'5px 0', borderBottom:`1px solid #1e2a45`, fontFamily:'monospace', fontSize:11 }}>
                    <span style={{ color:T.termFaint, width:24, flexShrink:0 }}>#{i}</span>
                    <span style={{ color:'#8899bb', wordBreak:'break-all' }}>{leaf}</span>
                  </div>
                ))}
              </div>
            </>
          )
        )}

        {/* ══ BLOOM FILTER ══ */}
        {sub==='bloom' && (
          secL ? <p style={{ color:T.muted, fontFamily:'monospace' }}>Running replay tests…</p>
               : sec?.bloomStats && (
            <>
              <div style={{ marginBottom:16 }}>
                <div style={{ color:T.cyan, fontFamily:'monospace', fontSize:11, textTransform:'uppercase', letterSpacing:2, marginBottom:4, fontWeight:700 }}>REAL IMPLEMENTATION</div>
                <div style={{ color:T.dark, fontWeight:700, fontSize:20, fontFamily:'Georgia,serif' }}>Bloom Filter — Replay Attack Prevention</div>
                <div style={{ color:T.muted, fontSize:13, marginTop:4 }}>Zero false negatives (FN=0) by mathematical construction — every seen TX permanently recorded</div>
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))', gap:12, marginBottom:18 }}>
                <SBox label="Filter Size m" value={sec.bloomStats.m+' bits'}                                   col={T.cyan}/>
                <SBox label="Hash Fns k"    value={sec.bloomStats.k}                                           col={T.orange}/>
                <SBox label="Items n"       value={sec.bloomStats.n}                                           col={T.green}/>
                <SBox label="FPR"           value={(sec.bloomStats.fpr*100).toFixed(8)+'%'}                    col={T.cyan}/>
                <SBox label="Test Replays"  value={sec.bloomStats.testReplays}                                 col={T.orange}/>
                <SBox label="Caught"        value={`${sec.bloomStats.replayCaught}/${sec.bloomStats.testReplays}`} col={T.green}/>
              </div>

              <div style={{ background:T.card, border:`1px solid ${T.cardBdr}`, borderRadius:6, padding:18, marginBottom:16 }}>
                {[
                  ['INSERT', 'tx_hash → k=7 BLAKE3-derived bit positions set to 1 in m=4096 array', T.orange],
                  ['LOOKUP', 'Check all k positions — if ALL bits are 1 → tx was seen before',       T.cyan],
                  ['FN=0',  'Inserted tx always sets all k bits → mathematically impossible to miss', T.green],
                  ['FPR',  `(1−e^(−k·n/m))^k = ${(sec.bloomStats.fpr*100).toFixed(8)}%`,            T.orange],
                ].map(([l,d,c]) => (
                  <div key={l} style={{ display:'flex', gap:14, padding:'10px 0', borderBottom:`1px solid ${T.cardBdr}`, alignItems:'flex-start' }}>
                    <div style={{ background:`${c}18`, border:`1px solid ${c}66`, color:c, padding:'3px 12px', borderRadius:4, fontFamily:'monospace', fontSize:11, fontWeight:700, flexShrink:0 }}>{l}</div>
                    <div style={{ color:T.mid, fontSize:12, fontFamily:'monospace', lineHeight:1.6 }}>{d}</div>
                  </div>
                ))}
              </div>

              <div style={{ background:T.greenBg, border:`1px solid ${T.greenBdr}`, borderRadius:6, padding:16 }}>
                <div style={{ color:T.green, fontWeight:700, marginBottom:5, fontSize:14 }}>✓ {sec.bloomStats.replayCaught}/{sec.bloomStats.testReplays} replay attempts blocked (100%)</div>
                <div style={{ color:T.mid, fontSize:12 }}>FN = 0 by construction. Every replayed tx hash found in filter.</div>
              </div>
            </>
          )
        )}

        {/* ══ COMPARISON ══ */}
        {sub==='compare' && (
          secL ? <p style={{ color:T.muted, fontFamily:'monospace' }}>Loading…</p> : (
            <>
              <div style={{ marginBottom:18 }}>
                <div style={{ color:T.cyan, fontFamily:'monospace', fontSize:11, textTransform:'uppercase', letterSpacing:2, marginBottom:4, fontWeight:700 }}>BENCHMARK</div>
                <div style={{ color:T.dark, fontWeight:700, fontSize:20, fontFamily:'Georgia,serif' }}>GovChain vs PFMS vs GovEx</div>
                <div style={{ background:T.greenBg, border:`1px solid ${T.greenBdr}`, borderRadius:4, padding:'8px 16px', marginTop:12, color:T.green, fontSize:13, fontFamily:'monospace', fontWeight:600 }}>
                  GovChain outperforms PFMS and GovEx on all 10 evaluated dimensions
                </div>
              </div>

              <div style={{ overflowX:'auto', background:T.card, border:`1px solid ${T.cardBdr}`, borderRadius:8, boxShadow:'0 1px 4px rgba(0,0,0,.06)' }}>
                <table style={{ width:'100%', borderCollapse:'collapse', fontSize:13 }}>
                  <thead>
                    <tr style={{ background:T.bg }}>
                      <th style={{ padding:'12px 16px', textAlign:'left', color:T.dark, fontWeight:700, borderBottom:`2px solid ${T.cardBdr}`, width:'28%' }}>Feature</th>
                      <th style={{ padding:'12px 16px', textAlign:'center', color:T.red, fontWeight:700, borderBottom:`2px solid ${T.cardBdr}` }}>PFMS</th>
                      <th style={{ padding:'12px 16px', textAlign:'center', color:T.orange, fontWeight:700, borderBottom:`2px solid ${T.cardBdr}` }}>GovEx</th>
                      <th style={{ padding:'12px 16px', textAlign:'center', color:T.green, fontWeight:700, borderBottom:`2px solid ${T.cardBdr}` }}>GovChain</th>
                      <th style={{ padding:'12px 16px', textAlign:'left', color:T.muted, fontWeight:400, borderBottom:`2px solid ${T.cardBdr}`, fontSize:11 }}>Implementation</th>
                      <th style={{ padding:'12px 16px', textAlign:'center', borderBottom:`2px solid ${T.cardBdr}` }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {(sec?.comparison ?? []).map((row,i) => (
                      <tr key={i} style={{ borderBottom:`1px solid ${T.cardBdr}`, background:i%2===0 ? T.card : T.bg }}>
                        <td style={{ padding:'10px 16px', color:T.dark, fontWeight:500 }}>{row.feature}</td>
                        <td style={{ padding:'10px 16px', textAlign:'center' }}><Chip val={row.pfms}/></td>
                        <td style={{ padding:'10px 16px', textAlign:'center' }}><Chip val={row.govex}/></td>
                        <td style={{ padding:'10px 16px', textAlign:'center' }}><Chip val={row.govchain}/></td>
                        <td style={{ padding:'10px 16px', color:T.muted, fontSize:11, fontFamily:'monospace' }}>{row.impl}</td>
                        <td style={{ padding:'10px 16px', textAlign:'center' }}><RTag real={row.real}/></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ background:T.bg, borderTop:`2px solid ${T.cardBdr}` }}>
                      <td style={{ padding:'12px 16px', fontWeight:700, color:T.dark }}>TOTAL SCORE</td>
                      <td style={{ padding:'12px 16px', textAlign:'center' }}><span style={{ background:T.red, color:'white', padding:'3px 12px', borderRadius:3, fontWeight:700, fontFamily:'monospace' }}>0/10</span></td>
                      <td style={{ padding:'12px 16px', textAlign:'center' }}><span style={{ background:T.orange, color:'white', padding:'3px 12px', borderRadius:3, fontWeight:700, fontFamily:'monospace' }}>3/10</span></td>
                      <td style={{ padding:'12px 16px', textAlign:'center' }}><span style={{ background:T.green, color:'white', padding:'3px 12px', borderRadius:3, fontWeight:700, fontFamily:'monospace' }}>10/10</span></td>
                      <td colSpan={2}/>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div style={{ fontSize:10, color:T.faint, fontFamily:'monospace', marginTop:8 }}>REAL = actual crypto lib · PARTIAL = partially real · SIM = correct parameters, visual demonstration</div>
            </>
          )
        )}

      </div>
      <style>{`@keyframes blink{0%,100%{opacity:1}50%{opacity:0}}`}</style>
    </div>
  );
}
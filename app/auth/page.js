'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

function chkEmail(v) {
  if (!v?.trim()) return 'Email is required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())) return 'Enter a valid email (e.g. name@domain.com)';
  return null;
}
function chkPw(v) {
  if (!v) return { err:'Password is required', score:0, rules:[] };
  const rules = [
    { ok:v.length>=8,           lbl:'8+ chars' },
    { ok:/[A-Z]/.test(v),      lbl:'Uppercase' },
    { ok:/[a-z]/.test(v),      lbl:'Lowercase' },
    { ok:/[0-9]/.test(v),      lbl:'Number' },
    { ok:/[^A-Za-z0-9]/.test(v),lbl:'Special (!@#…)' },
  ];
  const score = rules.filter(r=>r.ok).length;
  const fail  = rules.find(r=>!r.ok);
  return { err:fail?`Must contain: ${fail.lbl}`:null, score, rules, label:['','Weak','Fair','Good','Strong','Very Strong'][score], color:['','#e74c3c','#FF9933','#f1c40f','#2ecc71','#00FF88'][score] };
}

function Err({ msg }) {
  if (!msg) return null;
  return <div style={{ color:'#CC0000',fontSize:11,marginTop:-10,marginBottom:10 }}>⚠ {msg}</div>;
}

export default function AuthPage() {
  const router = useRouter();
  const [mode,setMode]   = useState('login');
  const [form,setForm]   = useState({ name:'',email:'',password:'',role:'company',department:'' });
  const [touched,setT]   = useState({});
  const [loading,setL]   = useState(false);
  const [apiErr,setApiE] = useState('');
  const [keyInfo,setKey] = useState(null);

  const set  = (k,v) => { setForm(f=>({...f,[k]:v})); setT(t=>({...t,[k]:true})); };
  const blur = (k)   => setT(t=>({...t,[k]:true}));

  const emailErr = touched.email    ? chkEmail(form.email) : null;
  const pwR      = chkPw(form.password);
  const pwErr    = touched.password && mode==='register' ? pwR.err : null;

  const ok = () => {
    if (!form.email||!form.password) return false;
    if (chkEmail(form.email)) return false;
    if (mode==='register'&&pwR.err) return false;
    return true;
  };

  async function submit() {
    setT({ email:true,password:true,name:true });
    if (!ok()) return;
    setL(true); setApiE('');
    try {
      const res  = await fetch(mode==='login'?'/api/auth/login':'/api/auth/register',{ method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(form) });
      const data = await res.json();
      if (!res.ok) { setApiE(data.error); return; }
      localStorage.setItem('govchain_token', data.token);
      localStorage.setItem('govchain_user',  JSON.stringify(data.user));
      if (data.privateKey) { localStorage.setItem('govchain_pk', data.privateKey); setKey({ pk:data.privateKey, pub:data.user.publicKey, addr:data.user.address }); }
      else router.push('/dashboard');
    } catch(e) { setApiE(e.message); }
    finally { setL(false); }
  }

  const eBorder = () => emailErr ? '#CC0000' : touched.email&&!emailErr&&form.email ? '#138808' : '#C5D0E8';
  const pBorder = () => pwErr    ? '#CC0000' : touched.password&&!pwR.err&&form.password&&mode==='register' ? '#138808' : '#C5D0E8';

  if (keyInfo) return (
    <div style={{ minHeight:'100vh',background:'#001f5b',display:'flex',alignItems:'center',justifyContent:'center',padding:24 }}>
      <div style={{ background:'white',border:'4px solid #FF6200',borderRadius:4,padding:32,maxWidth:640,width:'100%' }}>
        <div style={{ textAlign:'center',marginBottom:20 }}>
          <div style={{ fontSize:36 }}>⚠️</div>
          <h2 style={{ fontFamily:'Noto Serif,serif',color:'#003087',fontSize:22,marginTop:8 }}>Secure Your Private Key</h2>
          <p style={{ color:'#CC0000',fontWeight:600,fontSize:13,marginTop:4 }}>SHOWN ONLY ONCE — COPY AND SAVE NOW</p>
        </div>
        <div style={{ background:'#0A0F2C',borderRadius:4,padding:16,marginBottom:16 }}>
          {[['Private Key (Ed25519)',keyInfo.pk,'#FF6B6B'],['Public Key (Curve25519)',keyInfo.pub,'#00FF88'],['Wallet Address (BLAKE3)',keyInfo.addr,'#00D4FF']].map(([l,v,c])=>(
            <div key={l} style={{ marginBottom:12 }}>
              <div style={{ color:'#8899BB',fontSize:10,fontFamily:'monospace',textTransform:'uppercase',letterSpacing:1,marginBottom:4 }}>{l}</div>
              <div style={{ color:c,fontFamily:'monospace',fontSize:11,wordBreak:'break-all',background:'rgba(255,255,255,.04)',padding:'8px 10px',borderRadius:2 }}>{v}</div>
            </div>
          ))}
        </div>
        <p style={{ fontSize:12,color:'#5A6A8A',marginBottom:16 }}>Your private key is kept in this browser only. It signs your transactions locally and is NEVER sent to the server.</p>
        <button className="btn btn-navy" style={{ width:'100%' }} onClick={()=>router.push('/dashboard')}>I have saved my key — Continue to Dashboard →</button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight:'100vh',background:'linear-gradient(135deg,#001f5b 0%,#003087 100%)' }}>
      <div style={{ background:'rgba(0,0,0,.3)',padding:'16px 24px',display:'flex',alignItems:'center',gap:12 }}>
        <div style={{ width:48,height:48,background:'white',borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',fontSize:24 }}>🏛️</div>
        <div>
          <div style={{ color:'white',fontFamily:'Noto Serif,serif',fontWeight:700,fontSize:18 }}>Government of India</div>
          <div style={{ color:'rgba(255,255,255,.65)',fontSize:12 }}>GovChain — Blockchain Tender Management System</div>
        </div>
      </div>
      <div className="tricolor" />
      <div style={{ display:'flex',alignItems:'center',justifyContent:'center',padding:'40px 16px',minHeight:'calc(100vh - 110px)' }}>
        <div style={{ width:'100%',maxWidth:480 }}>
          <div style={{ background:'rgba(0,212,255,.06)',border:'1px solid rgba(0,212,255,.2)',borderRadius:4,padding:12,marginBottom:20,fontFamily:'monospace',fontSize:11 }}>
            <div style={{ color:'#00D4FF',fontWeight:700,marginBottom:5 }}>⛓ CRYPTOGRAPHIC STACK</div>
            <div style={{ color:'rgba(255,255,255,.6)',lineHeight:1.8 }}>BLAKE3 · Ed25519 · Curve25519 · ChaCha20-Poly1305 · Proof-of-Work</div>
          </div>
          <div style={{ background:'white',border:'3px solid #FF9933',borderRadius:2,overflow:'hidden' }}>
            <div style={{ display:'flex',borderBottom:'2px solid #E8F0FF' }}>
              {['login','register'].map(m=>(
                <button key={m} onClick={()=>{setMode(m);setApiE('');setT({});}}
                  style={{ flex:1,padding:14,border:'none',background:mode===m?'#003087':'white',color:mode===m?'white':'#003087',fontWeight:600,fontSize:14,cursor:'pointer',fontFamily:'Noto Sans,sans-serif',textTransform:'uppercase',letterSpacing:.5 }}>
                  {m==='login'?'Sign In':'Register'}
                </button>
              ))}
            </div>
            <div style={{ padding:28 }}>
              <div className="gform">
                {mode==='register'&&<>
                  <label>Full Name / Organisation Name</label>
                  <input value={form.name} onChange={e=>set('name',e.target.value)} placeholder="e.g. Ministry of Roads, Infra Corp Ltd"
                    style={{ borderColor:touched.name&&!form.name?'#CC0000':'#C5D0E8' }} />
                  {touched.name&&!form.name&&<Err msg="Name is required"/>}
                  <label>Role</label>
                  <select value={form.role} onChange={e=>set('role',e.target.value)}>
                    <option value="government">Government / Ministry</option>
                    <option value="company">Company / MNC</option>
                    <option value="public">Public / Citizen</option>
                  </select>
                  {form.role==='government'&&<>
                    <label>Department</label>
                    <input value={form.department} onChange={e=>set('department',e.target.value)} placeholder="e.g. Ministry of Road Transport" />
                  </>}
                </>}
                <label>Email Address</label>
                <input type="email" value={form.email} onChange={e=>set('email',e.target.value)} onBlur={()=>blur('email')} placeholder="official@gov.in"
                  style={{ borderColor:eBorder(),boxShadow:emailErr?'0 0 0 3px rgba(204,0,0,.08)':touched.email&&!emailErr&&form.email?'0 0 0 3px rgba(19,136,8,.08)':'none' }} />
                <Err msg={emailErr}/>
                {touched.email&&!emailErr&&form.email&&<div style={{ color:'#138808',fontSize:11,marginTop:-10,marginBottom:10 }}>✓ Valid email format</div>}
                <label>Password</label>
                <input type="password" value={form.password} onChange={e=>set('password',e.target.value)} onBlur={()=>blur('password')} placeholder="••••••••"
                  style={{ borderColor:pBorder() }} />
                {mode==='register'&&form.password&&<>
                  <div className="pw-bar"><div className="pw-bar-fill" style={{ width:`${(pwR.score/5)*100}%`,background:pwR.color||'#e74c3c' }}/></div>
                  <div style={{ display:'flex',justifyContent:'space-between',marginBottom:6 }}>
                    <span style={{ fontSize:11,color:pwR.color,fontWeight:600 }}>{pwR.label||'Too weak'}</span>
                  </div>
                  <div className="pw-rules">
                    {pwR.rules.map(r=>(
                      <span key={r.lbl} className="pw-rule" style={{ background:r.ok?'#E8F5E9':'#FFEBEE',color:r.ok?'#138808':'#CC0000' }}>{r.ok?'✓':'○'} {r.lbl}</span>
                    ))}
                  </div>
                </>}
                <Err msg={pwErr}/>
                {apiErr&&<div className="alert alert-error">⚠ {apiErr}</div>}
                <button className="btn btn-navy" style={{ width:'100%',marginTop:4,opacity:ok()?1:.6,cursor:ok()?'pointer':'not-allowed' }} onClick={submit} disabled={loading||!ok()}>
                  {loading?'Processing…':mode==='login'?'Sign In':'Register & Generate Keys'}
                </button>
                {mode==='register'&&<p style={{ fontSize:11,color:'#5A6A8A',marginTop:10,textAlign:'center' }}>Registration generates a Curve25519/Ed25519 key pair.<br/>Your private key stays in your browser and signs transactions locally — it never reaches our servers.</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

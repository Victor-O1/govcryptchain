'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
export default function Home() {
  const router = useRouter();
  useEffect(() => {
    const u = localStorage.getItem('govchain_user');
    router.push(u ? '/dashboard' : '/auth');
  }, []);
  return (
    <div style={{ display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',background:'#003087',color:'white',flexDirection:'column',gap:14,fontFamily:'Noto Serif,serif' }}>
      <div style={{ fontSize:48 }}>🏛️</div>
      <div style={{ fontSize:20,fontWeight:700 }}>GovChain</div>
      <div style={{ fontSize:13,opacity:.6 }}>Loading…</div>
    </div>
  );
}

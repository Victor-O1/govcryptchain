'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
export default function DashboardRouter() {
  const router = useRouter();
  useEffect(() => {
    const u = JSON.parse(localStorage.getItem('govchain_user')||'null');
    if (!u) { router.push('/auth'); return; }
    router.push(`/dashboard/${u.role}`);
  }, []);
  return (
    <div style={{ display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',background:'#001f5b',color:'white',flexDirection:'column',gap:12,fontFamily:'Noto Serif,serif' }}>
      <div style={{ fontSize:40 }}>⛓️</div>
      <div>Routing to dashboard…</div>
    </div>
  );
}

'use client';
export default function LiveFeed({ connected, events, mode }) {
  return (
    <div className="lf">
      <div className="lf-hdr">
        <div className="lf-dot" style={{ background:connected?'#00FF88':'#FF6B6B' }}/>
        <span>Live Chain Events</span>
        <span style={{ marginLeft:'auto',color:connected?'#00FF88':'#FF6B6B',fontSize:10 }}>WS {connected?'●':'○'}</span>
      </div>
      <div className="lf-body">
        {events.length===0&&<div style={{ color:'#4a5a7a',fontSize:11,fontFamily:'monospace',padding:8 }}>Listening for blockchain events…</div>}
        {events.map((ev,i)=>(
          <div key={i} className="lf-evt">
            <span style={{ color:'#4a5a7a',fontSize:10,float:'right' }}>{ev.time}</span>
            <div className="et">{ev.type}</div>
            {ev.data?.txHash&&<div className="eh">tx: {ev.data.txHash?.slice(0,22)}…</div>}
            {ev.data?.blockIndex!==undefined&&<div style={{ color:'#4a5a7a',fontSize:10 }}>block #{ev.data.blockIndex}</div>}
            {ev.data?.companyName&&<div style={{ color:'rgba(255,255,255,.5)',fontSize:10 }}>{ev.data.companyName}</div>}
            {ev.data?.message&&<div style={{ color:'rgba(255,153,0,.9)',fontSize:10 }}>{ev.data.message}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

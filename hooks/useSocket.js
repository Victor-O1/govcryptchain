'use client';
import { useEffect, useRef, useState, useCallback } from 'react';

const EVENTS = ['TENDER_PUBLISHED','BID_SUBMITTED','CONTRACT_AWARDED','BID_STATUS_UPDATE','TENDER_AWARDED','TENDER_CLOSED','WORK_BUCKET_CREATED','FUND_DECISION','FUND_DECISION_PUBLIC','BLOCK_MINED'];

/**
 * Real-time events over authenticated Socket.IO only.
 * The token is sent in the handshake so the server can decide which private
 * rooms this socket is allowed to join. The old insecure polling fallback
 * (which leaked every event to everyone) has been removed.
 */
export function useSocket(role, userId, token) {
  const sockRef = useRef(null);
  const [connected, setC] = useState(false);
  const [events, setE]    = useState([]);
  const [mode, setM]      = useState('connecting');

  const push = useCallback((type, data) => {
    setE(p => [{ type, data, time:new Date().toLocaleTimeString('en-IN',{ hour12:false }) }, ...p].slice(0, 30));
  }, []);

  useEffect(() => {
    if (!role) return;
    let sock = null;

    (async () => {
      try {
        const { io } = await import('socket.io-client');
        sock = io('/', {
          transports:['websocket','polling'],
          auth:{ token: token || '' },
          reconnectionAttempts: 5,
        });
        sockRef.current = sock;
        sock.on('connect', () => { setC(true); setM('socket'); sock.emit('JOIN_ROOM'); });
        sock.on('disconnect', () => setC(false));
        sock.on('connect_error', () => { setC(false); setM('error'); });
        EVENTS.forEach(ev => sock.on(ev, data => push(ev, data)));
      } catch { setM('error'); }
    })();

    return () => { if (sock) sock.disconnect(); };
  }, [role, userId, token, push]);

  return { socket:sockRef.current, connected, events, mode };
}

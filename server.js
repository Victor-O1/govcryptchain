const { createServer } = require('http');
const { parse }        = require('url');
const next             = require('next');
const { Server }       = require('socket.io');
const jwt              = require('jsonwebtoken');

const dev    = process.env.NODE_ENV !== 'production';
const app    = next({ dev });
const handle = app.getRequestHandler();
const SECRET = process.env.JWT_SECRET || 'govchain-change-in-prod';

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res, parse(req.url, true));
  });

  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
  });
  global._io = io;

  // ── authenticate every socket BEFORE it can join any private room ──
  // A token is required for role/user rooms. Tokenless sockets may still connect
  // and receive only public (global) broadcasts — they are placed in the
  // 'public' room and cannot join 'government' or another user's room.
  io.use((socket, nextFn) => {
    const token  = socket.handshake.auth?.token || socket.handshake.query?.token || '';
    try { socket.data.claims = token ? jwt.verify(token, SECRET) : null; }
    catch { socket.data.claims = null; }
    nextFn();
  });

  io.on('connection', (socket) => {
    const claims = socket.data.claims;

    // Public feed is open to everyone (the transparency portal needs it).
    socket.join('public');

    // A socket may ONLY join the room matching its own verified identity.
    socket.on('JOIN_ROOM', () => {
      if (!claims) return;                 // no token → public only
      if (claims.role)   socket.join(claims.role);
      if (claims.userId) socket.join(claims.userId);
    });
  });

  const PORT = process.env.PORT || 3000;
  httpServer.listen(PORT, () => {
    console.log(`\n🏛️  GovChain running on http://localhost:${PORT}\n`);
  });
});

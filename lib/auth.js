import jwt from 'jsonwebtoken';
const SECRET = process.env.JWT_SECRET || 'govchain-change-in-prod';

export const signToken   = (p) => jwt.sign(p, SECRET, { expiresIn:'24h' });
export const verifyToken = (t) => { try { return jwt.verify(t, SECRET); } catch { return null; } };

export function authMiddleware(req) {
  const auth = req.headers.get?.('authorization') || req.headers['authorization'] || '';
  return auth.startsWith('Bearer ') ? verifyToken(auth.slice(7)) : null;
}

// Used by the Socket.IO server to authenticate a connection before it may join
// any room. Returns the decoded claims or null.
export function verifySocketToken(token) {
  return token ? verifyToken(token) : null;
}

/**
 * Lightweight in-memory sliding-window rate limiter for auth endpoints.
 * Keyed by IP + action. Runs in the long-running node server process.
 * (On a multi-instance/serverless deploy this becomes per-instance; for a real
 * production system you'd back this with Redis — noted in the docs.)
 */
const hits = global._gcRate ?? (global._gcRate = new Map());

export function rateLimit(key, { windowMs = 60_000, max = 10 } = {}) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  return { ok: arr.length <= max, remaining: Math.max(0, max - arr.length), retryAfterMs: windowMs };
}

export function clientIp(req) {
  const h = req.headers;
  const xf = h.get?.('x-forwarded-for') || '';
  return (xf.split(',')[0] || h.get?.('x-real-ip') || 'unknown').trim();
}

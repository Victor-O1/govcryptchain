/**
 * Tiny in-memory TTL cache with manual invalidation.
 * Used to avoid recomputing the full-chain integrity report and Merkle tree on
 * every dashboard load. Lives in the long-running node server process
 * (see server.js). Invalidated whenever a new block is mined.
 */
const store = global._gcCache ?? (global._gcCache = new Map());

export function cacheGet(key, ttlMs) {
  const hit = store.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > ttlMs) { store.delete(key); return null; }
  return hit.value;
}

export function cacheSet(key, value) {
  store.set(key, { value, at: Date.now() });
  return value;
}

export function cacheClear(prefix = '') {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}

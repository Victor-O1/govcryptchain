import { connectDB, Block } from './db.js';
import { createBlock, createGenesisBlock, verifyPoW } from './crypto.js';
import { cacheGet, cacheSet, cacheClear } from './cache.js';

const INTEGRITY_KEY = 'chain:integrity';
const INTEGRITY_TTL = 30_000; // 30s — also invalidated on every new block

export async function getLatestBlock() {
  await connectDB();
  return Block.findOne().sort({ index:-1 }).lean();
}

/**
 * Mine a single-transaction block onto the chain and broadcast BLOCK_MINED.
 * Optionally runs inside a mongoose session for atomicity with the caller's
 * other writes. Invalidates the cached integrity report.
 */
export async function addTransactionToChain(transaction, minedBy = 'system', session = null) {
  await connectDB();
  const latest   = await getLatestBlock();
  const index    = (latest?.index ?? -1) + 1;
  const prevHash = latest?.hash ?? '0'.repeat(64);
  const block    = createBlock(index, [transaction], prevHash, minedBy);
  await Block.create([block], session ? { session } : undefined);
  cacheClear('chain:');
  if (global._io) {
    global._io.emit('BLOCK_MINED', { blockIndex:block.index, hash:block.hash, txType:transaction.type, timestamp:block.timestamp });
  }
  return block;
}

export async function initChain() {
  await connectDB();
  const count = await Block.countDocuments();
  if (count === 0) {
    const genesis = createGenesisBlock();
    await Block.create(genesis);
    cacheClear('chain:');
  }
}

/**
 * Re-verify PoW and hash-linking across the WHOLE chain.
 * Result is cached (30s TTL + invalidated on new block) so repeated dashboard
 * loads don't recompute an O(n) walk every time.
 */
export async function verifyChainIntegrity() {
  await connectDB();
  const cached = cacheGet(INTEGRITY_KEY, INTEGRITY_TTL);
  if (cached) return cached;

  const chain = await Block.find().sort({ index:1 }).lean();
  const results = [];
  for (let i = 1; i < chain.length; i++) {
    const b = chain[i], p = chain[i-1];
    const powValid  = verifyPoW({ index:b.index, transactions:b.transactions, previousHash:b.previousHash, timestamp:b.timestamp, minedBy:b.minedBy }, b.nonce, b.hash, 3);
    const linkValid = b.previousHash === p.hash;
    results.push({ blockIndex:b.index, hash:b.hash, powValid, linkValid, tampered:!powValid||!linkValid });
  }
  const report = { chainLength:chain.length, results, allValid:results.every(r=>!r.tampered) };
  return cacheSet(INTEGRITY_KEY, report);
}

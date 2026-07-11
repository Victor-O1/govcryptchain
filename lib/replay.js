import { ProcessedTx } from './db.js';

/**
 * Records a transaction hash as "seen". Throws REPLAY if it was already recorded.
 * Backed by a unique index, so this is an exact replay guard (no false positives,
 * no false negatives) that also survives restarts and works on serverless.
 * Pass a mongoose `session` to make it part of an atomic transaction.
 */
export async function guardReplay(txHash, type, session = null) {
  try {
    await ProcessedTx.create([{ txHash, type }], session ? { session } : undefined);
  } catch (e) {
    if (e && e.code === 11000) {
      const err = new Error('Replay detected — this transaction was already processed.');
      err.code = 'REPLAY';
      throw err;
    }
    throw e;
  }
}

import mongoose from 'mongoose';
import { supportsTransactions } from './db.js';

/**
 * Run `fn(session)` inside a MongoDB transaction when the deployment supports it
 * (Atlas replica set), otherwise run it without a session (bare mongod).
 * The callback should pass `session` to every write so they commit atomically.
 */
export async function withTx(fn) {
  const canTx = await supportsTransactions();
  if (!canTx) return fn(null);

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await fn(session); });
    return result;
  } finally {
    session.endSession();
  }
}

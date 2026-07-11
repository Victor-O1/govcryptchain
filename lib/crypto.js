/**
 * GOVCHAIN CRYPTOGRAPHIC ENGINE (server side)
 * BLAKE3 · Ed25519 · Curve25519 · ChaCha20-Poly1305 · Proof-of-Work
 *
 * This module is the SERVER's copy. The browser has a matching, byte-compatible
 * copy in lib/clientCrypto.js so that a transaction signed in the browser
 * verifies here without the private key ever leaving the user's device.
 */
import { blake3 }           from '@noble/hashes/blake3';
import { ed25519 }          from '@noble/curves/ed25519';
import { chacha20poly1305 } from '@noble/ciphers/chacha';
import { randomBytes }      from '@noble/hashes/utils';

// ─── helpers ────────────────────────────────────────────────
export const toHex   = (buf) => Buffer.from(buf).toString('hex');
export const fromHex = (hex) => Buffer.from(hex, 'hex');

// ─── BLAKE3 hashing ─────────────────────────────────────────
export function blake3Hash(data) {
  const input = typeof data === 'string' ? data : JSON.stringify(data);
  return toHex(blake3(new TextEncoder().encode(input)));
}

// ─── Ed25519 signing ────────────────────────────────────────
export function signData(hash, privateKeyHex) {
  try {
    const sig = ed25519.sign(new TextEncoder().encode(hash), fromHex(privateKeyHex));
    return toHex(sig);
  } catch { return null; }
}

export function verifySignature(hash, sigHex, pubKeyHex) {
  try {
    return ed25519.verify(fromHex(sigHex), new TextEncoder().encode(hash), fromHex(pubKeyHex));
  } catch { return false; }
}

// ─── Curve25519 key generation ──────────────────────────────
export function generateKeyPair() {
  const privateKey = ed25519.utils.randomPrivateKey();
  const publicKey  = ed25519.getPublicKey(privateKey);
  return {
    privateKey: toHex(privateKey),
    publicKey:  toHex(publicKey),
    address:    blake3Hash(toHex(publicKey)).slice(0, 40),
  };
}

// ─── ChaCha20-Poly1305 encryption ───────────────────────────
function normKey(keyHex) {
  return fromHex(keyHex.padEnd(64, '0').slice(0, 64));
}

/**
 * Department-scoped encryption key.
 * key = BLAKE3(MASTER_SECRET :: dept :: <department>) — first 32 bytes.
 * Only the server knows MASTER_SECRET, so nobody can derive this from public data,
 * and two different departments get two different keys (data separation).
 */
export function deriveDeptKey(department) {
  const master = process.env.ENCRYPTION_SECRET
    || process.env.JWT_SECRET
    || 'govchain-dev-encryption-secret-change-me';
  return blake3Hash(`${master}::dept::${department || 'GENERAL'}`).slice(0, 64);
}

export function encryptData(plaintext, keyHex) {
  const key   = normKey(keyHex);
  const nonce = randomBytes(12);
  const data  = new TextEncoder().encode(
    typeof plaintext === 'string' ? plaintext : JSON.stringify(plaintext)
  );
  const enc = chacha20poly1305(key, nonce).encrypt(data);
  return {
    ciphertext: toHex(enc.slice(0, -16)),
    tag:        toHex(enc.slice(-16)),
    nonce:      toHex(nonce),
  };
}

export function decryptData(ciphertextHex, tagHex, nonceHex, keyHex) {
  try {
    const key      = normKey(keyHex);
    const combined = new Uint8Array([...fromHex(ciphertextHex), ...fromHex(tagHex)]);
    const dec      = chacha20poly1305(key, fromHex(nonceHex)).decrypt(combined);
    return new TextDecoder().decode(dec);
  } catch { return null; }
}

// ─── Transaction ─────────────────────────────────────────────
// Canonical body key order MUST match lib/clientCrypto.js exactly.
export function createTransaction(type, sender, receiver, payload, privateKey) {
  const body = { type, sender, receiver, payload, timestamp: Date.now(), nonce: toHex(randomBytes(8)) };
  const txHash = blake3Hash(body);
  const signature = privateKey ? signData(txHash, privateKey) : null;
  return { ...body, txHash, signature, algorithm: { hashing:'BLAKE3', signing:'Ed25519', keys:'Curve25519' } };
}

/**
 * Verify a transaction built + signed anywhere (browser or server).
 * Recomputes the hash from the RECEIVED body fields (does not rebuild payload),
 * so client and server agree byte-for-byte.
 */
export function verifyTransaction(tx, senderPubKey) {
  if (!tx || typeof tx !== 'object') return { valid:false, reason:'Missing transaction' };
  const recomputed = blake3Hash({
    type:tx.type, sender:tx.sender, receiver:tx.receiver,
    payload:tx.payload, timestamp:tx.timestamp, nonce:tx.nonce,
  });
  if (recomputed !== tx.txHash) return { valid:false, reason:'BLAKE3 hash mismatch — tampered' };
  if (!tx.signature || !senderPubKey) return { valid:false, reason:'Missing signature or public key' };
  if (!verifySignature(tx.txHash, tx.signature, senderPubKey))
    return { valid:false, reason:'Ed25519 signature invalid' };
  return { valid:true };
}

// ─── Proof-of-Work ───────────────────────────────────────────
export function mineBlock(blockData, difficulty = 3) {
  const target = '0'.repeat(difficulty);
  let nonce = 0, hash = '';
  do { hash = blake3Hash({ ...blockData, nonce: ++nonce }); }
  while (!hash.startsWith(target));
  return { nonce, hash, attempts: nonce };
}

export function verifyPoW(blockData, nonce, hash, difficulty = 3) {
  const recomputed = blake3Hash({ ...blockData, nonce });
  return recomputed === hash && hash.startsWith('0'.repeat(difficulty));
}

// ─── Block factory ───────────────────────────────────────────
export function createBlock(index, transactions, previousHash, minedBy = 'system') {
  const blockData = { index, transactions, previousHash, timestamp: Date.now(), minedBy };
  const { nonce, hash, attempts } = mineBlock(blockData);
  return { ...blockData, nonce, hash, miningAttempts: attempts, algorithm: { hashing:'BLAKE3', consensus:'PoW(difficulty=3)' } };
}

export function createGenesisBlock() {
  return createBlock(0, [{ type:'GENESIS', data:'GovChain Tender System v1' }], '0'.repeat(64));
}

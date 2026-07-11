'use client';
/**
 * GOVCHAIN CLIENT CRYPTO (browser side)
 * Byte-compatible twin of lib/crypto.js. Runs entirely in the browser so that
 * the Ed25519 private key is used to sign transactions locally and NEVER travels
 * to the server. The server only ever receives the signed transaction and the
 * public key it already has on file.
 */
import { blake3 }      from '@noble/hashes/blake3';
import { ed25519 }     from '@noble/curves/ed25519';
import { randomBytes } from '@noble/hashes/utils';

// hex helpers that do not depend on Node's Buffer
export const toHex   = (buf) => Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('');
export const fromHex = (hex) => {
  const clean = String(hex || '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
};

export function blake3Hash(data) {
  const input = typeof data === 'string' ? data : JSON.stringify(data);
  return toHex(blake3(new TextEncoder().encode(input)));
}

export function signHash(hashHex, privateKeyHex) {
  const sig = ed25519.sign(new TextEncoder().encode(hashHex), fromHex(privateKeyHex));
  return toHex(sig);
}

/**
 * Build + sign a transaction in the browser.
 * Field order matches lib/crypto.js createTransaction exactly.
 */
export function buildSignedTx({ type, sender, receiver, payload, privateKey }) {
  if (!privateKey) throw new Error('Private key missing — cannot sign. Please re-login and restore your key.');
  const body = {
    type, sender, receiver, payload,
    timestamp: Date.now(),
    nonce: toHex(randomBytes(8)),
  };
  const txHash    = blake3Hash(body);
  const signature = signHash(txHash, privateKey);
  return { ...body, txHash, signature, algorithm: { hashing:'BLAKE3', signing:'Ed25519', keys:'Curve25519' } };
}

// convenient unique ids generated in the browser
export function genId(prefix) {
  const rnd = (globalThis.crypto?.randomUUID?.() || Math.random().toString(16).slice(2)).replace(/-/g, '');
  return `${prefix}-${rnd.slice(0, 8).toUpperCase()}`;
}

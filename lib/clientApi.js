'use client';
import { buildSignedTx, genId } from './clientCrypto.js';

/**
 * One fetch wrapper for every dashboard. It attaches the JWT, parses JSON, and
 * on a 401 (expired/invalid session) it clears local storage and bounces the
 * user to /auth so stale sessions don't silently return empty data.
 */
export async function apiFetch(url, { method = 'GET', body, token } = {}) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type':'application/json', ...(token ? { Authorization:`Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && typeof window !== 'undefined') {
    localStorage.clear();
    window.location.href = '/auth';
    return { error:'Session expired' };
  }
  try { return await res.json(); } catch { return { error:'Bad server response' }; }
}

/**
 * The signing identity pulled from local storage. The private key lives ONLY in
 * the browser; it is used here to sign and never sent to the server.
 */
export function loadIdentity() {
  const user = JSON.parse(localStorage.getItem('govchain_user') || 'null');
  const token = localStorage.getItem('govchain_token') || '';
  const pk = localStorage.getItem('govchain_pk') || '';
  return { user, token, pk };
}

// ── signed-transaction builders (one per on-chain action) ──

export function signTenderTx({ address, pk, tenderId, title, department, maxFund }) {
  return buildSignedTx({
    type:'TENDER_ALLOCATION', sender:address, receiver:'PUBLIC_LEDGER',
    payload:{ tenderId, title, department, maxFund }, privateKey:pk,
  });
}

export function signBidTx({ address, pk, bidId, tenderId, bidAmount, deliveryDays }) {
  return buildSignedTx({
    type:'BID_SUBMISSION', sender:address, receiver:tenderId,
    payload:{ bidId, bidAmount, deliveryDays }, privateKey:pk,
  });
}

export function signAwardTx({ address, pk, tenderId, bidId, awardedAmount, companyAddress }) {
  return buildSignedTx({
    type:'CONTRACT_AWARD', sender:address, receiver:companyAddress,
    payload:{ tenderId, bidId, awardedAmount }, privateKey:pk,
  });
}

export function signBucketTx({ address, pk, bucketId, tenderId, totalFundsRequested, itemCount }) {
  return buildSignedTx({
    type:'WORK_BUCKET_CREATED', sender:address, receiver:tenderId,
    payload:{ bucketId, totalFundsRequested, itemCount }, privateKey:pk,
  });
}

export function signFundTx({ address, pk, decision, bucketId, totalFundsRequested, companyAddress }) {
  return buildSignedTx({
    type: decision === 'APPROVED' ? 'FUND_RELEASED' : 'FUND_REJECTED',
    sender:address, receiver:companyAddress,
    payload:{ bucketId, totalFundsRequested, decision }, privateKey:pk,
  });
}

export { genId };

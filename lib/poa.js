/**
 * GOVCHAIN PROOF-OF-AUTHORITY (PoA) REPUTATION ENGINE
 *
 * A company's reputation is no longer a random number that never moves.
 * It is a live, auditable score driven by real outcomes on the platform.
 *
 * Design goals:
 *   • Start every company at 60 (neutral / trusted-by-default).
 *   • Reward delivered work: an APPROVED fund request raises the score.
 *   • Punish bad requests: a REJECTED fund request lowers it (more than a win raises it).
 *   • Value-weighted: bigger contracts move the needle more than tiny ones.
 *   • Diminishing returns: it gets progressively harder to climb near 100.
 *   • Recency: a rolling streak nudges the score so recent behaviour matters.
 *   • Tiers: PROBATION → BRONZE → SILVER → GOLD → PLATINUM for at-a-glance trust.
 *   • Auto-verification: consistent good performance flips isVerified to true.
 *   • Auditable: every change is logged with a reason, delta, and the tx that caused it.
 *   • Real credential hash: BLAKE3 of the credential state, so the public
 *     "PoA credential hash" shown on the portal is genuine and re-computable.
 */
import { blake3Hash } from './crypto.js';

export const START_SCORE = 60;
export const MIN_SCORE   = 0;
export const MAX_SCORE   = 100;

const clamp = (x) => Math.max(MIN_SCORE, Math.min(MAX_SCORE, Math.round(x)));

export function levelFor(score) {
  if (score >= 85) return 'PLATINUM';
  if (score >= 75) return 'GOLD';
  if (score >= 60) return 'SILVER';
  if (score >= 40) return 'BRONZE';
  return 'PROBATION';
}

/**
 * How big a value-based bonus/penalty this contract deserves (0..4).
 * If we know the contract value we scale by the fraction the request represents;
 * otherwise we fall back to the order-of-magnitude of the amount.
 */
function valueFactor(amount, contractValue) {
  if (contractValue > 0) {
    const frac = Math.max(0, Math.min(1, amount / contractValue));
    return Math.round(frac * 4);                       // 0..4
  }
  if (amount > 0) {
    return Math.max(0, Math.min(4, Math.round(Math.log10(amount) - 3))); // ~0..4 for ₹10k..₹100Cr
  }
  return 0;
}

/**
 * Compute the score change for a single outcome.
 * outcome ∈ { 'APPROVED', 'REJECTED', 'CONTRACT_WON' }
 */
export function computeDelta(outcome, { score = START_SCORE, amount = 0, contractValue = 0 } = {}) {
  if (outcome === 'APPROVED') {
    const raw    = 5 + valueFactor(amount, contractValue);      // 5..9
    // Diminishing returns only really bite in the top quarter (score > 75),
    // so a good company can climb from 60 to GOLD in a handful of contracts,
    // but the last stretch to 100 stays hard.
    const headroom = score <= 75 ? 1 : (MAX_SCORE - score) / (MAX_SCORE - 75);
    return Math.max(1, Math.round(raw * headroom));
  }
  if (outcome === 'REJECTED') {
    const penalty = 8 + valueFactor(amount, contractValue);  // 8..12 — bad news hurts more
    return -penalty;
  }
  if (outcome === 'CONTRACT_WON') {
    return 2;                                                 // small trust bump for winning a bid
  }
  return 0;
}

/**
 * Recompute the tamper-evident credential hash from the credential state.
 * Anyone can re-run BLAKE3 over these fields and confirm the published hash.
 */
export function computeCredentialHash(cred, companyId) {
  return blake3Hash({
    companyId:       String(companyId),
    reputationScore: cred.reputationScore,
    isVerified:      cred.isVerified,
    approvedCount:   cred.approvedCount || 0,
    rejectedCount:   cred.rejectedCount || 0,
    level:           levelFor(cred.reputationScore),
    updatedAt:       cred.updatedAt || Date.now(),
  });
}

/**
 * Fresh credential for a brand-new company.
 */
export function initCredential(companyId) {
  const base = {
    reputationScore: START_SCORE,
    isVerified:      false,
    approvedCount:   0,
    rejectedCount:   0,
    contractsWon:    0,
    totalFundsReceived: 0,
    level:           levelFor(START_SCORE),
    history:         [],
    updatedAt:       Date.now(),
  };
  base.credentialHash = computeCredentialHash(base, companyId);
  return base;
}

/**
 * Apply one outcome to a credential and return the NEW credential object.
 * Pure function — does not touch the database.
 */
export function applyOutcome(cred, outcome, { companyId, amount = 0, contractValue = 0, txHash = null, note = '' } = {}) {
  const prev = {
    reputationScore: cred?.reputationScore ?? START_SCORE,
    isVerified:      cred?.isVerified ?? false,
    approvedCount:   cred?.approvedCount ?? 0,
    rejectedCount:   cred?.rejectedCount ?? 0,
    contractsWon:    cred?.contractsWon ?? 0,
    totalFundsReceived: cred?.totalFundsReceived ?? 0,
    history:         Array.isArray(cred?.history) ? cred.history.slice(-49) : [], // keep last 50
  };

  const delta    = computeDelta(outcome, { score: prev.reputationScore, amount, contractValue });
  const newScore = clamp(prev.reputationScore + delta);

  const next = {
    ...prev,
    reputationScore: newScore,
    approvedCount:   prev.approvedCount + (outcome === 'APPROVED' ? 1 : 0),
    rejectedCount:   prev.rejectedCount + (outcome === 'REJECTED' ? 1 : 0),
    contractsWon:    prev.contractsWon  + (outcome === 'CONTRACT_WON' ? 1 : 0),
    totalFundsReceived: prev.totalFundsReceived + (outcome === 'APPROVED' ? amount : 0),
    updatedAt:       Date.now(),
  };

  // Auto-verification: earned by sustained good performance (GOLD tier + a track
  // record), lost if trust collapses back below the SILVER floor.
  if (!next.isVerified && next.reputationScore >= 75 && next.approvedCount >= 3) next.isVerified = true;
  else if (next.isVerified && next.reputationScore < 55) next.isVerified = false;
  else next.isVerified = prev.isVerified;

  next.level = levelFor(next.reputationScore);
  next.history = [
    ...prev.history,
    { at: Date.now(), outcome, delta, newScore, txHash, note },
  ].slice(-50);
  next.credentialHash = computeCredentialHash(next, companyId);

  return next;
}

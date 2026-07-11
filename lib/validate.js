/**
 * Server-side validation. The UI validates too, but the UI can be bypassed —
 * these checks are the real gate. Every write route calls into here.
 */
export const isNonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;

export function isEmail(v) {
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}

// Same rule the front-end shows: 8+ chars, upper, lower, digit, special.
export function passwordProblem(v) {
  if (typeof v !== 'string' || v.length < 8) return 'Password must be at least 8 characters';
  if (!/[A-Z]/.test(v))       return 'Password must contain an uppercase letter';
  if (!/[a-z]/.test(v))       return 'Password must contain a lowercase letter';
  if (!/[0-9]/.test(v))       return 'Password must contain a number';
  if (!/[^A-Za-z0-9]/.test(v))return 'Password must contain a special character';
  return null;
}

export const isPositiveNumber = (v) => typeof v === 'number' && isFinite(v) && v > 0;
export const isPositiveInt     = (v) => Number.isInteger(v) && v > 0;

// Returns a Response-ready error string, or null if ok. First failure wins.
export function firstError(checks) {
  for (const [ok, message] of checks) if (!ok) return message;
  return null;
}

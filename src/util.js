/* Small shared helpers. Every error the harness raises on purpose is a HarnessError with a code:
   invalid (bad input), forbidden (not allowed for this actor), not_found, conflict, blocked (a rule stops it). */
export class HarnessError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'HarnessError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

export function fail(code, message, details) {
  throw new HarnessError(code, message, details);
}

export function need(condition, message, code = 'invalid') {
  if (!condition) fail(code, message);
}

export const OWNER = 'owner';
export const SYSTEM = 'system';
export const AGENT_ID = /^[a-z][a-z0-9-]{1,31}$/;
export const DOC_ID = /^[a-z][a-z0-9-]{0,39}$/;

/** Trimmed text, cut to max characters. Anything that isn't a string becomes ''. */
export function clean(value, max = 4000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function filled(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function list(value) {
  return Array.isArray(value) ? value : value == null ? [] : [value];
}

export function percent(x, digits = 1) {
  if (x == null || !Number.isFinite(x)) return 'n/a';
  return (x * 100).toFixed(digits) + '%';
}

export function points(x, digits = 1) {
  if (x == null || !Number.isFinite(x)) return 'n/a';
  const v = (x * 100).toFixed(digits);
  return (x > 0 ? '+' : '') + v + ' points';
}

/** An amount of money, like €12.50 or -€300.00. */
export function money(x, currency = 'EUR', digits = 2) {
  if (x == null || !Number.isFinite(x)) return 'n/a';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);
  } catch {
    return `${x.toFixed(digits)} ${currency}`;
  }
}

/** Money per unit, like €0.042: small amounts get a third decimal. */
export function perUnit(x, currency = 'EUR') {
  return money(x, currency, x != null && x !== 0 && Math.abs(x) < 1 ? 3 : 2);
}

export function dayOf(iso) {
  return String(iso).slice(0, 10);
}

export function plural(n, word, many = word + 's') {
  return `${n.toLocaleString('en-US')} ${n === 1 ? word : many}`;
}

/** Deterministic random numbers for simulations and tests. */
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

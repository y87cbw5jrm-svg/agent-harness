/* Statistics for forecasts and A/B tests. No dependencies; accurate to about 1e-7. */

/** Complementary error function (Numerical Recipes erfcc, fractional error below 1.2e-7). */
export function erfc(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

export function normCdf(z) {
  return 0.5 * erfc(-z / Math.SQRT2);
}

/** Inverse of the standard normal CDF (Acklam's algorithm plus one Halley step). */
export function normInv(p) {
  if (!(p > 0 && p < 1)) throw new RangeError('p must be strictly between 0 and 1');
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const low = 0.02425;
  let x;
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - low) {
    const q = p - 0.5, r = q * q;
    x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const e = normCdf(x) - p;
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2);
  return x - u / (1 + x * u / 2);
}

function checkRate(p, name) {
  if (!(p > 0 && p < 1)) throw new RangeError(`${name} must be a rate strictly between 0 and 1`);
}

/** Visitors needed per version to detect a change from p1 to p2 (two-sided test of two proportions). */
export function sampleSize(p1, p2, { alpha = 0.05, power = 0.8 } = {}) {
  checkRate(p1, 'The baseline');
  checkRate(p2, 'The target');
  if (p1 === p2) throw new RangeError('The baseline and target must differ');
  const za = normInv(1 - alpha / 2);
  const zb = normInv(power);
  const mid = (p1 + p2) / 2;
  const top = za * Math.sqrt(2 * mid * (1 - mid)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  return Math.ceil((top * top) / ((p1 - p2) ** 2));
}

/** Smallest change from p1 (in the given direction) that n visitors per version can detect, or null. */
export function minDetectable(p1, n, { alpha = 0.05, power = 0.8, direction = 1 } = {}) {
  checkRate(p1, 'The baseline');
  const room = direction > 0 ? 1 - p1 : p1;
  let lo = 0, hi = room * 0.999999;
  if (sampleSize(p1, p1 + direction * hi, { alpha, power }) > n) return null;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (sampleSize(p1, p1 + direction * mid, { alpha, power }) <= n) hi = mid; else lo = mid;
  }
  return hi;
}

/** Two-proportion z-test of version 2 against version 1, with a confidence interval for the difference. */
export function twoProportion(x1, n1, x2, n2, { alpha = 0.05 } = {}) {
  if (!(n1 > 0 && n2 > 0)) throw new RangeError('Both versions need visitors');
  const p1 = x1 / n1, p2 = x2 / n2, diff = p2 - p1;
  const pooled = (x1 + x2) / (n1 + n2);
  const se0 = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  const z = se0 > 0 ? diff / se0 : 0;
  const p = se0 > 0 ? erfc(Math.abs(z) / Math.SQRT2) : 1;
  const se = Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  const zc = normInv(1 - alpha / 2);
  return { p1, p2, diff, z, p, ci: [diff - zc * se, diff + zc * se] };
}

/** Wilson score interval for a proportion. */
export function wilson(x, n, confidence = 0.95) {
  if (!(n > 0)) return [0, 1];
  const z = normInv(1 - (1 - confidence) / 2);
  const ph = x / n;
  const denom = 1 + (z * z) / n;
  const centre = (ph + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((ph * (1 - ph)) / n + (z * z) / (4 * n * n))) / denom;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

/** Brier score: (probability − outcome)². 0 is perfect, 0.25 is a 50% guess. */
export function brier(p, outcome) {
  return (p - outcome) ** 2;
}

export function mean(values) {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

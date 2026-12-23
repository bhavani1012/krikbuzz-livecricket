/**
 * Convert a legal ball count into standard cricket overs notation (e.g. 7 -> "1.1").
 */
export function formatOvers(legalBalls) {
  const safe = Number.isFinite(Number(legalBalls)) ? Math.max(0, Number(legalBalls)) : 0;
  const completed = Math.floor(safe / 6);
  const remainder = safe % 6;
  return `${completed}.${remainder}`;
}

/**
 * Format run rate cleanly to 2 decimal places.
 */
export function formatRunRate(rate) {
  const value = Number(rate);
  if (!Number.isFinite(value)) return '0.00';
  return value.toFixed(2);
}

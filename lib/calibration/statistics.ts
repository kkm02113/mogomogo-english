export function round(value: number, places = 6): number {
  return Number(value.toFixed(places));
}

export function percentile(values: readonly (number | null)[], p: number): number | null {
  if (!Number.isFinite(p) || p < 0 || p > 100) throw new RangeError('INVALID_PERCENTILE');
  const sorted = values.filter((value): value is number => value !== null).sort((a, b) => a - b);
  if (sorted.some((value) => !Number.isFinite(value))) throw new RangeError('INVALID_SAMPLE');
  if (!sorted.length) return null;
  const index = ((sorted.length - 1) * p) / 100;
  const lower = Math.floor(index);
  return round(sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower));
}

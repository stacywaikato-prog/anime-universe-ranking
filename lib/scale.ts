/** Power Index helpers shared by server and client. Mirrors worker/model.py. */
export const PI_PER_THETA = 5;

export const CLASSES: [number, string][] = [
  [0, 'Human'], [10, 'Street'], [20, 'Building'], [30, 'City'], [40, 'Continent'], [50, 'Planet'],
  [60, 'Star'], [70, 'Galaxy'], [80, 'Universe'], [90, 'Multiverse'], [97, 'Outerversal'],
];

export function classOf(pi: number): string {
  let name = CLASSES[0][1];
  for (const [lo, label] of CLASSES) if (pi >= lo) name = label;
  return name;
}

export const sigmaOf = (low: number, high: number) => (high - low) / (2 * 1.2816);

/**
 * Probability that A beats B in a straight fight, from the two posteriors.
 * Logistic in the theta gap, flattened by the combined uncertainty (probit approximation).
 */
export function winProbability(a: { mu: number; sigma: number }, b: { mu: number; sigma: number }): number {
  const gap = (a.mu - b.mu) / PI_PER_THETA;
  const s2 = (a.sigma ** 2 + b.sigma ** 2) / PI_PER_THETA ** 2;
  return 1 / (1 + Math.exp(-gap / Math.sqrt(1 + (Math.PI * s2) / 8)));
}

export function confidenceLabel(c: number): 'High' | 'Medium' | 'Low' {
  return c >= 0.85 ? 'High' : c >= 0.7 ? 'Medium' : 'Low';
}

export const fmt = (n: number | null | undefined, digits = 1) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(digits);

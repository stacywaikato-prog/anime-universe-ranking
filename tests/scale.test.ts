import { describe, expect, it } from 'vitest';
import { classOf, confidenceLabel, winProbability } from '../lib/scale';

describe('Power Index scale', () => {
  it('maps scores to classes', () => {
    expect(classOf(5)).toBe('Human');
    expect(classOf(55)).toBe('Planet');
    expect(classOf(97)).toBe('Outerversal');
  });
  it('gives about 88% for a one-class gap with no uncertainty', () => {
    expect(winProbability({ mu: 60, sigma: 0 }, { mu: 50, sigma: 0 })).toBeCloseTo(0.881, 2);
  });
  it('pulls odds toward 50% when uncertain', () => {
    const sure = winProbability({ mu: 60, sigma: 1 }, { mu: 50, sigma: 1 });
    const unsure = winProbability({ mu: 60, sigma: 12 }, { mu: 50, sigma: 12 });
    expect(unsure).toBeLessThan(sure);
    expect(unsure).toBeGreaterThan(0.5);
  });
  it('is symmetric', () => {
    const a = { mu: 70, sigma: 4 }, b = { mu: 64, sigma: 6 };
    expect(winProbability(a, b) + winProbability(b, a)).toBeCloseTo(1, 10);
  });
  it('labels confidence', () => {
    expect(confidenceLabel(0.9)).toBe('High');
    expect(confidenceLabel(0.75)).toBe('Medium');
    expect(confidenceLabel(0.5)).toBe('Low');
  });
});

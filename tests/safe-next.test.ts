import { describe, expect, it } from 'vitest';
import { safeNext } from '../lib/safe-next';

describe('safeNext', () => {
  it('keeps paths on this site', () => {
    expect(safeNext('/vote')).toBe('/vote');
    expect(safeNext('/c/goku?tab=feats')).toBe('/c/goku?tab=feats');
  });
  it('blocks addresses that lead to another website', () => {
    for (const bad of ['//evil.com', '/\\evil.com', '/\\/evil.com', 'https://evil.com', 'evil.com', '/\tevil', '', null, undefined]) {
      expect(safeNext(bad as string)).toBe('/');
    }
  });
  it('never resolves to another host', () => {
    for (const bad of ['/\\evil.com', '/\\\\evil.com']) {
      expect(new URL(safeNext(bad), 'https://www.animepowerindex.xyz').host).toBe('www.animepowerindex.xyz');
    }
  });
});

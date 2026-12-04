import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase/browser', () => ({ supabaseBrowser: () => { throw new Error('not used'); } }));
const { isSignInError } = await import('../lib/client');

describe('isSignInError', () => {
  it('treats our own sign-in error as needing sign-in', () => {
    expect(isSignInError({ code: '28000', message: 'sign in to vote' })).toBe(true);
  });
  it('treats a signed-out visitor being refused a function as needing sign-in', () => {
    expect(isSignInError({ code: '42501', message: 'permission denied for function cast_vote' })).toBe(true);
  });
  it('leaves other refusals alone', () => {
    expect(isSignInError({ code: '42501', message: 'not allowed' })).toBe(false);
    expect(isSignInError({ code: '23514', message: 'check failed' })).toBe(false);
  });
});

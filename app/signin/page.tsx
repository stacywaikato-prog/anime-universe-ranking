import Link from 'next/link';
import type { Metadata } from 'next';
import { SignInButtons } from '@/components/account';
import { IS_LIVE } from '@/lib/config';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

const REASONS: Record<string, string> = {
  vote: 'Sign in to vote. Your picks count toward the Fan Vote leaderboard and build your own ranking.',
  post: 'Sign in to start a thread.',
  reply: 'Sign in to reply.',
  report: 'Sign in to report a post.',
  rank: 'Sign in to make and save your own rankings.',
  feat: 'Sign in to submit a feat.',
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; reason?: string }> }) {
  const sp = await searchParams;
  const next = sp.next?.startsWith('/') && !sp.next.startsWith('//') ? sp.next : '/';
  return (
    <div className="mx-auto max-w-sm space-y-6 text-center">
      <h1 className="text-5xl sm:text-6xl">Sign in</h1>
      {sp.reason && REASONS[sp.reason] && <p className="caption-box p-3 font-bold" role="status">{REASONS[sp.reason]}</p>}
      <p className="text-muted">Signing in lets your votes count toward the global ranking and saves your rankings to your account. No passwords.</p>
      {sp.error && <p className="text-sm text-bad" role="alert">Sign-in did not complete. Please try again.</p>}
      {IS_LIVE ? <SignInButtons next={next} /> : <p className="card p-4 text-sm text-muted">Sign-in is switched off in demo mode.</p>}
      <p className="text-sm text-muted">By signing in you confirm you&apos;re 13 or older and agree to the <Link className="link" href="/terms">Terms of Use</Link> and{' '}
        <Link className="link" href="/rules">forum rules</Link>.</p>
    </div>
  );
}

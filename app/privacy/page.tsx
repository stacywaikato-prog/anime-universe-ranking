import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Privacy' };

export default function Privacy() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-muted">
      <h1 className="text-3xl font-bold tracking-tight text-ink">Privacy</h1>
      <p>We store what we need to count your votes fairly: your sign-in identity from Discord or Google, your votes, rankings,
        submitted evidence and comments, and a trust score computed from your account&apos;s activity. We do not sell data or use it to train models.</p>
      <p>Your votes are private. Only totals are shown. Rankings are private unless you make them unlisted (link only) or public.</p>
      <p>You can download everything we hold about you, or delete your account and all of it, from your <Link className="link" href="/account">account page</Link>.
        This follows the New Zealand Privacy Act 2020 and the GDPR.</p>
      <p>Analytics, if enabled, record page views and feature use without advertising cookies.</p>
    </article>
  );
}

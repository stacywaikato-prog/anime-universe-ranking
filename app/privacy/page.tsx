import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Privacy' };

export default function Privacy() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-muted">
      <h1 className="text-5xl sm:text-6xl">Privacy</h1>
      <p>We store what we need to count your votes fairly: your sign-in identity from Discord or Google, your votes, rankings,
        submitted evidence, comments, forum posts, your profile, and a trust score computed from your account&apos;s activity. We do not sell data or use it to train models.</p>
      <p>Your individual votes are private. Others see totals, and your public profile shows how many votes you have cast, the
        characters you pick most often, and the ranking worked out from your votes, which others can compare with theirs. You can
        hide your ranking on your profile settings; your individual votes are never shown either way. Rankings are private unless you make them unlisted (link only) or public.</p>
      <p>Your profile (display name, handle, picture from Discord or Google, bio and favourite series) and your forum posts are public.
        Your email address is never shown.</p>
      <p>You can download everything we hold about you, or delete your account, from your <Link className="link" href="/account">account page</Link>.
        Deleting removes your profile, rankings, forum threads and posts (including replies in your threads), and evidence still under review.
        Your votes and any evidence already approved stay, because they are part of the published rankings, but they are permanently
        unlinked from you: they are moved to a random id that cannot be traced back to you.
        This follows the New Zealand Privacy Act 2020 and the GDPR.</p>
      <p>Analytics, if enabled, record page views and feature use without advertising cookies.</p>
      <p className="text-sm text-muted">See also the <Link className="link" href="/terms">Terms of Use</Link>.</p>
    </article>
  );
}

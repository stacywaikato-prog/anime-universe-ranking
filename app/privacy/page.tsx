import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Privacy' };

export default function Privacy() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-muted">
      <h1 className="text-5xl sm:text-6xl">Privacy</h1>
      <p>We store what we need to count your votes fairly: your sign-in identity from Discord or Google, your votes, rankings,
        submitted evidence, comments, forum posts, your profile, and a trust score computed from your account&apos;s activity. We do not sell data or use it to train models.</p>
      <p>Your individual votes are private. Others see totals, and your public profile shows how many votes you have cast and the
        characters you pick most often. Rankings are private unless you make them unlisted (link only) or public.</p>
      <p>Your profile (display name, handle, picture from Discord or Google, bio and favourite series) and your forum posts are public.
        Your email address is never shown.</p>
      <p>You can download everything we hold about you, or delete your account and all of it, from your <Link className="link" href="/account">account page</Link>.
        This follows the New Zealand Privacy Act 2020 and the GDPR.</p>
      <p>Analytics, if enabled, record page views and feature use without advertising cookies.</p>
    </article>
  );
}

'use client';
import Link from 'next/link';

// Shown when a page throws (e.g. the database is briefly unreachable) instead of a blank screen.
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="text-muted">This page couldn&apos;t load. It&apos;s usually temporary.</p>
      <div className="flex justify-center gap-3">
        <button type="button" className="btn-primary" onClick={() => reset()}>Try again</button>
        <Link className="btn-ghost" href="/">Go home</Link>
      </div>
    </div>
  );
}

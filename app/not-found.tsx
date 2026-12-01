import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-5xl sm:text-6xl">Not found</h1>
      <p className="text-muted">That page or character isn&apos;t here. It may have been renamed.</p>
      <Link className="btn-primary" href="/leaderboard">Go to the leaderboard</Link>
    </div>
  );
}

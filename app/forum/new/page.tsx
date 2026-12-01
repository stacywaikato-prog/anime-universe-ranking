import type { Metadata } from 'next';
import Link from 'next/link';
import { NewThreadForm } from '@/components/forum';
import { FORUM_CATEGORIES, type ForumCategory } from '@/lib/social';

export const metadata: Metadata = { title: 'Start a thread', robots: { index: false } };

export default async function NewThread({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  const initial = (FORUM_CATEGORIES.some(([k]) => k === c) ? c : 'general') as ForumCategory;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <p><Link className="link" href="/forum">Back to the forum</Link></p>
      <h1 className="text-5xl sm:text-6xl">Start a thread</h1>
      <p className="caption-box text-sm">Keep it about the characters, not the people. Spoilers: say which arc in the title.</p>
      <NewThreadForm initialCategory={initial} />
    </div>
  );
}

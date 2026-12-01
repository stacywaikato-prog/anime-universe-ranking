'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { NeedsSignIn } from '@/lib/client';
import {
  FORUM_CATEGORIES, createThread, replyToThread, reportContent, setForumStatus, setThreadFlags, type ForumCategory,
} from '@/lib/social';

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signIn, setSignIn] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) {
      if (e instanceof NeedsSignIn) setSignIn(true);
      else setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally { setBusy(false); }
  };
  return { busy, error, signIn, run };
}

export function NewThreadForm({ initialCategory }: { initialCategory: ForumCategory }) {
  const router = useRouter();
  const { busy, error, signIn, run } = useAction();
  const [category, setCategory] = useState<ForumCategory>(initialCategory);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  return (
    <form className="card space-y-4 p-5" onSubmit={(e) => {
      e.preventDefault();
      void run(async () => { const id = await createThread(category, title, body); router.push(`/forum/t/${id}`); });
    }}>
      <label className="block space-y-1"><span className="font-bold">Category</span>
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value as ForumCategory)}>
          {FORUM_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
      <label className="block space-y-1"><span className="font-bold">Title</span>
        <input className="input" value={title} required minLength={3} maxLength={120} onChange={(e) => setTitle(e.target.value)}
          placeholder="Goku vs Saitama: who actually wins?" /></label>
      <label className="block space-y-1"><span className="font-bold">Post</span>
        <textarea className="input min-h-40" value={body} required maxLength={5000} onChange={(e) => setBody(e.target.value)}
          placeholder="Make your case. Feats and chapters help." />
        <span className="block text-right text-xs text-muted">{body.length}/5000</span></label>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn-primary" disabled={busy}>{busy ? 'Posting…' : 'Post thread'}</button>
        {signIn && <p className="font-bold">You need to <Link className="link" href="/signin?next=/forum/new">sign in</Link> to post.</p>}
        {error && <p role="alert" className="font-bold text-bad">{error}</p>}
      </div>
    </form>
  );
}

export function ReplyForm({ threadId, locked }: { threadId: number; locked: boolean }) {
  const router = useRouter();
  const { busy, error, signIn, run } = useAction();
  const [body, setBody] = useState('');
  if (locked) return <p className="caption-box">This thread is locked. No new replies.</p>;
  return (
    <form className="card space-y-3 p-5" onSubmit={(e) => {
      e.preventDefault();
      void run(async () => { await replyToThread(threadId, body); setBody(''); router.refresh(); });
    }}>
      <label className="block space-y-1"><span className="font-display text-2xl tracking-wide">Your reply</span>
        <textarea className="input min-h-28" value={body} required maxLength={5000} onChange={(e) => setBody(e.target.value)} /></label>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn-primary" disabled={busy || !body.trim()}>{busy ? 'Posting…' : 'Post reply'}</button>
        {signIn && <p className="font-bold">You need to <Link className="link" href={`/signin?next=/forum/t/${threadId}`}>sign in</Link> to reply.</p>}
        {error && <p role="alert" className="font-bold text-bad">{error}</p>}
      </div>
    </form>
  );
}

/** Delete (own), hide/restore (moderator) and report, for one thread or post. */
export function PostActions({ kind, id, mine, canModerate, status }: {
  kind: 'thread' | 'post'; id: number; mine: boolean; canModerate: boolean; status: string;
}) {
  const router = useRouter();
  const { busy, error, signIn, run } = useAction();
  const [reported, setReported] = useState(false);
  const btn = 'cursor-pointer text-sm font-bold underline decoration-2 underline-offset-2 hover:text-accent disabled:opacity-50';
  return (
    <div className="flex flex-wrap items-center gap-4">
      {mine && status === 'visible' && (
        <button type="button" className={btn} disabled={busy} onClick={() => {
          if (!confirm(`Delete this ${kind}? This can't be undone.`)) return;
          void run(async () => { await setForumStatus(kind, id, 'deleted'); if (kind === 'thread') router.push('/forum'); else router.refresh(); });
        }}>Delete</button>
      )}
      {canModerate && (
        <button type="button" className={btn} disabled={busy} onClick={() => void run(async () => {
          await setForumStatus(kind, id, status === 'visible' ? 'hidden' : 'visible'); router.refresh();
        })}>{status === 'visible' ? 'Hide' : 'Restore'}</button>
      )}
      {!mine && status === 'visible' && (reported
        ? <span className="text-sm text-muted">Reported. Thanks.</span>
        : <button type="button" className={btn} disabled={busy} onClick={() => {
            const reason = prompt('What is wrong with this post? (3–500 characters)');
            if (!reason || reason.trim().length < 3) return;
            void run(async () => { await reportContent(kind === 'thread' ? 'forum_thread' : 'forum_post', id, reason.trim()); setReported(true); });
          }}>Report</button>)}
      {signIn && <span className="text-sm"><Link className="link" href="/signin">Sign in</Link> first.</span>}
      {error && <span role="alert" className="text-sm font-bold text-bad">{error}</span>}
    </div>
  );
}

export function ThreadFlags({ id, locked, pinned }: { id: number; locked: boolean; pinned: boolean }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="btn-ghost" disabled={busy}
        onClick={() => void run(async () => { await setThreadFlags(id, !locked, pinned); router.refresh(); })}>{locked ? 'Unlock' : 'Lock'} thread</button>
      <button type="button" className="btn-ghost" disabled={busy}
        onClick={() => void run(async () => { await setThreadFlags(id, locked, !pinned); router.refresh(); })}>{pinned ? 'Unpin' : 'Pin'} thread</button>
      {error && <span role="alert" className="text-sm font-bold text-bad">{error}</span>}
    </div>
  );
}

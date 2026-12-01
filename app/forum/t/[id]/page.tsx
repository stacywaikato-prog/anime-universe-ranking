import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PostActions, ReplyForm, ThreadFlags } from '@/components/forum';
import { UserAvatar } from '@/components/nav';
import { authorName, categoryLabel, timeAgo, type Author } from '@/lib/social';
import { forumThread } from '@/lib/social-server';

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const id = Number((await params).id);
  const t = Number.isSafeInteger(id) ? await forumThread(id).catch(() => null) : null;
  return t ? { title: t.title, description: t.body.slice(0, 160) } : { title: 'Thread not found', robots: { index: false } };
}

function Speaker({ author, at, children, op = false }: { author: Author; at: string; children: React.ReactNode; op?: boolean }) {
  const name = authorName(author);
  return (
    <div className="flex gap-4">
      <div className="w-14 shrink-0 text-center sm:w-20">
        {author ? <Link href={`/u/${author.handle}`} aria-label={`${name}'s profile`}><UserAvatar src={author.avatar_url} name={name} size={56} /></Link>
          : <UserAvatar src={null} name="?" size={56} />}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          {author ? <Link href={`/u/${author.handle}`} className="font-bold hover:underline">{name}</Link> : <span className="font-bold">{name}</span>}
          {op && <span className="bg-accent px-1.5 text-xs font-bold text-accent-ink">Original poster</span>}
          {author && author.role !== 'member' && <span className="bg-ink px-1.5 text-xs font-bold text-bg">{author.role === 'admin' ? 'Admin' : 'Moderator'}</span>}
          <span className="text-muted">{timeAgo(at)}</span>
        </p>
        {children}
      </div>
    </div>
  );
}

export default async function ThreadPage({ params }: { params: Params }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const t = await forumThread(id);
  if (!t) notFound();
  const opHandle = t.author?.handle;

  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-3">
        <p className="text-sm"><Link className="link" href="/forum">Forum</Link> / <Link className="link" href={`/forum?c=${t.category}`}>{categoryLabel(t.category)}</Link></p>
        <h1 className="text-4xl break-words sm:text-5xl">{t.title}</h1>
        {(t.locked || t.pinned || t.status !== 'visible') && (
          <p className="flex gap-2 text-xs font-bold">
            {t.pinned && <span className="bg-accent px-1.5 text-accent-ink">Pinned</span>}
            {t.locked && <span className="border border-ink px-1.5">Locked</span>}
            {t.status !== 'visible' && <span className="bg-ink px-1.5 text-bg">Hidden from others ({t.status})</span>}
          </p>
        )}
        {t.can_moderate && <ThreadFlags id={t.id} locked={t.locked} pinned={t.pinned} />}
      </header>

      <Speaker author={t.author} at={t.created_at} op>
        <div className="bubble whitespace-pre-wrap break-words text-lg">{t.body}</div>
        <PostActions kind="thread" id={t.id} mine={t.is_mine} canModerate={t.can_moderate} status={t.status} />
      </Speaker>

      <section aria-label="Replies" className="space-y-6">
        <h2 className="text-3xl">{t.posts.length} {t.posts.length === 1 ? 'reply' : 'replies'}</h2>
        {t.posts.map((p) => (
          <div key={p.id} id={`post-${p.id}`} className="scroll-mt-24"><Speaker author={p.author} at={p.created_at} op={!!opHandle && p.author?.handle === opHandle}>
            {p.status === 'visible'
              ? <div className="bubble whitespace-pre-wrap break-words">{p.body}</div>
              : <div className="bubble tone-light text-muted">{p.body ? <><b>Hidden:</b> {p.body}</> : 'This reply was removed.'}</div>}
            <PostActions kind="post" id={p.id} mine={p.is_mine} canModerate={t.can_moderate} status={p.status} />
          </Speaker></div>
        ))}
      </section>

      <ReplyForm threadId={t.id} locked={t.locked} />
    </article>
  );
}

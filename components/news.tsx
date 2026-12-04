import Link from 'next/link';
import { ago, type NewsItem } from '@/lib/news';

type CharRef = { id: number; slug: string; name: string };

/** News stories as a list: headline links to the publisher; tags link to our character pages. */
export function NewsList({ items, characters, compact = false }: { items: NewsItem[]; characters: CharRef[]; compact?: boolean }) {
  const byId = new Map(characters.map((c) => [c.id, c]));
  return (
    <ul className="card divide-y divide-rule">
      {items.map((n) => {
        const tagged = n.character_ids.map((id) => byId.get(id)).filter(Boolean) as CharRef[];
        return (
          <li key={n.id} className="space-y-1.5 px-4 py-3">
            <p className="flex flex-wrap items-center gap-2 text-xs">
              <span className="bg-ink px-1.5 py-0.5 font-bold text-bg">{n.source}</span>
              <time dateTime={n.published_at} className="text-muted">{ago(n.published_at)}</time>
            </p>
            <a href={n.url.startsWith('http') ? n.url : `https://tbcpl.lol/${n.url}`} target="_blank" rel="noopener noreferrer" className="block font-bold leading-snug hover:text-accent hover:underline">
              {n.title}<span className="sr-only"> (opens {n.source})</span>
            </a>
            {!compact && n.summary && <p className="text-sm text-muted">{n.summary}</p>}
            {tagged.length > 0 && (
              <p className="flex flex-wrap gap-1.5">
                {tagged.slice(0, 6).map((c) => (
                  <Link key={c.id} href={`/c/${c.slug}`} className="chip py-0.5 hover:bg-raised">{c.name}</Link>
                ))}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

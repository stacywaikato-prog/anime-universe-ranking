'use client';
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { deleteRanking, getMyRanking, NeedsSignIn, rankingHistory, saveRanking } from '@/lib/client';
import { IS_LIVE } from '@/lib/config';
import { TIERS, type Ranking, type Tier, type VersionRef } from '@/lib/types';
import { Avatar } from './ui';

type Item = { ref: VersionRef; tier: Tier | null };

function Row({ item, index, total, globalRank, onMove, onRemove }: {
  item: Item; index: number; total: number; globalRank: number | undefined;
  onMove: (from: number, to: number) => void; onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.ref.id });
  const diff = globalRank ? globalRank - (index + 1) : null;
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`card flex items-center gap-2 p-2 ${isDragging ? 'z-10 border-accent' : ''}`}>
      <button type="button" className="btn-ghost cursor-grab touch-none px-2" aria-label={`Drag ${item.ref.name}. Use space then arrow keys.`}
        {...attributes} {...listeners}>⠿</button>
      <span className="w-7 text-right font-semibold tabular text-muted">{index + 1}</span>
      <Avatar name={item.ref.name} src={item.ref.image_url} size={28} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{item.ref.name}</span>
        <span className="block truncate text-xs text-faint">{item.ref.universe} · {item.ref.label}</span>
      </span>
      {globalRank && (
        <span className="hidden text-xs text-faint sm:block" title="Global rank, and how far yours differs">
          global #{globalRank}{diff ? <span className={diff > 0 ? 'text-good' : 'text-bad'}> ({diff > 0 ? '+' : ''}{diff})</span> : null}
        </span>
      )}
      <div className="flex">
        <button type="button" className="btn-ghost px-2" disabled={index === 0} onClick={() => onMove(index, index - 1)} aria-label={`Move ${item.ref.name} up`}>↑</button>
        <button type="button" className="btn-ghost px-2" disabled={index === total - 1} onClick={() => onMove(index, index + 1)} aria-label={`Move ${item.ref.name} down`}>↓</button>
        <button type="button" className="btn-ghost px-2" onClick={onRemove} aria-label={`Remove ${item.ref.name}`}>✕</button>
      </div>
    </li>
  );
}

export function RankingEditor({ pool, id }: { pool: VersionRef[]; id: string | null }) {
  const router = useRouter();
  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool]);
  const globalRank = useMemo(() => {
    const m = new Map<number, number>();
    pool.filter((p) => p.is_default).sort((a, b) => b.overall - a.overall).forEach((p, i) => m.set(p.id, i + 1));
    return m;
  }, [pool]);

  const [loaded, setLoaded] = useState(id === null);
  const [rid, setRid] = useState<string | number | null>(id);
  const [title, setTitle] = useState('My power ranking');
  const [kind, setKind] = useState<Ranking['kind']>('ordered');
  const [visibility, setVisibility] = useState<Ranking['visibility']>('private');
  const [items, setItems] = useState<Item[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<React.ReactNode>(null);
  const [shareSlug, setShareSlug] = useState<string | null>(null);
  const [history, setHistory] = useState<{ at: string; items: { version_id: number; tier: Tier | null }[] }[]>([]);
  useEffect(() => { if (rid !== null) void rankingHistory(rid).then(setHistory); }, [rid, status]);

  useEffect(() => {
    if (id === null) return;
    void getMyRanking(id).then((r) => {
      if (r) {
        setTitle(r.title); setKind(r.kind); setVisibility(r.visibility); setShareSlug(r.share_slug);
        setItems([...r.items].sort((a, b) => a.position - b.position)
          .map((i) => ({ ref: byId.get(i.version_id)!, tier: i.tier })).filter((i) => i.ref));
      } else setStatus('Ranking not found.');
      setLoaded(true);
    });
  }, [id, byId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const move = (from: number, to: number) => setItems((xs) => arrayMove(xs, from, to));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setItems((xs) => arrayMove(xs, xs.findIndex((x) => x.ref.id === active.id), xs.findIndex((x) => x.ref.id === over.id)));
  };

  const inList = new Set(items.map((i) => i.ref.id));
  const q = query.trim().toLowerCase();
  const suggestions = q ? pool.filter((p) => !inList.has(p.id) &&
    (p.name.toLowerCase().includes(q) || p.universe.toLowerCase().includes(q))).slice(0, 8) : [];

  const save = async () => {
    setStatus('Saving…');
    try {
      const ordered = kind === 'tier'
        ? [...items].sort((a, b) => TIERS.indexOf(a.tier ?? 'D') - TIERS.indexOf(b.tier ?? 'D'))
        : items;
      const res = await saveRanking({
        id: rid, title: title.trim() || 'Untitled ranking', kind, visibility,
        items: ordered.map((i, position) => ({ version_id: i.ref.id, position, tier: kind === 'tier' ? (i.tier ?? 'D') : null })),
      });
      setRid(res.id); setShareSlug(res.share_slug);
      setStatus(IS_LIVE ? 'Saved. Every save is kept in your history.' : 'Saved in this browser (demo mode).');
      if (rid === null) router.replace(`/rankings/edit?id=${res.id}`);
    } catch (e) {
      setStatus(e instanceof NeedsSignIn ? <><Link className="link" href="/signin?next=/rankings">Sign in</Link> to save rankings.</> : (e as Error).message);
    }
  };

  if (!loaded) return <div className="card h-48 animate-pulse" aria-busy="true" />;

  const addAll = () => setItems(pool.filter((p) => p.is_default).map((ref) => ({ ref, tier: null })));

  return (
    <div className="space-y-6">
      <div className="card grid gap-3 p-4 sm:grid-cols-3">
        <label className="space-y-1 sm:col-span-3"><span className="label">Title</span>
          <input className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></label>
        <fieldset className="space-y-1"><legend className="label">Type</legend>
          <div className="flex gap-2">
            {(['ordered', 'tier'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
                className={`btn-ghost flex-1 ${kind === k ? 'border-accent text-accent' : 'text-muted'}`}>{k === 'ordered' ? 'Exact order' : 'Tier list'}</button>
            ))}
          </div></fieldset>
        <label className="space-y-1"><span className="label">Who can see it</span>
          <select className="input" value={visibility} disabled={!IS_LIVE} onChange={(e) => setVisibility(e.target.value as Ranking['visibility'])}>
            <option value="private">Only me</option><option value="unlisted">Anyone with the link</option><option value="public">Public</option>
          </select></label>
        <div className="flex items-end gap-2">
          <button type="button" className="btn-primary flex-1" onClick={save}>Save</button>
          {rid !== null && (
            <button type="button" className="btn-ghost" onClick={async () => {
              if (!confirm('Delete this ranking? This cannot be undone.')) return;
              await deleteRanking(rid); router.push('/rankings');
            }}>Delete</button>
          )}
        </div>
        {status && <p className="text-sm text-muted sm:col-span-3" role="status">{status}</p>}
        {IS_LIVE && shareSlug && visibility !== 'private' && (
          <p className="text-sm sm:col-span-3">Share link: <Link className="link" href={`/r/${shareSlug}`}>/r/{shareSlug}</Link></p>
        )}
      </div>

      <div className="relative">
        <label className="space-y-1"><span className="label">Add characters</span>
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or series"
            aria-controls="add-results" /></label>
        {suggestions.length > 0 && (
          <ul id="add-results" className="card absolute inset-x-0 z-20 mt-1 max-h-72 divide-y divide-line overflow-auto">
            {suggestions.map((p) => (
              <li key={p.id}><button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-raised"
                onClick={() => { setItems((xs) => [...xs, { ref: p, tier: null }]); setQuery(''); }}>
                <Avatar name={p.name} src={p.image_url} size={24} />
                <span className="flex-1">{p.name} <span className="text-xs text-faint">{p.universe} · {p.label}</span></span>
              </button></li>
            ))}
          </ul>
        )}
        {items.length === 0 && <button type="button" className="btn-ghost mt-3" onClick={addAll}>Start from the full roster</button>}
      </div>

      {kind === 'ordered' ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={items.map((i) => i.ref.id)} strategy={verticalListSortingStrategy}>
            <ol className="space-y-2" aria-label="Your ranking">
              {items.map((item, i) => (
                <Row key={item.ref.id} item={item} index={i} total={items.length} globalRank={globalRank.get(item.ref.id)}
                  onMove={move} onRemove={() => setItems((xs) => xs.filter((x) => x.ref.id !== item.ref.id))} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="space-y-3">
          {[...TIERS, null].map((t) => {
            const inTier = items.filter((i) => i.tier === t);
            if (t === null && !inTier.length) return null;
            return (
              <section key={t ?? 'none'} className="card flex flex-col gap-2 p-3 sm:flex-row">
                <h3 className="w-16 shrink-0 text-lg font-bold">{t ?? 'Unplaced'}</h3>
                <ul className="flex flex-1 flex-wrap gap-2">
                  {inTier.map((i) => (
                    <li key={i.ref.id} className="flex items-center gap-2 rounded-lg border border-line bg-raised px-2 py-1">
                      <Avatar name={i.ref.name} src={i.ref.image_url} size={22} />
                      <span className="text-sm">{i.ref.name}</span>
                      <select aria-label={`Tier for ${i.ref.name}`} className="rounded border border-line bg-bg px-1 py-1 text-xs"
                        value={i.tier ?? ''} onChange={(e) => {
                          const tier = (e.target.value || null) as Tier | null;
                          setItems((xs) => xs.map((x) => (x.ref.id === i.ref.id ? { ...x, tier } : x)));
                        }}>
                        <option value="">–</option>{TIERS.map((x) => <option key={x}>{x}</option>)}
                      </select>
                    </li>
                  ))}
                  {!inTier.length && <li className="text-sm text-faint">Empty</li>}
                </ul>
              </section>
            );
          })}
          <p className="text-xs text-faint">Tier lists count toward the global ranking as &quot;higher tier beats lower tier&quot;. Unplaced characters are saved as D.</p>
        </div>
      )}

      {history.length > 1 && (
        <details className="card p-4">
          <summary className="cursor-pointer font-semibold">History ({history.length} saves)</summary>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {history.map((h) => (
              <li key={h.at} className="flex justify-between gap-4">
                <span>{new Date(h.at).toLocaleString()}</span>
                <span className="truncate">{h.items.slice(0, 3).map((i) => byId.get(i.version_id)?.name).join(', ')}…</span>
                <button type="button" className="link" onClick={() => setItems(h.items.map((i) => ({ ref: byId.get(i.version_id)!, tier: i.tier })).filter((i) => i.ref))}>Restore</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

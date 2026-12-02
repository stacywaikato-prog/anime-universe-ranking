'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { signIn } from '@/lib/client';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { FAVOURITE_KINDS, setAvatar, setRankingsPrivate, updateProfile, type Favourites } from '@/lib/social';
import { UserAvatar } from './nav';

export function SignInButtons({ next }: { next: string }) {
  return (
    <div className="flex flex-col gap-3">
      <button type="button" className="btn-primary" onClick={() => signIn('google', next)}>Continue with Google</button>
      <button type="button" className="btn-ghost" onClick={() => signIn('discord', next)}>Continue with Discord</button>
    </div>
  );
}

export function AccountForm({ initial }: {
  initial: { handle: string; display_name: string | null; bio: string | null; favourites: Favourites };
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [handle, setHandle] = useState(initial.handle);
  const [name, setName] = useState(initial.display_name ?? '');
  const [bio, setBio] = useState(initial.bio ?? '');
  const [favs, setFavs] = useState<Favourites>(initial.favourites ?? {});

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await updateProfile({ handle, display_name: name, bio, favourites: favs });
      setMsg({ ok: true, text: 'Profile saved.' });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Could not save. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-10">
      <form className="space-y-8" onSubmit={save}>
        <section className="card space-y-4 p-5">
          <h2 className="text-3xl">About you</h2>
          <label className="block space-y-1"><span className="font-bold">Display name</span>
            <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="How your name appears to others" /></label>
          <label className="block space-y-1"><span className="font-bold">Handle</span>
            <span className="block text-sm text-muted">Your profile link: /u/{handle || 'handle'}. 3–24 letters, numbers or _.</span>
            <input className="input" value={handle} required pattern="[A-Za-z0-9_]{3,24}" onChange={(e) => setHandle(e.target.value)} /></label>
          <label className="block space-y-1"><span className="font-bold">Bio</span>
            <textarea className="input min-h-24" value={bio} maxLength={300} onChange={(e) => setBio(e.target.value)}
              placeholder="Who's your strongest? What got you into anime?" />
            <span className="block text-right text-xs text-muted">{bio.length}/300</span></label>
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-3xl">Favourite series</h2>
            <p className="text-muted">Up to 10 of each, in the order you rank them. Shown on your profile.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {FAVOURITE_KINDS.map(([k, label]) => (
              <FavouriteList key={k} label={label} items={favs[k] ?? []} onChange={(items) => setFavs((f) => ({ ...f, [k]: items }))} />
            ))}
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-4">
          <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
          {msg && <p role="status" className={msg.ok ? 'font-bold text-good' : 'font-bold text-bad'}>{msg.text}</p>}
        </div>
      </form>

      <section className="card space-y-3 p-5">
        <h2 className="text-3xl">Your data</h2>
        <p className="text-muted">Download a copy of everything we hold about you, or delete your account. Deleting removes your profile, rankings, forum threads and posts, and evidence still under review. Your votes stay in the rankings but are permanently unlinked from you, so nobody (including us) can trace them back.</p>
        <div className="flex flex-wrap gap-3">
          <a className="btn-ghost" href="/api/account/export">Download my data (JSON)</a>
          <button type="button" className="btn-ghost text-bad" onClick={async () => {
            if (!confirm('Delete your account permanently? Your profile, rankings, forum threads and posts are deleted. Your votes stay in the rankings but are no longer linked to you. This cannot be undone.')) return;
            const res = await fetch('/api/account/delete', { method: 'POST' });
            if (res.ok) { await supabaseBrowser().auth.signOut(); router.push('/'); } else setMsg({ ok: false, text: 'Could not delete the account. Try again.' });
          }}>Delete my account</button>
        </div>
      </section>
    </div>
  );
}

function FavouriteList({ label, items, onChange }: { label: string; items: string[]; onChange: (items: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const t = draft.trim();
    if (!t || items.length >= 10 || items.some((x) => x.toLowerCase() === t.toLowerCase())) return;
    onChange([...items, t]); setDraft('');
  };
  const move = (i: number, d: number) => {
    const j = i + d; if (j < 0 || j >= items.length) return;
    const next = [...items]; [next[i], next[j]] = [next[j], next[i]]; onChange(next);
  };
  return (
    <div className="card">
      <h3 className="bg-ink px-4 py-2 text-2xl tracking-wide text-bg">{label}</h3>
      <ol className="divide-y divide-rule">
        {items.map((t, i) => (
          <li key={t} className="flex items-center gap-2 px-3 py-1.5">
            <span className="font-display w-5 text-lg text-accent">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate">{t}</span>
            <button type="button" className="cursor-pointer px-2 py-1 font-bold hover:bg-raised disabled:opacity-30" disabled={i === 0}
              aria-label={`Move ${t} up`} onClick={() => move(i, -1)}>↑</button>
            <button type="button" className="cursor-pointer px-2 py-1 font-bold hover:bg-raised disabled:opacity-30" disabled={i === items.length - 1}
              aria-label={`Move ${t} down`} onClick={() => move(i, 1)}>↓</button>
            <button type="button" className="cursor-pointer px-2 py-1 font-bold text-bad hover:bg-raised" aria-label={`Remove ${t}`}
              onClick={() => onChange(items.filter((_, j) => j !== i))}>✕</button>
          </li>
        ))}
      </ol>
      <div className="flex gap-2 border-t-2 border-ink p-3">
        <input className="input" value={draft} maxLength={80} placeholder={items.length >= 10 ? 'List is full' : `Add a ${label.toLowerCase()} title`}
          disabled={items.length >= 10} aria-label={`Add ${label} title`}
          onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" className="btn-ghost" onClick={add} disabled={!draft.trim() || items.length >= 10}>Add</button>
      </div>
    </div>
  );
}

export type AvatarOption = { id: number; name: string; universe: string; image_url: string };

/** Pick a character's art as your picture, or go back to your sign-in photo. Saves on click. */
export function AvatarPicker({ options, current, signinPhoto, name }: {
  options: AvatarOption[]; current: number | null; signinPhoto: string | null; name: string;
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<number | null>(current);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => o.name.toLowerCase().includes(q) || o.universe.toLowerCase().includes(q)) : options;
  const pick = async (id: number | null) => {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      await setAvatar(id); setChosen(id);
      setMsg({ ok: true, text: 'Picture updated.' });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not update. Try again.' });
    } finally { setBusy(false); }
  };
  const currentSrc = chosen ? options.find((o) => o.id === chosen)?.image_url ?? null : signinPhoto;
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center gap-4">
        <UserAvatar src={currentSrc} name={name} size={72} />
        <div>
          <h2 className="text-3xl">Profile picture</h2>
          <p className="text-muted">Use your Google or Discord photo, or pick a fighter.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={chosen === null ? 'btn bg-ink text-bg' : 'btn-ghost'} disabled={busy} aria-pressed={chosen === null}
          onClick={() => void pick(null)}>Use my sign-in photo</button>
        <input className="input max-w-xs" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Search characters or series" aria-label="Search characters" />
        {msg && <p role="status" className={msg.ok ? 'font-bold text-good' : 'font-bold text-bad'}>{msg.text}</p>}
      </div>
      <ul className="grid max-h-96 grid-cols-4 gap-2 overflow-y-auto p-1 sm:grid-cols-6 md:grid-cols-8">
        {shown.map((o) => (
          <li key={o.id}>
            <button type="button" disabled={busy} onClick={() => void pick(o.id)} aria-pressed={chosen === o.id}
              title={`${o.name} (${o.universe})`} aria-label={`Use ${o.name} as your picture`}
              className={`block w-full cursor-pointer border-2 bg-raised disabled:cursor-wait ${chosen === o.id ? 'border-accent ring-4 ring-accent' : 'border-ink hover:ring-2 hover:ring-ink'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={o.image_url} alt="" loading="lazy" className="aspect-square w-full object-cover object-top" />
            </button>
          </li>
        ))}
        {!shown.length && <li className="col-span-full text-muted">No characters match “{query}”.</li>}
      </ul>
      <p className="text-xs text-faint">Character art courtesy of AniList; characters belong to their rights holders.</p>
    </section>
  );
}

/** Whether others can see and compare your ranking. Saves on change. */
export function RankingPrivacy({ initial }: { initial: boolean }) {
  const [priv, setPriv] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <section className="card space-y-3 p-5">
      <h2 className="text-3xl">Ranking privacy</h2>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--color-accent)]" checked={!priv} onChange={async (e) => {
          const next = !e.target.checked;
          setPriv(next); setMsg(null);
          try { await setRankingsPrivate(next); setMsg({ ok: true, text: next ? 'Your ranking is now private.' : 'Your ranking is now public.' }); }
          catch (err) { setPriv(!next); setMsg({ ok: false, text: err instanceof Error ? err.message : 'Could not save. Try again.' }); }
        }} />
        <span>
          <span className="block font-bold">Let others see and compare my ranking</span>
          <span className="block text-sm text-muted">Shows the ranking built from your votes and lets people compare with you. Your individual votes are never shown either way.</span>
        </span>
      </label>
      {msg && <p role="status" className={msg.ok ? 'font-bold text-good' : 'font-bold text-bad'}>{msg.text}</p>}
    </section>
  );
}

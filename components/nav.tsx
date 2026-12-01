'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { signOut } from '@/lib/client';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { supabaseBrowser } from '@/lib/supabase/browser';

export function NavToggle({ items }: { items: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const links = items.map((i) => (
    <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
      aria-current={path.startsWith(i.href) ? 'page' : undefined}
      className="px-3 py-2 text-sm font-bold text-muted hover:text-ink aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-[3px] aria-[current=page]:underline-offset-8">
      {i.label}
    </Link>
  ));
  return (
    <>
      <div className="hidden items-center gap-1 md:flex">{links}</div>
      <button type="button" className="btn-ghost ml-auto md:hidden" aria-expanded={open} aria-controls="mobile-nav"
        onClick={() => setOpen((o) => !o)}>
        {open ? 'Close' : 'Menu'}
      </button>
      {open && (
        <div id="mobile-nav" className="absolute inset-x-0 top-full flex flex-col border-b-[3px] border-ink bg-bg p-2 md:hidden">
          {links}
        </div>
      )}
    </>
  );
}

type Viewer = { handle: string | null; display_name: string | null; avatar_url: string | null; role: string };

/** Reads the session in the browser so the shared layout stays static and cacheable at the edge. */
export function AccountMenu({ live }: { live: boolean }) {
  const router = useRouter();
  const [viewer, setViewer] = useState<Viewer | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!live) return;
    const db = supabaseBrowser();
    const load = async (userId: string | undefined) => {
      if (!userId) return setViewer(null);
      const { data } = await db.from('profiles')
        .select('handle, display_name, avatar_url, role, avatar_character:characters(image_url)').eq('user_id', userId).maybeSingle();
      const art = (data?.avatar_character as { image_url: string | null } | null)?.image_url ?? null;
      setViewer({ handle: data?.handle ?? null, display_name: data?.display_name ?? null, avatar_url: art ?? data?.avatar_url ?? null, role: data?.role ?? 'member' });
    };
    db.auth.getSession().then(({ data }: { data: { session: Session | null } }) => load(data.session?.user.id));
    const { data: sub } = db.auth.onAuthStateChange((_e: AuthChangeEvent, session: Session | null) => { load(session?.user.id); });
    return () => sub.subscription.unsubscribe();
  }, [live]);
  if (!live) return <span className="chip">Demo</span>;
  if (viewer === undefined) return <span className="inline-block h-10 w-24" aria-hidden />;
  if (!viewer) return <Link href="/signin" className="btn-ghost">Sign in</Link>;
  const name = viewer.display_name || viewer.handle || 'Account';
  return (
    <div className="relative">
      <button type="button" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 cursor-pointer items-center gap-2 border-2 border-ink bg-surface py-1 pl-1 pr-3 hover:bg-raised">
        <UserAvatar src={viewer.avatar_url} name={name} size={32} />
        <span className="hidden max-w-[9rem] truncate text-sm font-bold sm:inline">{name}</span>
        <svg aria-hidden viewBox="0 0 12 8" className="h-2 w-3"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      {open && (
        <div role="menu" className="card absolute right-0 top-full z-50 mt-2 flex w-56 flex-col p-1 text-sm">
          {viewer.handle && <Link role="menuitem" href={`/u/${viewer.handle}`} onClick={() => setOpen(false)} className="px-3 py-2.5 font-bold hover:bg-raised">My profile</Link>}
          <Link role="menuitem" href="/account" onClick={() => setOpen(false)} className="px-3 py-2.5 font-bold hover:bg-raised">Edit profile</Link>
          <Link role="menuitem" href="/rankings" onClick={() => setOpen(false)} className="px-3 py-2.5 font-bold hover:bg-raised">My rankings</Link>
          {viewer.role !== 'member' && <Link role="menuitem" href="/moderate" onClick={() => setOpen(false)} className="px-3 py-2.5 font-bold hover:bg-raised">Moderate</Link>}
          <button role="menuitem" type="button" className="cursor-pointer border-t border-rule px-3 py-2.5 text-left font-bold hover:bg-raised"
            onClick={async () => { await signOut(); setViewer(null); setOpen(false); router.refresh(); }}>Sign out</button>
        </div>
      )}
    </div>
  );
}

/** Round-free, ink-framed avatar for people (characters use Avatar in ui.tsx). */
export function UserAvatar({ src, name, size = 40 }: { src: string | null; name: string; size?: number }) {
  return (
    <span className="relative grid shrink-0 place-items-center overflow-hidden border-2 border-ink bg-caption font-display text-ink"
      style={{ width: size, height: size, fontSize: size * 0.5 }}>
      {src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" width={size} height={size} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
        : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Light / dark switch. Follows the device setting until the person picks one. */
export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => { setDark(document.documentElement.dataset.theme === 'dark'); }, []);
  const flip = () => {
    const next = !dark;
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    try { localStorage.setItem('theme', next ? 'dark' : 'light'); } catch { /* private mode: applies to this visit only */ }
    setDark(next);
  };
  return (
    <button type="button" onClick={flip} aria-pressed={dark ?? undefined}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}
      className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center border-2 border-ink bg-surface text-ink hover:bg-raised">
      {dark ? (
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5">
          <circle cx="12" cy="12" r="4.5" /><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" />
        </svg>
      ) : (
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1z" />
        </svg>
      )}
    </button>
  );
}

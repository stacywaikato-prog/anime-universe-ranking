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
          <Link href="/account" className="px-3 py-2 text-sm font-bold text-muted" onClick={() => setOpen(false)}>Account</Link>
        </div>
      )}
    </>
  );
}

type Viewer = { handle: string | null; role: string };

/** Reads the session in the browser so the shared layout stays static and cacheable at the edge. */
export function AccountMenu({ live }: { live: boolean }) {
  const router = useRouter();
  const [viewer, setViewer] = useState<Viewer | null | undefined>(undefined);
  useEffect(() => {
    if (!live) return;
    const db = supabaseBrowser();
    const load = async (userId: string | undefined) => {
      if (!userId) return setViewer(null);
      const { data } = await db.from('profiles').select('handle, role').eq('user_id', userId).maybeSingle();
      setViewer({ handle: data?.handle ?? null, role: data?.role ?? 'member' });
    };
    db.auth.getSession().then(({ data }: { data: { session: Session | null } }) => load(data.session?.user.id));
    const { data: sub } = db.auth.onAuthStateChange((_e: AuthChangeEvent, session: Session | null) => { load(session?.user.id); });
    return () => sub.subscription.unsubscribe();
  }, [live]);
  if (!live) return <span className="chip">Demo</span>;
  if (viewer === undefined) return <span className="inline-block h-9 w-20" aria-hidden />;
  if (!viewer) return <Link href="/signin" className="btn-ghost">Sign in</Link>;
  return (
    <div className="flex items-center gap-2">
      {viewer.role !== 'member' && <Link href="/moderate" className="btn-ghost">Moderate</Link>}
      <Link href="/account" className="btn-ghost">{viewer.handle ?? 'Account'}</Link>
      <button type="button" className="btn-ghost" onClick={async () => { await signOut(); setViewer(null); router.refresh(); }}>Sign out</button>
    </div>
  );
}

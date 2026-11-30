'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { signOut } from '@/lib/client';

export function NavToggle({ items }: { items: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const links = items.map((i) => (
    <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
      aria-current={path.startsWith(i.href) ? 'page' : undefined}
      className="rounded-md px-3 py-2 text-sm text-muted hover:text-ink aria-[current=page]:text-ink aria-[current=page]:bg-raised">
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
        <div id="mobile-nav" className="absolute inset-x-0 top-full flex flex-col border-b border-line bg-bg p-2 md:hidden">
          {links}
          <Link href="/account" className="rounded-md px-3 py-2 text-sm text-muted" onClick={() => setOpen(false)}>Account</Link>
        </div>
      )}
    </>
  );
}

export function AccountMenu({ live, viewer }: { live: boolean;
  viewer: { handle: string | null; email: string | null; role: string } | null }) {
  const router = useRouter();
  if (!live) return <span className="chip">Demo</span>;
  if (!viewer) return <Link href="/signin" className="btn-ghost">Sign in</Link>;
  return (
    <div className="flex items-center gap-2">
      {viewer.role !== 'member' && <Link href="/moderate" className="btn-ghost">Moderate</Link>}
      <Link href="/account" className="btn-ghost">{viewer.handle ?? 'Account'}</Link>
      <button type="button" className="btn-ghost" onClick={async () => { await signOut(); router.refresh(); }}>Sign out</button>
    </div>
  );
}

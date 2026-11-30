'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { signIn } from '@/lib/client';
import { supabaseBrowser } from '@/lib/supabase/browser';

export function SignInButtons({ next }: { next: string }) {
  return (
    <div className="flex flex-col gap-3">
      <button type="button" className="btn-primary" onClick={() => signIn('discord', next)}>Continue with Discord</button>
      <button type="button" className="btn-ghost" onClick={() => signIn('google', next)}>Continue with Google</button>
    </div>
  );
}

export function AccountForm({ userId, handle }: { userId: string; handle: string | null }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-8">
      <form className="card space-y-3 p-4" onSubmit={async (e) => {
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get('handle') ?? '').trim();
        const { error } = await supabaseBrowser().from('profiles').update({ handle: value || null }).eq('user_id', userId);
        setMsg(error ? (error.code === '23505' ? 'That name is taken.' : '3–24 letters, numbers or _.') : 'Saved.');
        router.refresh();
      }}>
        <label className="space-y-1 block"><span className="label">Display name</span>
          <input className="input" name="handle" defaultValue={handle ?? ''} pattern="[A-Za-z0-9_]{3,24}" /></label>
        <button className="btn-primary">Save</button>
        {msg && <p className="text-sm text-muted" role="status">{msg}</p>}
      </form>
      <section className="card space-y-3 p-4">
        <h2 className="font-semibold">Your data</h2>
        <a className="btn-ghost" href="/api/account/export">Download everything we hold (JSON)</a>
        <button type="button" className="btn-ghost text-bad" onClick={async () => {
          if (!confirm('Delete your account, votes and rankings permanently? This cannot be undone.')) return;
          const res = await fetch('/api/account/delete', { method: 'POST' });
          if (res.ok) { await supabaseBrowser().auth.signOut(); router.push('/'); } else setMsg('Could not delete the account. Try again.');
        }}>Delete my account</button>
      </section>
    </div>
  );
}

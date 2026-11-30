import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AccountForm } from '@/components/account';
import { IS_LIVE } from '@/lib/config';
import { getViewer } from '@/lib/repo';

export const metadata: Metadata = { title: 'Account', robots: { index: false } };

export default async function Account() {
  if (!IS_LIVE) return <p className="text-muted">Accounts are switched off in demo mode. Your rankings and votes are kept in this browser.</p>;
  const viewer = await getViewer();
  if (!viewer) redirect('/signin?next=/account');
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Account</h1>
      <p className="text-sm text-muted">Signed in as {viewer.email}. Vote weight (trust): {Math.round(viewer.trust * 100)}%.
        It grows as your account ages and you vote across days and series. <Link className="link" href="/about">Why?</Link></p>
      <AccountForm userId={viewer.id} handle={viewer.handle} />
    </div>
  );
}

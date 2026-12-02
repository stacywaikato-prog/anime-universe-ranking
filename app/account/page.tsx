import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AccountForm, AvatarPicker, RankingPrivacy, type AvatarOption } from '@/components/account';
import { IS_LIVE } from '@/lib/config';
import { getRoster, getViewer } from '@/lib/repo';
import { getProfile } from '@/lib/social-server';

export const metadata: Metadata = { title: 'Edit profile', robots: { index: false } };

export default async function Account() {
  if (!IS_LIVE) return <p className="text-muted">Accounts are switched off in demo mode. Your rankings and votes are kept in this browser.</p>;
  const viewer = await getViewer();
  if (!viewer) redirect('/signin?next=/account');
  const [profile, roster] = await Promise.all([viewer.handle ? getProfile(viewer.handle) : null, getRoster()]);
  const options: AvatarOption[] = roster.characters
    .filter((c) => c.image_url)
    .map((c) => ({ id: c.id, name: c.name, universe: c.universe.name, image_url: c.image_url! }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-3">
        <h1 className="text-5xl sm:text-6xl">Edit profile</h1>
        <p className="text-muted">Signed in as {viewer.email}.{' '}
          {viewer.handle && <Link className="link" href={`/u/${viewer.handle}`}>View your public profile</Link>}</p>
        <p className="caption-box text-sm">Vote weight: {Math.round(viewer.trust * 100)}%. It grows as your account ages and you vote across days and series.{' '}
          <Link className="link" href="/about">How it works</Link></p>
      </header>
      <AvatarPicker options={options} current={profile?.avatar_character_id ?? null}
        signinPhoto={profile?.signin_avatar_url ?? null} name={profile?.display_name || viewer.handle || 'You'} />
      <RankingPrivacy initial={viewer.rankingsPrivate ?? false} />
      <AccountForm initial={{
        handle: viewer.handle ?? '', display_name: profile?.display_name ?? null,
        bio: profile?.bio ?? null, favourites: profile?.favourites ?? {},
      }} />
    </div>
  );
}

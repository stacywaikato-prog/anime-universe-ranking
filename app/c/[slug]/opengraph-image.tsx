import { ImageResponse } from 'next/og';
import { defaultVersion, getCharacter } from '@/lib/repo';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Character power card';

export default async function OG({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getCharacter((await params).slug);
  const v = c && defaultVersion(c);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        padding: 72, background: '#0e1014', color: '#e8eaef', fontFamily: 'sans-serif' }}>
        <div style={{ fontSize: 28, color: '#f2a93b' }}>Anime Power Index</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 76, fontWeight: 700 }}>{c?.name ?? 'Character'}</div>
          <div style={{ fontSize: 34, color: '#a2a9b6' }}>{c?.universe.name}</div>
        </div>
        {v && (
          <div style={{ display: 'flex', gap: 48, fontSize: 36 }}>
            <span>{v.entry.rank ? `Rank #${v.entry.rank}` : 'Icon'}</span>
            <span>{v.entry.tier}</span>
            <span>Overall {Math.round(v.entry.overall)} ({Math.round(v.entry.overall_low)}–{Math.round(v.entry.overall_high)})</span>
          </div>
        )}
      </div>
    ),
    size,
  );
}

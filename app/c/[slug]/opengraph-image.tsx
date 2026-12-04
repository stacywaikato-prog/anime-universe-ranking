import { ImageResponse } from 'next/og';
import { INK, Masthead, OG_SIZE, PAPER, RED, YELLOW, ogFonts } from '@/lib/og';
import { defaultVersion, getCharacter } from '@/lib/repo';

export const size = OG_SIZE;
export const contentType = 'image/png';
export const alt = 'Character power card';

export default async function OG({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getCharacter((await params).slug);
  const v = c && defaultVersion(c);
  const name = c?.name ?? 'Character';
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: PAPER, color: INK, fontFamily: 'Noto', padding: 28 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: `6px solid ${INK}`,
          padding: '40px 52px', }}>
          <Masthead />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontFamily: 'Bangers', fontSize: name.length > 16 ? 104 : 136, lineHeight: 0.95 }}>{name}</div>
            <div style={{ fontSize: 38, marginTop: 10 }}>{c?.universe.name ?? ''}</div>
          </div>
          {v ? (
            <div style={{ display: 'flex', gap: 20, fontSize: 34 }}>
              <div style={{ display: 'flex', background: RED, color: PAPER, border: `4px solid ${INK}`, padding: '10px 20px', boxShadow: `8px 8px 0 ${INK}` }}>
                {v.entry.rank ? `Rank #${v.entry.rank}` : 'Icon'}</div>
              <div style={{ display: 'flex', background: YELLOW, border: `4px solid ${INK}`, padding: '10px 20px' }}>{v.entry.tier} tier</div>
              <div style={{ display: 'flex', border: `4px solid ${INK}`, padding: '10px 20px' }}>
                Power {Math.round(v.entry.overall)} ({Math.round(v.entry.overall_low)}–{Math.round(v.entry.overall_high)})</div>
            </div>
          ) : <div style={{ display: 'flex' }} />}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await ogFonts() },
  );
}

import { ImageResponse } from 'next/og';
import { INK, Masthead, OG_SIZE, PAPER, RED, YELLOW, ogFonts } from '@/lib/og';

export const size = OG_SIZE;
export const contentType = 'image/png';
export const alt = 'Anime Power Index: vote on who would win and compare rankings with friends';

export default async function OG() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: PAPER, color: INK, fontFamily: 'Noto', padding: 28 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: `6px solid ${INK}`,
          padding: '40px 52px', }}>
          <Masthead />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontFamily: 'Bangers', fontSize: 150, lineHeight: 0.95, color: RED }}>Who would win?</div>
            <div style={{ fontSize: 40, marginTop: 14 }}>Pick the winner in head-to-head fights.</div>
          </div>
          <div style={{ display: 'flex' }}>
            <div style={{ display: 'flex', background: YELLOW, border: `4px solid ${INK}`, boxShadow: `8px 8px 0 ${INK}`,
              padding: '12px 22px', fontSize: 30 }}>Community leaderboard · Compare rankings with friends</div>
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await ogFonts() },
  );
}

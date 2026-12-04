import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Shared look for link previews (Facebook, Discord, forums): the site's comic-print style.
export const OG_SIZE = { width: 1200, height: 630 };
export const INK = '#000000', PAPER = '#ffffff', RED = '#d7000f', YELLOW = '#ffe14d';

export async function ogFonts() {
  const [bangers, noto] = await Promise.all([
    readFile(join(process.cwd(), 'assets/bangers.woff')),
    readFile(join(process.cwd(), 'assets/noto-700.woff')),
  ]);
  return [
    { name: 'Bangers', data: bangers, weight: 400 as const, style: 'normal' as const },
    { name: 'Noto', data: noto, weight: 700 as const, style: 'normal' as const },
  ];
}


export function Masthead() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ display: 'flex', width: 64, height: 64, alignItems: 'center', justifyContent: 'center',
        background: RED, color: PAPER, border: `4px solid ${INK}`, fontFamily: 'Noto', fontSize: 34 }}>AP</div>
      <div style={{ fontFamily: 'Bangers', fontSize: 46, letterSpacing: 1 }}>Anime Power Index</div>
    </div>
  );
}

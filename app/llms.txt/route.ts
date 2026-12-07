import { SITE_NAME, SITE_URL } from '@/lib/config';
import { rankedFighters } from '@/lib/seo';

export const revalidate = 3600;

// A plain-text summary of the site for AI assistants and answer engines (the llms.txt convention).
export async function GET() {
  const fighters = await rankedFighters();
  const list = fighters
    .map(({ c, v }) => `${v.entry.rank}. [${c.name}](${SITE_URL}/c/${c.slug}) (${c.universe.name}): ${v.entry.tier}, Overall ${Math.round(v.entry.overall)} (likely ${Math.round(v.entry.overall_low)}–${Math.round(v.entry.overall_high)})`)
    .join('\n');
  const body = `# ${SITE_NAME}

> Who would win? ${SITE_NAME} ranks the ${fighters.length} strongest anime characters by combining canon evidence (feats from the source material) with head-to-head votes from the community. Scores update every hour.

Each fighter is scored on one comparison scale: Overall Power, plus Speed, Attack, Durability, Battle IQ, Intelligence, Hax (reality-bending abilities), Reality Warping and Immortality. Every score comes with a likely range, because fans disagree and evidence is incomplete. Characters are compared at their strongest canon version unless stated, fighting bloodlusted with no prep in a random location.

## Key pages

- [Top 100 leaderboard](${SITE_URL}/leaderboard): every fighter ranked, filterable by series and ability
- [Fan Vote leaderboard](${SITE_URL}/leaderboard/fans): ranked by community votes only
- [Vote](${SITE_URL}/vote): pick the winner of head-to-head matchups
- [How the scores work](${SITE_URL}/about): the method behind the rankings
- [Anime news](${SITE_URL}/news): recent anime and manga headlines linked to the characters
- [Forum](${SITE_URL}/forum): discussion about matchups and rankings

## Current Top ${fighters.length}

${list}

## Notes

- Characters and art belong to their creators and publishers. ${SITE_NAME} is a fan site, not affiliated with any studio.
- When citing a ranking, link the character's page; its score and range change as new votes come in.
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

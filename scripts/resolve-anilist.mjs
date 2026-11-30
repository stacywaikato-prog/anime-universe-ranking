// Looks up each character on AniList once and stores its ID and image URL in data/seed.json.
// A match only counts if the character appears in a work whose title contains the universe's
// `anilist_media` hint, so "Gon" cannot resolve to the wrong Gon.
// Run on your own machine:  node scripts/resolve-anilist.mjs   (then: npm run seed:sql)
import { readFileSync, writeFileSync } from 'node:fs';

const path = new URL('../data/seed.json', import.meta.url);
const seed = JSON.parse(readFileSync(path, 'utf8'));
const hints = Object.fromEntries(seed.universes.map((u) => [u.slug, u.anilist_media.toLowerCase()]));
const QUERY = `query ($s: String) { Page(perPage: 8) { characters(search: $s) {
  id name { full } image { large } favourites
  media(perPage: 25) { nodes { title { romaji english native } } } } } }`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function search(s) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { s } }),
    });
    if (res.status === 429) { await sleep(Number(res.headers.get('retry-after') ?? 60) * 1000); continue; }
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    return (await res.json()).data.Page.characters;
  }
  throw new Error('rate limited');
}

const unmatched = [];
for (const c of seed.characters) {
  if (c.anilist_id && c.image_url && !process.argv.includes('--force')) continue;
  const hint = hints[c.universe];
  const found = (await search(c.anilist_search)).find((x) => x.media.nodes.some((m) =>
    [m.title.romaji, m.title.english, m.title.native].some((t) => t && t.toLowerCase().includes(hint))));
  if (found) {
    c.anilist_id = found.id; c.image_url = found.image.large; c.popularity = found.favourites;
    console.log(`ok   ${c.name} -> ${found.name.full} (#${found.id})`);
  } else {
    unmatched.push(c.name);
    console.log(`MISS ${c.name} (searched "${c.anilist_search}", wanted a work matching "${hint}")`);
  }
  writeFileSync(path, JSON.stringify(seed, null, 1) + '\n');
  await sleep(2200); // stay under AniList's 30 requests/minute
}
console.log(unmatched.length ? `\nFix these by hand (set anilist_search or anilist_id): ${unmatched.join(', ')}` : '\nAll matched.');

# Anime Power Index

Community-ranked anime power scaling. Canon evidence sets each character's starting score; weighted
"who wins?" votes, personal rankings and tier lists move it. Every score is shown with its likely range.

- **Web:** Next.js 15 (App Router) + TypeScript + Tailwind, deployed on Vercel
- **Data:** Supabase (Postgres, Auth with Discord/Google, Row Level Security)
- **Ratings:** Python worker, Bayesian Bradley-Terry with Davidson ties, Plackett-Luce rankings, voter bias terms
- **Jobs:** GitHub Actions (CI on every push; nightly refit)

## Run it now (demo mode, no accounts needed)

```bash
npm install
npm run dev          # http://localhost:3000
```

Without Supabase settings the site runs on `data/seed.json` and `data/scores.json`. Votes and rankings
are saved in your browser only, and a banner says so.

## Go live

You need free accounts on Supabase, Vercel, Discord (developer portal) and Google Cloud. About an hour.

1. **Supabase project.** Create one, then in *SQL Editor* run, in order:
   `supabase/migrations/0001_schema.sql`, `supabase/migrations/0002_functions_rls.sql`, `supabase/seed.sql`.
   (Or with the CLI: `npx supabase link` then `npx supabase db push`, then run `seed.sql`.)
2. **Sign-in.** In *Authentication → Providers*, turn on Discord and Google and paste each app's client ID and
   secret. Set the redirect URL in each provider's console to `https://<project>.supabase.co/auth/v1/callback`.
   In *Authentication → URL Configuration*, add `https://<your-domain>/auth/callback`.
3. **First scores.** On your machine: `pip install -r worker/requirements.txt` then
   `python worker/rate.py --db "<Supabase connection string>"`. Pages show nothing until this has run once.
4. **Vercel.** Import the GitHub repo and set the variables from `.env.example`
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `REVALIDATE_SECRET`, `NEXT_PUBLIC_SITE_URL`). Use the Pro plan if the site will carry ads (Hobby is non-commercial).
5. **Nightly refit.** In GitHub *Settings → Secrets → Actions* add `DATABASE_URL` (Supabase connection string),
   `REVALIDATE_URL` (`https://<your-domain>/api/revalidate`) and `REVALIDATE_SECRET`. The workflow in
   `.github/workflows/rate.yml` runs at 03:17 NZ time; you can also start it by hand.
6. **Make yourself a moderator.** Sign in once, then in the SQL editor:
   `update profiles set role = 'admin' where user_id = (select id from auth.users where email = 'you@example.com');`
7. **Character art.** `node scripts/resolve-anilist.mjs` looks up every character's AniList ID and image (about
   2 minutes, rate-limited), then `npm run seed:sql` and re-run `supabase/seed.sql`. Check any it reports as `MISS`.

## How it fits together

| Path | What it is |
| --- | --- |
| `data/seed.json` | The roster: universes, characters, versions and seed evidence scores. Edit this, then `npm run seed:sql` and `npm run scores:demo`. |
| `supabase/migrations/` | Schema, RLS policies, and the RPCs all writes go through (`cast_vote`, `save_ranking`, `review_feat`…) |
| `worker/model.py` | The rating model. `worker/test_model.py` checks it on simulated votes. |
| `worker/rate.py` | Trust and reputation, brigade checks, the refit, and writing `leaderboard_entries` |
| `worker/test_db.py` | End-to-end tests on a real Postgres: RLS, vote rules, rankings, feats, brigading |
| `lib/repo.ts` | Server-side reads (live Supabase or demo files, same shape) |
| `lib/client.ts` | Browser-side writes (Supabase RPCs, or localStorage in demo mode) |
| `app/` | Pages: home, leaderboard, character, compare, vote, universes, rankings, icons, method, account, moderation |

## Tests

```bash
npm run lint && npm run typecheck && npm test && npm run build
cd worker && PG_ADMIN_DSN="host=localhost user=postgres password=postgres" python -m pytest -q
```

`test_db.py` creates and drops a database called `api_test` on the server you point it at; use a scratch server.

## Honest limits

- **Seed evidence scores are estimates** by the editors, not sourced feats. The lore rating shows this, and
  approved feats replace them over time. Expect early disagreement, which is what voting is for.
- **Franchise bias terms reduce, not remove,** fan bias. Gold matchups, trust weighting and the evidence prior do the rest.
- **The roster is loaded whole and cached** (fine to a few thousand characters). Past that, paginate the
  leaderboard query in `lib/repo.ts` and the PostgREST row limit (1,000 by default) becomes relevant.
- **Vote volume:** stable ordering needs roughly 20–30 informative votes per character. Grow the roster with the
  voter base, not ahead of it.

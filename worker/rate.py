"""Anime Power Index rating worker.

  python worker/rate.py --db "$DATABASE_URL"                   refit from Postgres, write scores
  python worker/rate.py --json data/seed.json --out data/scores.json   demo scores (evidence only)

The DB run, in order: trust + reputation -> brigade checks -> vote weights -> evidence priors
-> posterior and community fits per dimension -> leaderboard_entries + score_history.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

import numpy as np

import model as M

DIMENSIONS = ['overall', 'attack', 'speed', 'durability', 'intelligence', 'battle_iq', 'hax', 'reality', 'immortality']
COMMUNITY_MIN_VOTES = 10          # below this, no community rating is shown
FAN_MIN_VOTES = 5                 # below this, a character is listed as 'needs more votes' on the Fan Vote board
COMMUNITY_PRIOR_SIGMA = 4.0       # logits; weak prior for the votes-only fit
TIER_INDEX = {'S+': 0, 'S': 1, 'A': 2, 'B': 3, 'C': 4, 'D': 5}


# ───────────── Moderation scores ─────────────
def trust_score(age_days: float, distinct_days: int, universes: int, n_votes: int, strikes: int) -> float:
    t = 0.3
    t += 0.2 if age_days >= 7 else 0.0
    t += 0.2 if distinct_days >= 3 else 0.0
    t += 0.2 if universes >= 3 else 0.0
    t += 0.1 if n_votes >= 50 else 0.0
    t -= 0.25 * strikes
    return float(min(1.0, max(0.1, t)))


def reputation(correct: int, total: int) -> tuple[float, float]:
    """Accuracy on gold matchups (prior 0.75) and the vote weight it implies (0.2-1.0)."""
    acc = (correct + 3) / (total + 4)
    return acc, float(min(1.0, max(0.2, 0.2 + 1.6 * (acc - 0.5))))


def brigade_z(today: int, history: list[int]) -> float:
    if len(history) < 7:
        return 0.0
    mean = float(np.mean(history)); sd = max(1.0, float(np.std(history)))
    return (today - mean) / sd


# ───────────── Core computation (shared by DB and JSON modes) ─────────────
def compute(versions, evidence, votes, rankings=(), tier_lists=(), approved_feats=None, prev_ranks=None):
    """
    versions: list of dicts {id, character_id, universe_id, is_default, is_combatant}
    evidence: {(version_id, dim): (mu_pi, sigma_pi)}
    votes:    list of dicts {a, b, dim, y (1/0/0.5 for a), w, voter}
    rankings: list of (ordered version ids, weight)
    tier_lists: list of ({version_id: tier_index}, weight, voter)
    Returns {version_id: entry dict} in leaderboard_entries shape.
    """
    approved_feats = approved_feats or {}
    prev_ranks = prev_ranks or {}
    idx = {v['id']: k for k, v in enumerate(versions)}
    n = len(versions)
    groups = np.array([v['universe_id'] for v in versions])
    voter_ids: dict = {}

    def vix(v):
        if v is None:
            return -1
        return voter_ids.setdefault(v, len(voter_ids))

    results = {}
    for dim in DIMENSIONS:
        mu_pi = np.array([evidence.get((v['id'], dim), evidence.get((v['id'], 'overall'), (50, 10)))[0] for v in versions], float)
        sg_pi = np.array([evidence.get((v['id'], dim), evidence.get((v['id'], 'overall'), (50, 10)))[1] for v in versions], float)
        dv = [x for x in votes if x['dim'] == dim and x['a'] in idx and x['b'] in idx]

        def build(prior_mu, prior_sigma):
            d = M.Data(n=n, prior_mu=prior_mu, prior_sigma=prior_sigma, group=groups)
            for x in dv:
                d.add_pair(idx[x['a']], idx[x['b']], x['y'], x['w'], vix(x.get('voter')))
            if dim == 'overall':
                for order, w in rankings:
                    d.add_ranking([idx[i] for i in order if i in idx], w)
                for tiers, w, voter in tier_lists:
                    d.add_tier_list({idx[i]: t for i, t in tiers.items() if i in idx}, w, vix(voter))
            return d

        post = M.fit(build(M.pi_to_theta(mu_pi), sg_pi / M.PI_PER_THETA))
        if dv or (dim == 'overall' and (rankings or tier_lists)):
            comm = M.fit(build(np.full(n, float(M.pi_to_theta(mu_pi).mean())), np.full(n, COMMUNITY_PRIOR_SIGMA)))
        else:
            comm = None

        # Vote split on close matchups, for the dispute rating.
        split = defaultdict(list)
        pair_tally = defaultdict(lambda: [0.0, 0.0])
        for x in dv:
            key = (x['a'], x['b'])
            pair_tally[key][0] += x['w'] * x['y']; pair_tally[key][1] += x['w']
        for (a, b), (wa, tot) in pair_tally.items():
            if tot > 0 and abs(post.theta[idx[a]] - post.theta[idx[b]]) < 1.0:
                s = 2 * min(wa, tot - wa) / tot
                split[a].append(s); split[b].append(s)

        for k, v in enumerate(versions):
            m, s = float(post.pi[k]), float(post.pi_sigma[k])
            low, high = M.interval(m, s)
            c = None
            if comm is not None and comm.n_obs[k] >= COMMUNITY_MIN_VOTES:
                c = float(comm.pi[k])
            fan = None  # votes-only fit for every character with any votes (Fan Vote leaderboard)
            if comm is not None and comm.n_obs[k] > 0:
                fm, fs = float(comm.pi[k]), float(comm.pi_sigma[k])
                fl, fh = M.interval(fm, fs)
                fan = {'mu': round(fm, 1), 'low': round(fl, 1), 'high': round(fh, 1), 'n': int(comm.n_obs[k])}
            results.setdefault(v['id'], {})[dim] = {
                'mu': round(m, 1), 'sigma': round(s, 2), 'low': round(low, 1), 'high': round(high, 1),
                'power': round(float(mu_pi[k]), 1), 'power_sigma': float(sg_pi[k]),
                'community': None if c is None else round(c, 1),
                'n_votes': int(post.n_obs[k]),
                'split': float(np.mean(split[v['id']])) if split[v['id']] else 0.0,
                'fan': fan,
            }

    # Ranks: one entry per character (its default version), combatants only.
    ranked = sorted((v for v in versions if v['is_default'] and v['is_combatant']),
                    key=lambda v: -results[v['id']]['overall']['mu'])
    rank = {v['id']: r + 1 for r, v in enumerate(ranked)}
    # Fan Vote ranks: same set, votes only, once a character has FAN_MIN_VOTES votes.
    fan_ranked = sorted((v for v in ranked if (results[v['id']]['overall']['fan'] or {}).get('n', 0) >= FAN_MIN_VOTES),
                        key=lambda v: -results[v['id']]['overall']['fan']['mu'])
    fan_rank = {v['id']: r + 1 for r, v in enumerate(fan_ranked)}

    entries = {}
    for v in versions:
        o = results[v['id']]['overall']
        gap = None if o['community'] is None else round(o['community'] - o['power'], 1)
        entries[v['id']] = {
            'rank': rank.get(v['id']),
            'overall': o['mu'], 'overall_low': o['low'], 'overall_high': o['high'],
            'power_rating': o['power'], 'community_rating': o['community'],
            'lore_rating': round(M.lore_rating(o['power_sigma'], approved_feats.get(v['id'], 0)), 1),
            'lore_gap': gap,
            'confidence': round(1 - (o['high'] - o['low']) / 100, 3),
            'dispute': M.dispute_label(o['split'], gap, o['sigma'], 0),
            'tier': M.tier_label(o['mu'], o['sigma']),
            'rank_change_7d': (prev_ranks[v['id']] - rank[v['id']]) if v['id'] in prev_ranks and v['id'] in rank else None,
            'n_votes': o['n_votes'],
            'fan_mu': (o['fan'] or {}).get('mu'), 'fan_low': (o['fan'] or {}).get('low'),
            'fan_high': (o['fan'] or {}).get('high'), 'fan_n': (o['fan'] or {}).get('n', 0),
            'fan_rank': fan_rank.get(v['id']),
            'dimensions': {d: {k: results[v['id']][d][k] for k in ('mu', 'low', 'high', 'power', 'community')}
                           for d in DIMENSIONS},
        }
    return entries


# ───────────── JSON (demo) mode ─────────────
def run_json(seed_path: str, out_path: str, votes_path: str | None = None):
    seed = json.load(open(seed_path, encoding='utf-8'))
    uni = {u['slug']: k for k, u in enumerate(seed['universes'])}
    versions, evidence, keys = [], {}, {}
    for c in seed['characters']:
        for ver in c['versions']:
            vid = len(versions)
            keys[vid] = f"{c['slug']}:{ver['key']}"
            versions.append({'id': vid, 'character_id': c['slug'], 'universe_id': uni[c['universe']],
                             'is_default': ver['is_default'], 'is_combatant': c['is_combatant']})
            for dim, s in ver['evidence'].items():
                evidence[(vid, dim)] = (s['mu'], s['sigma'])
    votes = []
    if votes_path:
        back = {v: k for k, v in keys.items()}
        for x in json.load(open(votes_path)):
            votes.append({'a': back[x['a']], 'b': back[x['b']], 'dim': x.get('dim', 'overall'),
                          'y': {'a': 1.0, 'b': 0.0, 'tie': 0.5}[x['result']], 'w': x.get('w', 1.0),
                          'voter': x.get('voter')})
    entries = compute(versions, evidence, votes)
    out = {'generated_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
           'source': 'evidence priors only (demo mode)' if not votes else 'evidence + supplied votes',
           'entries': {keys[vid]: e for vid, e in entries.items()}}
    json.dump(out, open(out_path, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f'wrote {out_path}: {len(entries)} versions')


# ───────────── Database mode ─────────────
def run_db(dsn: str, today: date | None = None):
    import psycopg
    today = today or datetime.now(timezone.utc).date()
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        cur.execute("insert into rating_runs (model, params) values ('bayes-bradley-terry', %s) returning id",
                    (json.dumps({'tie_nu': M.TIE_NU, 'bias_sigma': M.BIAS_SIGMA, 'pi_per_theta': M.PI_PER_THETA}),))
        run_id = cur.fetchone()[0]
        cur.execute("select create_vote_partition((now() + interval '1 month')::date)")

        # 1. Brigade checks: per version, today's votes vs its own 28-day baseline.
        cur.execute("""
          with per as (
            select v_id, (created_at at time zone 'utc')::date as day, count(*) as n from (
              select a_version as v_id, created_at from votes_pairwise where created_at >= %(d)s::date - 28 and not superseded
              union all
              select b_version, created_at from votes_pairwise where created_at >= %(d)s::date - 28 and not superseded) s
            group by 1, 2)
          select v_id, day, n from per""", {'d': today})
        counts = defaultdict(dict)
        for vid, day, n_ in cur.fetchall():
            counts[vid][day] = n_
        for vid, by_day in counts.items():
            n_today = by_day.get(today, 0)
            hist = [by_day.get(today - timedelta(days=k), 0) for k in range(1, 29)]
            z = brigade_z(n_today, hist)
            if n_today >= 30 and z >= 4:
                cur.execute("""insert into brigade_alerts (version_id, day, votes, baseline, z)
                               values (%s, %s, %s, %s, %s) on conflict (version_id, day) do nothing""",
                            (vid, today, n_today, float(np.mean(hist)), z))
                # quarantine the riskiest votes: arrived via a shared link, or from accounts under 2 days old
                cur.execute("""update votes_pairwise v set status = 'quarantined'
                                 from profiles p
                                where p.user_id = v.user_id and v.status = 'counted'
                                  and (v.created_at at time zone 'utc')::date = %s and (v.a_version = %s or v.b_version = %s)
                                  and (v.served_by = 'share' or p.created_at > now() - interval '2 days')""",
                            (today, vid, vid))
                cur.execute("""insert into moderation_actions (moderator_id, action, target_type, target_id, reason)
                               values (null, 'quarantine_votes', 'version', %s, %s)""",
                            (str(vid), f'vote spike z={z:.1f} ({n_today} votes vs baseline {np.mean(hist):.1f})'))

        # 2. Trust and reputation.
        cur.execute("""
          select p.user_id, extract(epoch from now() - p.created_at) / 86400, p.strikes,
                 count(distinct (v.created_at at time zone 'utc')::date), count(distinct c.universe_id), count(v.id)
            from profiles p
            left join votes_pairwise v on v.user_id = p.user_id
            left join character_versions cv on cv.id = v.a_version
            left join characters c on c.id = cv.character_id
           group by p.user_id, p.created_at, p.strikes""")
        trust = {}
        for uid, age, strikes, days, unis, nv in cur.fetchall():
            trust[uid] = trust_score(float(age), days, unis, nv, strikes)
        # Deleted accounts: their votes live on under an unlinked id with the trust they had.
        cur.execute('select voter_id, trust_score from retired_voters')
        retired = dict(cur.fetchall())
        # executemany pipelines the writes: one network round trip per batch, not per row
        cur.executemany('update profiles set trust_score = %s where user_id = %s',
                        [(t, uid) for uid, t in trust.items()])
        trust.update(retired)

        cur.execute("""
          select v.user_id, c.universe_id,
                 count(*) filter (where (v.result = 'a' and g.winner_version = v.a_version)
                                     or (v.result = 'b' and g.winner_version = v.b_version)),
                 count(*)
            from votes_pairwise v
            join gold_matchups g on (g.winner_version, g.loser_version) in ((v.a_version, v.b_version), (v.b_version, v.a_version))
            join character_versions cv on cv.id in (v.a_version, v.b_version)
            join characters c on c.id = cv.character_id
           where not v.superseded
           group by grouping sets ((v.user_id, c.universe_id), (v.user_id))""")
        rep = {}
        rep_rows = []
        for uid, uni, correct, total in cur.fetchall():
            # the universe join doubles each vote in the overall grouping; halve it
            if uni is None:
                correct, total = correct // 2, total // 2
            acc, weight = reputation(correct, total)
            rep[(uid, uni)] = (weight, total)
            rep_rows.append((uid, uni, acc, total))
        if rep_rows:
            cur.executemany("""insert into voter_reputation (user_id, universe_id, accuracy, n_gold, updated_at)
                           values (%s, %s, %s, %s, now())
                           on conflict (user_id, universe_id) do update
                           set accuracy = excluded.accuracy, n_gold = excluded.n_gold, updated_at = now()""",
                            rep_rows)

        def rep_weight(uid, uni):
            w, n_ = rep.get((uid, uni), (None, 0))
            if w is not None and n_ >= 3:
                return w
            return rep.get((uid, None), (reputation(0, 0)[1], 0))[0]

        # 3. Versions and evidence.
        cur.execute("""select v.id, v.character_id, c.universe_id, v.is_default, c.is_combatant
                         from character_versions v join characters c on c.id = v.character_id order by v.id""")
        versions = [dict(zip(('id', 'character_id', 'universe_id', 'is_default', 'is_combatant'), r)) for r in cur.fetchall()]
        uni_of = {v['id']: v['universe_id'] for v in versions}
        cur.execute("select version_id, dimension::text, mu, sigma from dimension_scores where source = 'evidence'")
        evidence = {(vid, d): (mu, sg) for vid, d, mu, sg in cur.fetchall()}
        # Approved feats override seeded evidence: the strongest feat sets the floor, more feats = tighter.
        cur.execute("""select version_id, dimension::text, max(value_index), count(*)
                         from feats where status = 'approved' group by 1, 2""")
        approved = defaultdict(int)
        for vid, d, top, cnt in cur.fetchall():
            seeded = evidence.get((vid, d), (float(top), 10.0))
            evidence[(vid, d)] = (max(float(top), seeded[0]), max(2.0, seeded[1] / math.sqrt(1 + cnt)))
            approved[vid] += cnt
            cur.execute("""insert into dimension_scores (version_id, dimension, source, mu, sigma, computed_at)
                           values (%s, %s, 'evidence', %s, %s, now())
                           on conflict (version_id, dimension, source) do update set mu = excluded.mu, sigma = excluded.sigma, computed_at = now()""",
                        (vid, d, *evidence[(vid, d)]))

        # 4. Votes with weights.
        cur.execute("""select user_id, a_version, b_version, dimension::text, result::text, confidence
                         from votes_pairwise where status = 'counted' and not superseded""")
        votes = []
        for uid, a, b, d, res, conf in cur.fetchall():
            w = trust.get(uid, 0.3) * 0.5 * (rep_weight(uid, uni_of[a]) + rep_weight(uid, uni_of[b])) * conf
            votes.append({'a': a, 'b': b, 'dim': d, 'y': {'a': 1.0, 'b': 0.0, 'tie': 0.5}[res], 'w': w, 'voter': uid})

        cur.execute("""select r.id, r.user_id, r.kind::text, i.version_id, i.position, i.tier
                         from rankings r join ranking_items i on i.ranking_id = r.id
                        order by r.id, i.position""")
        lists = defaultdict(lambda: {'items': []})
        for rid, uid, kind, vid, pos, tier in cur.fetchall():
            lists[rid]['user'] = uid; lists[rid]['kind'] = kind; lists[rid]['items'].append((vid, tier))
        rankings, tier_lists = [], []
        for l in lists.values():
            w = trust.get(l['user'], 0.3)
            if l['kind'] == 'ordered':
                rankings.append(([vid for vid, _ in l['items']], w))
            else:
                tier_lists.append(({vid: TIER_INDEX[t] for vid, t in l['items'] if t in TIER_INDEX}, w, l['user']))

        cur.execute("""select distinct on (version_id) version_id, rank from score_history
                        where dimension = 'overall' and computed_at <= now() - interval '7 days'
                        order by version_id, computed_at desc""")
        prev = {vid: r for vid, r in cur.fetchall() if r is not None}

        entries = compute(versions, evidence, votes, rankings, tier_lists, approved, prev)

        # 5. Write results.
        cur.execute('delete from dimension_scores where source in (%s, %s)', ('posterior', 'community'))
        char_of = {v['id']: v['character_id'] for v in versions}
        score_rows, history_rows, board_rows = [], [], []
        for vid, e in entries.items():
            for d, s in e['dimensions'].items():
                sigma = (s['high'] - s['low']) / (2 * M.Z80)
                score_rows.append((vid, d, 'posterior', s['mu'], sigma, e['n_votes']))
                if s['community'] is not None:
                    score_rows.append((vid, d, 'community', s['community'], sigma, e['n_votes']))
                history_rows.append((run_id, vid, d, s['mu'], sigma, e['rank'] if d == 'overall' else None))
            board_rows.append((vid, char_of[vid], e['rank'], e['overall'], e['overall_low'], e['overall_high'],
                               e['power_rating'], e['community_rating'], e['lore_rating'], e['lore_gap'], e['confidence'],
                               e['dispute'], e['tier'], e['rank_change_7d'], e['n_votes'], json.dumps(e['dimensions']),
                               e['fan_mu'], e['fan_low'], e['fan_high'], e['fan_n'], e['fan_rank']))
        cur.executemany("""insert into dimension_scores (version_id, dimension, source, mu, sigma, n_votes)
                           values (%s, %s, %s, %s, %s, %s)""", score_rows)
        cur.executemany("""insert into score_history (run_id, version_id, dimension, mu, sigma, rank)
                           values (%s, %s, %s, %s, %s, %s)""", history_rows)
        cur.executemany("""insert into leaderboard_entries (version_id, character_id, rank, overall, overall_low, overall_high,
                             power_rating, community_rating, lore_rating, lore_gap, confidence, dispute, tier,
                             rank_change_7d, n_votes, dimensions, fan_mu, fan_low, fan_high, fan_n, fan_rank, updated_at)
                           values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, now())
                           on conflict (version_id) do update set
                             rank = excluded.rank, overall = excluded.overall, overall_low = excluded.overall_low,
                             overall_high = excluded.overall_high, power_rating = excluded.power_rating,
                             community_rating = excluded.community_rating, lore_rating = excluded.lore_rating,
                             lore_gap = excluded.lore_gap, confidence = excluded.confidence, dispute = excluded.dispute,
                             tier = excluded.tier, rank_change_7d = excluded.rank_change_7d, n_votes = excluded.n_votes,
                             dimensions = excluded.dimensions, fan_mu = excluded.fan_mu, fan_low = excluded.fan_low,
                             fan_high = excluded.fan_high, fan_n = excluded.fan_n, fan_rank = excluded.fan_rank,
                             updated_at = now()""", board_rows)
        # versions removed from the roster drop off the board instead of lingering with stale scores
        if entries:
            cur.execute('delete from leaderboard_entries where not (version_id = any(%s))', (list(entries.keys()),))
        cur.execute('update rating_runs set finished_at = now(), n_votes = %s where id = %s', (len(votes), run_id))
        conn.commit()
    refresh_site()
    print(f'run {run_id}: {len(versions)} versions, {len(votes)} weighted votes, '
          f'{len(rankings)} rankings, {len(tier_lists)} tier lists')
    return run_id


def refresh_site():
    """Ask the website to drop cached pages so new scores show at once (optional)."""
    import os
    import urllib.request
    url, secret = os.environ.get('REVALIDATE_URL'), os.environ.get('REVALIDATE_SECRET')
    if not (url and secret):
        return
    req = urllib.request.Request(url, method='POST', headers={'Authorization': f'Bearer {secret}'})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            print(f'revalidate: HTTP {r.status}')
    except Exception as e:  # scores are saved either way; pages refresh within 10 minutes
        print(f'revalidate failed: {e}', file=sys.stderr)


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--db', help='Postgres connection string (service role)')
    p.add_argument('--json', help='seed.json path (demo mode)')
    p.add_argument('--votes', help='optional votes JSON for demo mode')
    p.add_argument('--out', default='data/scores.json')
    a = p.parse_args(argv)
    if a.db:
        run_db(a.db)
    elif a.json:
        run_json(a.json, a.out, a.votes)
    else:
        p.error('give --db or --json')


if __name__ == '__main__':
    sys.exit(main())

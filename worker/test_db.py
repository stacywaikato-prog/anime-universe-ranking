"""End-to-end tests against a real Postgres with the Supabase auth stub.

Needs PG_ADMIN_DSN (superuser on a scratch server), e.g.
  PG_ADMIN_DSN="host=/tmp/pg port=5433 user=postgres" pytest worker/test_db.py
"""
import json
import time
import os
import pathlib
import uuid

import psycopg
import pytest

import rate

ROOT = pathlib.Path(__file__).resolve().parent.parent
ADMIN = os.environ.get('PG_ADMIN_DSN')
pytestmark = pytest.mark.skipif(not ADMIN, reason='PG_ADMIN_DSN not set')
DB = 'api_test'


@pytest.fixture(scope='module')
def dsn():
    with psycopg.connect(ADMIN + ' dbname=postgres', autocommit=True) as c:
        c.execute(f'drop database if exists {DB}')
        c.execute(f'create database {DB}')
    d = f'{ADMIN} dbname={DB}'
    with psycopg.connect(d, autocommit=True) as c:
        for f in ['tests/sql/00_supabase_stub.sql', 'supabase/migrations/0001_schema.sql',
                  'supabase/migrations/0002_functions_rls.sql',
                  'supabase/migrations/0003_drop_public_profiles_view.sql', 'supabase/migrations/0004_rls_perf_indexes.sql', 'supabase/migrations/0005_profiles_forum.sql', 'supabase/migrations/0006_character_avatars.sql', 'supabase/migrations/0007_keep_votes_on_delete.sql', 'supabase/migrations/0008_matchup_coverage.sql', 'supabase/migrations/0009_fan_rankings.sql', 'supabase/migrations/0011_news.sql', 'supabase/migrations/0012_moderation_errors.sql',
                  'supabase/seed.sql']:
            c.execute((ROOT / f).read_text())
    rate.run_db(d)
    return d


def vid(c, slug):
    return c.execute("""select v.id from character_versions v join characters c on c.id = v.character_id
                         where c.slug = %s and v.is_default""", (slug,)).fetchone()[0]


def new_user(c, age_days=30):
    uid = uuid.uuid4()
    c.execute('insert into auth.users (id) values (%s)', (uid,))
    c.execute("update profiles set created_at = now() - %s * interval '1 day' where user_id = %s", (age_days, uid))
    return uid


class As:
    """Run statements as an authenticated (or anonymous) client, under RLS."""
    def __init__(self, conn, uid=None):
        self.c, self.uid = conn, uid

    def __enter__(self):
        self.c.execute('begin')
        self.c.execute('set local role %s' % ('authenticated' if self.uid else 'anon'))
        self.c.execute("select set_config('request.jwt.claim.sub', %s, true)", (str(self.uid) if self.uid else '',))
        return self.c

    def __exit__(self, et, *_):
        self.c.execute('rollback' if et else 'commit')
        return False


def vote(c, uid, a, b, winner, ms=4000, served='sampler'):
    with As(c, uid) as s:
        return s.execute('select cast_vote(%s, %s, %s, %s, %s, %s, true)',
                         (a, b, winner, 'overall', ms, served)).fetchone()[0]


@pytest.fixture
def conn(dsn):
    with psycopg.connect(dsn, autocommit=True) as c:
        yield c


def test_vote_requires_sign_in(conn):
    a, b = vid(conn, 'goku'), vid(conn, 'vegeta')
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with As(conn) as s:
            s.execute('select cast_vote(%s, %s, %s)', (a, b, a))


def test_vote_validation(conn):
    u = new_user(conn)
    g, v, light = vid(conn, 'goku'), vid(conn, 'vegeta'), vid(conn, 'light-yagami')
    with pytest.raises(psycopg.errors.InvalidParameterValue):
        vote(conn, u, g, g, g)
    with pytest.raises(psycopg.errors.InvalidParameterValue):
        vote(conn, u, g, light, g)          # non-combatant in a power vote
    with pytest.raises(psycopg.errors.InvalidParameterValue):
        vote(conn, u, g, v, vid(conn, 'saitama'))


def test_revote_supersedes_and_fast_votes_are_discounted(conn):
    u = new_user(conn)
    g, v = vid(conn, 'goku'), vid(conn, 'vegeta')
    vote(conn, u, g, v, g)
    r = vote(conn, u, g, v, v, ms=200)
    assert r['confidence'] == pytest.approx(0.05)
    rows = conn.execute('select result, superseded from votes_pairwise where user_id = %s order by id', (u,)).fetchall()
    assert [x[1] for x in rows] == [True, False]


def test_rls_votes_and_gold_are_private(conn):
    u1, u2 = new_user(conn), new_user(conn)
    vote(conn, u1, vid(conn, 'naruto-uzumaki'), vid(conn, 'sasuke-uchiha'), None)
    with As(conn, u2) as s:
        assert s.execute('select count(*) from votes_pairwise where user_id = %s', (u1,)).fetchone()[0] == 0
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            s.execute('select * from gold_matchups')
    with As(conn) as s:
        assert s.execute('select count(*) from votes_pairwise').fetchone()[0] == 0
        assert s.execute('select count(*) from leaderboard_entries').fetchone()[0] > 50


def test_users_cannot_raise_their_own_trust_or_role(conn):
    u = new_user(conn)
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with As(conn, u) as s:
            s.execute("update profiles set role = 'admin', trust_score = 1 where user_id = %s", (u,))
    with As(conn, u) as s:
        s.execute("update profiles set handle = 'test_user' where user_id = %s", (u,))


def test_vote_partitions_are_not_readable_directly(conn):
    u = new_user(conn)
    vote(conn, u, vid(conn, 'goku'), vid(conn, 'vegeta'), None)
    parts = [r[0] for r in conn.execute(
        "select inhrelid::regclass::text from pg_inherits where inhparent = 'votes_pairwise'::regclass").fetchall()]
    assert len(parts) >= 3
    for part in parts:
        for who in (None, new_user(conn)):
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                with As(conn, who) as s:
                    s.execute(f'select * from {part}')


def test_clients_cannot_write_tables_directly(conn):
    u = new_user(conn)
    a, b = vid(conn, 'goku'), vid(conn, 'vegeta')
    for sql, args in [
        ("insert into votes_pairwise (user_id, a_version, b_version, result) values (%s, %s, %s, 'a')", (u, a, b)),
        ("update leaderboard_entries set overall = 100", None),
        ("insert into gold_matchups values (%s, %s)", (b, a)),
        ("update profiles set role = 'admin' where user_id = %s", (u,)),
        ("insert into rankings (user_id, title) values (%s, 'x')", (u,)),
    ]:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            with As(conn, u) as s:
                s.execute(sql, args)


def test_rankings_visibility(conn):
    owner, other = new_user(conn), new_user(conn)
    items = json.dumps([{'version_id': vid(conn, 'rimuru-tempest'), 'position': 0},
                        {'version_id': vid(conn, 'goku'), 'position': 1}])
    with As(conn, owner) as s:
        priv = s.execute("select save_ranking(null, 'Mine', 'ordered', 'private', %s)", (items,)).fetchone()[0]
        unl = s.execute("select save_ranking(null, 'Link only', 'ordered', 'unlisted', %s)", (items,)).fetchone()[0]
        pub = s.execute("select save_ranking(null, 'Public', 'ordered', 'public', %s)", (items,)).fetchone()[0]
        s.execute("select save_ranking(%s, 'Mine v2', 'ordered', 'private', %s)", (priv['id'], items))
    with As(conn, other) as s:
        titles = {r[0] for r in s.execute('select title from rankings').fetchall()}
        assert 'Public' in titles and 'Mine v2' not in titles and 'Link only' not in titles
        assert s.execute('select get_ranking_by_slug(%s)', (priv['share_slug'],)).fetchone()[0] is None
        shared = s.execute('select get_ranking_by_slug(%s)', (unl['share_slug'],)).fetchone()[0]
        assert shared['title'] == 'Link only' and len(shared['items']) == 2
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            s.execute("select save_ranking(%s, 'hijack', 'ordered', 'public', '[]')", (pub['id'],))
    with As(conn, owner) as s:
        assert s.execute('select count(*) from ranking_revisions where ranking_id = %s', (priv['id'],)).fetchone()[0] == 2


def test_feats_need_moderator_review(conn):
    u, mod = new_user(conn), new_user(conn)
    conn.execute("update profiles set role = 'moderator' where user_id = %s", (mod,))
    v = vid(conn, 'levi-ackerman')
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with As(conn, u) as s:   # cannot self-assign a value
            s.execute("""insert into feats (version_id, dimension, description, source_ref, submitted_by, value_index)
                         values (%s, 'speed', 'Outpaces a Titan nape strike', 'Manga ch. 69', %s, 99)""", (v, u))
    with As(conn, u) as s:
        fid = s.execute("""insert into feats (version_id, dimension, description, source_ref, submitted_by)
                           values (%s, 'speed', 'Cuts down the Beast Titan mid-throw', 'Manga ch. 80', %s)
                           returning id""", (v, u)).fetchone()[0]
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with As(conn, u) as s:
            s.execute('select review_feat(%s, true, 20)', (fid,))
    with As(conn, mod) as s:
        s.execute("select review_feat(%s, true, 20, 'checked chapter')", (fid,))
    with As(conn) as s:
        assert s.execute("select status from feats where id = %s", (fid,)).fetchone()[0] == 'approved'


def pool_size(conn, universes=None):
    q = """select count(*) from character_versions cv join characters c on c.id = cv.character_id
            join leaderboard_entries le on le.version_id = cv.id where cv.is_default and c.is_combatant"""
    if universes:
        q += ' and c.universe_id = any(%s)'
        return conn.execute(q, (universes,)).fetchone()[0]
    return conn.execute(q).fetchone()[0]


def test_matchups_are_main_versions_of_two_different_characters(conn):
    with As(conn) as s:
        for _ in range(30):
            a, b, served = s.execute("select * from next_matchup('overall')").fetchone()
            ca, cb = (s.execute('select character_id, is_default from character_versions where id = %s', (x,)).fetchone() for x in (a, b))
            assert ca[0] != cb[0] and ca[1] and cb[1] and served == 'sampler'


def test_signed_in_user_sees_every_pair_once_before_any_repeat(conn):
    uid = new_user(conn, age_days=60)
    unis = [r[0] for r in conn.execute("""select c.universe_id from characters c join character_versions cv on cv.character_id = c.id
                                           where cv.is_default and c.is_combatant group by c.universe_id
                                           having count(*) >= 2 order by count(*) desc limit 2""").fetchall()]
    conn.execute('insert into known_universes (user_id, universe_id) select %s, unnest(%s::bigint[])', (uid, unis))
    n = pool_size(conn, unis)
    total = n * (n - 1) // 2
    seen = []
    for _ in range(total):
        with As(conn, uid) as s:
            a, b, _served = s.execute("select * from next_matchup('overall')").fetchone()
        seen.append((min(a, b), max(a, b)))
    assert len(set(seen)) == total, 'a pair repeated before all pairs were shown'
    with As(conn, uid) as s:  # cycle restarts with the pair seen longest ago
        a, b, _ = s.execute("select * from next_matchup('overall')").fetchone()
    assert (min(a, b), max(a, b)) == seen[0]


def test_voted_pairs_never_come_back_and_all_voted_means_done(conn):
    uid = new_user(conn, age_days=60)
    uni = conn.execute("""select c.universe_id from characters c join character_versions cv on cv.character_id = c.id
                           where cv.is_default and c.is_combatant group by c.universe_id having count(*) = 2 limit 1""").fetchone()
    if uni is None:
        pytest.skip('seed has no series with exactly two combatants')
    conn.execute('insert into known_universes (user_id, universe_id) values (%s, %s)', (uid, uni[0]))
    with As(conn, uid) as s:
        a, b, _ = s.execute("select * from next_matchup('overall')").fetchone()
    vote(conn, uid, a, b, a)
    with As(conn, uid) as s:
        assert s.execute("select * from next_matchup('overall')").fetchone() is None
        assert s.execute("select * from next_matchup('speed')").fetchone() is not None  # other questions still open


def test_signed_out_visitors_are_not_shown_excluded_pairs(conn):
    with As(conn) as s:
        excluded = []
        for _ in range(40):
            a, b, _ = s.execute("select * from next_matchup('overall', %s)", (excluded,)).fetchone()
            key = f'{min(a, b)}-{max(a, b)}'
            assert key not in excluded
            excluded.append(key)


def test_votes_move_rankings_and_brigades_do_not(conn, dsn):
    tanjiro, muzan = vid(conn, 'tanjiro-kamado'), vid(conn, 'muzan-kibutsuji')
    levi, goku = vid(conn, 'levi-ackerman'), vid(conn, 'goku')
    before = dict(conn.execute('select version_id, overall from leaderboard_entries').fetchall())

    # 40 established voters think Tanjiro (final) beats Muzan; each also passes a gold check.
    gold_w, gold_l = vid(conn, 'meruem'), vid(conn, 'zenitsu-agatsuma')
    for _ in range(40):
        u = new_user(conn, age_days=60)
        vote(conn, u, gold_w, gold_l, gold_w)
        vote(conn, u, tanjiro, muzan, tanjiro)
    # 80 brand-new accounts arrive from one shared link to push Levi over Goku.
    for _ in range(80):
        u = new_user(conn, age_days=0)
        vote(conn, u, levi, goku, levi, served='share')
    # backdate the established votes so today's spike stands out against a baseline
    conn.execute("""update votes_pairwise set created_at = now() - (1 + (id % 20)) * interval '1 day'
                     where served_by = 'sampler'""")
    rate.run_db(dsn)

    after = dict(conn.execute('select version_id, overall from leaderboard_entries').fetchall())
    assert after[tanjiro] > before[tanjiro]
    assert after[muzan] < before[muzan]
    assert after[goku] > after[levi] + 50
    assert abs(after[levi] - before[levi]) < 2

    assert conn.execute('select count(*) from brigade_alerts where version_id in (%s, %s)', (levi, goku)).fetchone()[0] >= 1
    assert conn.execute("select count(*) from votes_pairwise where status = 'quarantined'").fetchone()[0] == 80
    community = conn.execute("""select mu from dimension_scores where version_id = %s and dimension = 'overall'
                                and source = 'community'""", (tanjiro,)).fetchone()
    assert community is not None
    # Fan Vote board: votes-only ratings stored, and the crowd's pick ranks above the loser.
    t_fan, m_fan = (conn.execute('select fan_mu, fan_n, fan_rank from leaderboard_entries where version_id = %s', (x,)).fetchone()
                    for x in (tanjiro, muzan))
    assert t_fan[1] >= 40 and m_fan[1] >= 40 and t_fan[0] > m_fan[0]
    assert t_fan[2] is not None and m_fan[2] is not None and t_fan[2] < m_fan[2]
    best, worst = conn.execute('select max(accuracy), min(accuracy) from voter_reputation where universe_id is null and n_gold > 0').fetchone()
    assert best > 0.75   # passed the Meruem vs Zenitsu gold check
    assert worst < 0.75  # brigade accounts also failed the Goku vs Levi gold check


# ───────────────────────── Profiles and forum (migration 0005) ─────────────────────────

def named_user(c, name, avatar='https://cdn.discordapp.com/a.png'):
    uid = uuid.uuid4()
    c.execute('insert into auth.users (id, raw_user_meta_data) values (%s, %s)',
              (uid, psycopg.types.json.Jsonb({'full_name': name, 'avatar_url': avatar})))
    return uid


def test_new_accounts_get_name_avatar_and_handle(conn):
    uid = named_user(conn, 'Stacy W')
    h, name, av = conn.execute('select handle, display_name, avatar_url from profiles where user_id = %s', (uid,)).fetchone()
    assert name == 'Stacy W' and av.startswith('https://')
    assert h.startswith('stacy_w_') and len(h) <= 24


def test_profile_edit_validates_and_keeps_order(conn):
    uid = named_user(conn, 'Edit Me')
    favs = {'anime': ['Naruto', ' naruto ', 'Bleach', ''], 'manhwa': ['Solo Leveling'], 'junk': ['x']}
    with As(conn, uid) as s:
        s.execute('select update_profile(%s, %s, %s, %s)', ('edit_me_1', 'Edit', 'Hi', psycopg.types.json.Jsonb(favs)))
    got = conn.execute('select handle, favourites from profiles where user_id = %s', (uid,)).fetchone()
    assert got[0] == 'edit_me_1'
    assert got[1]['anime'] == ['Naruto', 'Bleach'] and got[1]['manhwa'] == ['Solo Leveling'] and 'junk' not in got[1]
    with pytest.raises(psycopg.errors.InvalidParameterValue):
        with As(conn, uid) as s:
            s.execute('select update_profile(%s, %s, %s, %s)', ('bad handle!', 'x', '', psycopg.types.json.Jsonb({})))
    with pytest.raises(psycopg.errors.InvalidParameterValue):
        with As(conn, uid) as s:
            s.execute('select update_profile(%s, %s, %s, %s)',
                      ('edit_me_1', 'x', '', psycopg.types.json.Jsonb({'manga': [f't{i}' for i in range(11)]})))


def test_profile_shows_top_picks_and_hides_recent_votes_from_others(conn):
    me, other = named_user(conn, 'Picker'), named_user(conn, 'Viewer')
    conn.execute("update profiles set created_at = now() - interval '30 days' where user_id in (%s, %s)", (me, other))
    a, b = vid(conn, 'goku'), vid(conn, 'vegeta')
    vote(conn, me, a, b, a)
    handle = conn.execute('select handle from profiles where user_id = %s', (me,)).fetchone()[0]
    with As(conn, me) as s:
        mine = s.execute('select get_profile(%s)', (handle,)).fetchone()[0]
    with As(conn, other) as s:
        theirs = s.execute('select get_profile(%s)', (handle,)).fetchone()[0]
    assert mine['votes'] == 1 and mine['top_picks'][0]['slug'] == 'goku' and len(mine['recent']) == 1
    assert theirs['votes'] == 1 and theirs['top_picks'][0]['slug'] == 'goku' and theirs['recent'] is None


def test_forum_post_reply_and_permissions(conn):
    alice, bob = named_user(conn, 'Alice'), named_user(conn, 'Bob')
    with pytest.raises(psycopg.errors.InsufficientPrivilege):  # signed out
        with As(conn) as s:
            s.execute("select forum_create_thread('general', 'Hello', 'Body')")
    with As(conn, alice) as s:
        tid = s.execute("select forum_create_thread('matchups', 'Goku vs Saitama', 'Who wins?')").fetchone()[0]
    with As(conn, bob) as s:
        pid = s.execute('select forum_reply(%s, %s)', (tid, 'Saitama')).fetchone()[0]
    with pytest.raises(psycopg.errors.InsufficientPrivilege):  # cannot delete someone else's thread
        with As(conn, bob) as s:
            s.execute("select forum_set_status('thread', %s, 'deleted')", (tid,))
    with pytest.raises(psycopg.errors.InsufficientPrivilege):  # no direct writes
        with As(conn, bob) as s:
            s.execute("insert into forum_posts (thread_id, user_id, body) values (%s, %s, 'x')", (tid, bob))
    with As(conn) as s:
        t = s.execute('select forum_thread(%s)', (tid,)).fetchone()[0]
        listing = s.execute("select forum_list('matchups')").fetchone()[0]
    assert t['author']['display_name'] == 'Alice' and t['posts'][0]['body'] == 'Saitama'
    assert any(x['id'] == tid and x['reply_count'] == 1 for x in listing)
    with As(conn, bob) as s:
        s.execute("select forum_set_status('post', %s, 'deleted')", (pid,))
    with As(conn) as s:
        t = s.execute('select forum_thread(%s)', (tid,)).fetchone()[0]
    assert t['posts'] == []
    assert conn.execute('select reply_count from forum_threads where id = %s', (tid,)).fetchone()[0] == 0


def test_forum_rate_limits(conn):
    uid = named_user(conn, 'Spammer')
    with As(conn, uid) as s:
        for i in range(5):
            s.execute("select forum_create_thread('general', %s, 'x')", (f'Thread {i}',))
    with pytest.raises(psycopg.errors.ProgramLimitExceeded):
        with As(conn, uid) as s:
            s.execute("select forum_create_thread('general', 'One more', 'x')")
    tid = conn.execute('select id from forum_threads where user_id = %s limit 1', (uid,)).fetchone()[0]
    with As(conn, uid) as s:
        for i in range(10):
            s.execute('select forum_reply(%s, %s)', (tid, f'r{i}'))
    with pytest.raises(psycopg.errors.ProgramLimitExceeded):
        with As(conn, uid) as s:
            s.execute('select forum_reply(%s, %s)', (tid, 'too many'))


def test_character_avatar_replaces_sign_in_photo(conn):
    uid = named_user(conn, 'Avatar Fan', avatar='https://lh3.googleusercontent.com/me.png')
    goku = conn.execute("select id, image_url from characters where slug = 'goku'").fetchone()
    conn.execute("update characters set image_url = 'https://s4.anilist.co/goku.png' where id = %s and image_url is null", (goku[0],))
    art = conn.execute('select image_url from characters where id = %s', (goku[0],)).fetchone()[0]
    handle = conn.execute('select handle from profiles where user_id = %s', (uid,)).fetchone()[0]
    with As(conn, uid) as s:
        s.execute('select set_avatar(%s)', (goku[0],))
        p = s.execute('select get_profile(%s)', (handle,)).fetchone()[0]
    assert p['avatar_url'] == art and p['signin_avatar_url'].startswith('https://lh3')
    with As(conn, uid) as s:
        s.execute('select set_avatar(null)')
    with As(conn) as s:
        p = s.execute('select get_profile(%s)', (handle,)).fetchone()[0]
    assert p['avatar_url'].startswith('https://lh3') and p['signin_avatar_url'] is None


def test_deleting_account_keeps_votes_unlinked_and_removes_the_rest(conn):
    uid = named_user(conn, 'Leaving Soon')
    conn.execute("update profiles set created_at = now() - interval '30 days', trust_score = 0.8 where user_id = %s", (uid,))
    a, b = vid(conn, 'goku'), vid(conn, 'vegeta')
    vote(conn, uid, a, b, a)
    with As(conn, uid) as s:
        tid = s.execute("select forum_create_thread('general', 'Bye thread', 'x')").fetchone()[0]
    conn.execute("""insert into feats (version_id, dimension, description, source_ref, submitted_by, status)
                    values (%s, 'overall', 'pending feat', 'ch 1', %s, 'pending'),
                           (%s, 'overall', 'approved feat', 'ch 2', %s, 'approved')""", (a, uid, a, uid))
    before = conn.execute('select count(*) from votes_pairwise where a_version = %s and b_version = %s', (min(a, b), max(a, b))).fetchone()[0]

    conn.execute('delete from auth.users where id = %s', (uid,))

    assert conn.execute('select count(*) from votes_pairwise where a_version = %s and b_version = %s', (min(a, b), max(a, b))).fetchone()[0] == before
    assert conn.execute('select count(*) from votes_pairwise where user_id = %s', (uid,)).fetchone()[0] == 0
    tomb = conn.execute("""select v.user_id, r.trust_score from votes_pairwise v join retired_voters r on r.voter_id = v.user_id
                            where v.a_version = %s and v.b_version = %s order by v.created_at desc limit 1""", (min(a, b), max(a, b))).fetchone()
    assert tomb is not None and tomb[1] == 0.8
    assert conn.execute('select count(*) from profiles where user_id = %s', (uid,)).fetchone()[0] == 0
    assert conn.execute('select count(*) from forum_threads where id = %s', (tid,)).fetchone()[0] == 0
    feats = conn.execute("select description, submitted_by from feats where description in ('pending feat', 'approved feat')").fetchall()
    assert feats == [('approved feat', None)]
    with As(conn) as s:  # clients can't see the mapping table
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            s.execute('select * from retired_voters')


# ───────────────────────── Fan rankings and comparisons (migration 0009) ─────────────────────────

def voter_with_handle(conn, name):
    uid = named_user(conn, name)
    conn.execute("update profiles set created_at = now() - interval '60 days' where user_id = %s", (uid,))
    return uid, conn.execute('select handle from profiles where user_id = %s', (uid,)).fetchone()[0]


def test_personal_ranking_follows_your_own_votes(conn):
    uid, handle = voter_with_handle(conn, 'Ranker One')
    goku, vegeta, levi = vid(conn, 'goku'), vid(conn, 'vegeta'), vid(conn, 'levi-ackerman')
    vote(conn, uid, levi, goku, levi)      # deliberately against the evidence
    vote(conn, uid, levi, vegeta, levi)
    vote(conn, uid, goku, vegeta, goku)
    with As(conn) as s:
        r = s.execute('select get_vote_ranking(%s)', (handle,)).fetchone()[0]
    order = [x['slug'] for x in r['rows']]
    assert order == ['levi-ackerman', 'goku', 'vegeta']
    assert r['rows'][0]['wins'] == 2 and r['rows'][0]['games'] == 2 and r['votes'] == 3


def test_compare_two_people_agreement_and_privacy(conn):
    a, ha = voter_with_handle(conn, 'Agree A')
    b, hb = voter_with_handle(conn, 'Agree B')
    goku, vegeta, levi = vid(conn, 'goku'), vid(conn, 'vegeta'), vid(conn, 'levi-ackerman')
    for u in (a, b):
        vote(conn, u, goku, vegeta, goku)
        vote(conn, u, goku, levi, goku)
    vote(conn, a, vegeta, levi, vegeta)
    vote(conn, b, vegeta, levi, levi)       # one disagreement
    with As(conn) as s:
        c = s.execute('select compare_rankings(%s, %s)', (ha, hb)).fetchone()[0]
    assert c['together']['shared'] == 3 and c['together']['pairs'] == 3
    assert c['together']['agreement'] == 67  # 2 of 3 character pairs ordered the same way
    rows = {x['slug']: x for x in c['rows']}
    assert rows['goku']['a_rank'] == 1 and rows['goku']['b_rank'] == 1
    assert rows['vegeta']['gap'] == 1
    # B hides their rankings: others can't compare, B still can.
    with As(conn, b) as s:
        s.execute('select set_rankings_private(true)')
    with As(conn, a) as s:
        assert s.execute('select compare_rankings(%s, %s)', (ha, hb)).fetchone()[0] is None
        assert s.execute('select get_vote_ranking(%s)', (hb,)).fetchone()[0] is None
    with As(conn, b) as s:
        assert s.execute('select get_vote_ranking(%s)', (hb,)).fetchone()[0] is not None
    with pytest.raises(psycopg.errors.InsufficientPrivilege):  # raw votes stay private
        with As(conn, a) as s:
            s.execute('select * from personal_ranking(%s)', (b,))


def test_news_worker_saves_tags_dedupes_and_is_read_only(conn, dsn):
    import news
    goku_uni = conn.execute("select universe_id from characters where slug = 'goku'").fetchone()[0]
    uni_name = conn.execute('select name from universes where id = %s', (goku_uni,)).fetchone()[0]
    date = time.strftime('%a, %d %b %Y %H:%M:%S GMT', time.gmtime(time.time() - 600))
    feed = f"""<?xml version="1.0"?><rss version="2.0"><channel>
      <item><title>{uni_name} movie announced, Goku returns</title><link>https://news.example/goku</link>
        <description>Big news.</description><pubDate>{date}</pubDate></item></channel></rss>""".encode()
    conn.commit()
    assert news.run(dsn, fetcher=lambda url: feed) == 1   # same story in every feed is saved once
    news.run(dsn, fetcher=lambda url: feed)                # and re-running doesn't duplicate it
    row = conn.execute("select source, universe_ids, character_ids from news_items where url = 'https://news.example/goku'").fetchone()
    goku = conn.execute("select id from characters where slug = 'goku'").fetchone()[0]
    assert goku_uni in row[1] and goku in row[2]
    assert conn.execute('select count(*) from news_items').fetchone()[0] == 1
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with As(conn) as s:
            s.execute("insert into news_items (url, title, source, published_at) values ('https://x.y/z', 't', 's', now())")
    conn.execute('delete from news_items')
    conn.commit()


# ───────────────────────── Automod, strikes, error log (migration 0012) ─────────────────────────

def test_automod_blocks_slurs_and_new_account_links(conn):
    new = named_user(conn, 'Fresh Account')
    old = named_user(conn, 'Old Account')
    conn.execute("update profiles set created_at = now() - interval '10 days' where user_id = %s", (old,))
    with pytest.raises(psycopg.errors.InvalidParameterValue):
        with As(conn, new) as s:
            s.execute("select forum_create_thread('general', 'Hello', 'you are a RETARD')")
    with pytest.raises(psycopg.errors.InvalidParameterValue):
        with As(conn, new) as s:
            s.execute("select forum_create_thread('general', 'My site', 'check https://spam.example')")
    with As(conn, old) as s:  # established accounts can link; 'retardant' is not the word
        s.execute("select forum_create_thread('general', 'Fire retardant feats', 'see https://example.com/ch1')")


def test_three_reports_hide_a_post_and_mod_hide_gives_a_strike(conn):
    author = named_user(conn, 'Reported Author')
    with As(conn, author) as s:
        tid = s.execute("select forum_create_thread('general', 'Hot take', 'Saitama loses')").fetchone()[0]
    for i in range(3):
        r = named_user(conn, f'Reporter {i}')
        with As(conn, r) as s:
            s.execute("insert into reports (reporter_id, target_type, target_id, reason) values (%s, 'forum_thread', %s, 'rude')", (r, str(tid)))
    assert conn.execute('select status from forum_threads where id = %s', (tid,)).fetchone()[0] == 'hidden'
    assert conn.execute('select strikes from profiles where user_id = %s', (author,)).fetchone()[0] == 0  # auto-hide is no strike

    mod = named_user(conn, 'The Mod')
    conn.execute("update profiles set role = 'moderator' where user_id = %s", (mod,))
    with As(conn, mod) as s:
        s.execute("select forum_set_status('thread', %s, 'visible')", (tid,))
        s.execute("select forum_set_status('thread', %s, 'hidden')", (tid,))
    assert conn.execute('select strikes from profiles where user_id = %s', (author,)).fetchone()[0] == 1
    assert conn.execute("select count(*) from reports where target_id = %s and status = 'open'", (str(tid),)).fetchone()[0] == 0


def test_error_log_alerts_once_an_hour_per_error(conn):
    first = conn.execute("select log_error('fp-test', 'server', 'boom', null, '/x')").fetchone()[0]
    again = conn.execute("select log_error('fp-test', 'server', 'boom', null, '/x')").fetchone()[0]
    assert first is True and again is False
    assert conn.execute("select count from error_events where fingerprint = 'fp-test'").fetchone()[0] == 2
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with As(conn) as s:
            s.execute("select log_error('x', 'server', 'y', null, null)")

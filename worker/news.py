"""Anime and manga news from publishers' RSS feeds.

Stores headline, a short plain-text excerpt and the link (never the full article or images),
tags each story with the series and characters on the site, and prunes stories after 30 days.

  python worker/news.py --db "$DATABASE_URL"
"""
from __future__ import annotations

import argparse
import html
import re
import sys
import time
from calendar import timegm
from datetime import datetime, timezone

# (source name, feed url, anime-only?) — general gaming feeds keep only anime/manga stories.
FEEDS = [
    ('MyAnimeList', 'https://myanimelist.net/rss/news.xml', True),
    ('Anime News Network', 'https://www.animenewsnetwork.com/all/rss.xml?ann-edition=us', True),
    ('Anime UK News', 'https://animeuknews.net/feed', True),
    ('Kotaku', 'https://kotaku.com/rss', False),
    ('IGN', 'https://feeds.feedburner.com/ign/all', False),
    ('Gameranx', 'https://gameranx.com/feed/', False),
]
ANIME_WORDS = re.compile(
    r'\b(anime|manga|manhwa|manhua|webtoon|light novel|crunchyroll|shonen|shounen|shueisha|kodansha|'
    r'viz media|isekai|mangaka|seinen|shojo|shoujo|otaku)\b', re.I)
MAX_AGE_DAYS = 30
SUMMARY_CHARS = 220
USER_AGENT = 'AnimePowerIndexNews/1.0 (+https://anime-power-index.vercel.app)'


def clean(text: str | None) -> str:
    """HTML to one line of plain text."""
    text = re.sub(r'<[^>]+>', ' ', text or '')
    return re.sub(r'\s+', ' ', html.unescape(text)).strip()


def excerpt(text: str, limit: int = SUMMARY_CHARS) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(' ', 1)[0].rstrip(',;:-–— ')
    return cut + '…'


def build_matchers(universes, characters):
    """Word-boundary patterns for series names and character names/aliases (ambiguous short ones skipped)."""
    def pattern(names):
        names = sorted({n.strip() for n in names if n and len(n.strip()) >= 4}, key=len, reverse=True)
        if not names:
            return None
        return re.compile(r'(?<![\w])(' + '|'.join(re.escape(n) for n in names) + r')(?![\w])', re.I)
    uni = [(uid, pattern([name])) for uid, name in universes]
    chars = [(cid, uid, pattern([name, *aliases])) for cid, uid, name, aliases in characters]
    return [(i, p) for i, p in uni if p], [(c, u, p) for c, u, p in chars if p]


def tag(text: str, uni_matchers, char_matchers):
    universes = {uid for uid, p in uni_matchers if p.search(text)}
    characters = set()
    for cid, uid, p in char_matchers:
        if p.search(text):
            characters.add(cid)
            universes.add(uid)
    return sorted(universes), sorted(characters)


def parse_feed(source: str, raw: bytes, anime_only: bool, uni_matchers, char_matchers, now: float):
    import feedparser
    feed = feedparser.parse(raw)
    out = []
    for e in feed.entries:
        url = (e.get('link') or '').strip()
        title = clean(e.get('title'))[:300]
        if not url.startswith(('http://', 'https://')) or not title:
            continue
        summary = excerpt(clean(e.get('summary') or e.get('description')))
        when = e.get('published_parsed') or e.get('updated_parsed')
        ts = timegm(when) if when else now
        if ts > now + 3600 or now - ts > MAX_AGE_DAYS * 86400:
            continue
        text = f'{title} {summary}'
        universes, characters = tag(text, uni_matchers, char_matchers)
        if not anime_only and not (ANIME_WORDS.search(text) or universes):
            continue  # gaming sites: anime/manga stories only
        out.append({'url': url, 'title': title, 'summary': summary or None, 'source': source,
                    'published_at': datetime.fromtimestamp(ts, timezone.utc),
                    'universe_ids': universes, 'character_ids': characters})
    return out


def fetch(url: str) -> bytes:
    import urllib.request
    req = urllib.request.Request(url, headers={'User-Agent': USER_AGENT, 'Accept': 'application/rss+xml, application/xml, text/xml'})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read(5_000_000)


def run(dsn: str, fetcher=fetch) -> int:
    import psycopg
    now = time.time()
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        cur.execute('select id, name from universes')
        universes = cur.fetchall()
        cur.execute('select id, universe_id, name, aliases from characters')
        characters = cur.fetchall()
        uni_m, char_m = build_matchers(universes, characters)

        items, ok = [], 0
        for source, url, anime_only in FEEDS:
            try:
                got = parse_feed(source, fetcher(url), anime_only, uni_m, char_m, now)
                items += got
                ok += 1
                print(f'news: {source}: {len(got)} stories')
            except Exception as e:  # one broken feed never stops the others
                print(f'news: {source} failed: {e}', file=sys.stderr)

        seen, rows = set(), []
        for it in items:
            if it['url'] in seen:
                continue
            seen.add(it['url'])
            rows.append((it['url'], it['title'], it['summary'], it['source'], it['published_at'],
                         it['universe_ids'], it['character_ids']))
        if rows:
            cur.executemany("""
                insert into news_items (url, title, summary, source, published_at, universe_ids, character_ids)
                values (%s, %s, %s, %s, %s, %s, %s)
                on conflict (url) do update set title = excluded.title, summary = excluded.summary,
                  universe_ids = excluded.universe_ids, character_ids = excluded.character_ids""", rows)
        cur.execute("delete from news_items where published_at < now() - make_interval(days => %s)", (MAX_AGE_DAYS,))
        conn.commit()
        print(f'news: {len(rows)} stories saved from {ok}/{len(FEEDS)} feeds')
        if ok == 0:
            cur.execute("select log_error(%s, 'worker', %s, null, '/news')", ('news-all-feeds-failed', 'News: every feed failed this hour'))
            conn.commit()
        return len(rows)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--db', required=True)
    run(ap.parse_args().db)

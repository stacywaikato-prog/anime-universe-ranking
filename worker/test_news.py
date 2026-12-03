import time

import news

RSS = b"""<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>
<item><title>Jujutsu Kaisen season 3 date revealed</title><link>https://example.com/a</link>
  <description>&lt;p&gt;Gojo and &lt;b&gt;Sukuna&lt;/b&gt; return in the Culling Game arc.&lt;/p&gt;</description>
  <pubDate>%s</pubDate></item>
<item><title>GTA 6 patch notes</title><link>https://example.com/b</link><description>Bug fixes.</description>
  <pubDate>%s</pubDate></item>
<item><title>New isekai anime announced</title><link>https://example.com/c</link><description>A new show.</description>
  <pubDate>%s</pubDate></item>
<item><title>Old story</title><link>https://example.com/d</link><description>x</description>
  <pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item>
</channel></rss>"""

NOW = time.time()
DATE = time.strftime('%a, %d %b %Y %H:%M:%S GMT', time.gmtime(NOW - 3600)).encode()
RAW = RSS % (DATE, DATE, DATE)
UNI, CHARS = news.build_matchers([(1, 'Jujutsu Kaisen'), (2, 'Naruto')],
                                 [(10, 1, 'Satoru Gojo', ['Gojo']), (11, 1, 'Ryomen Sukuna', ['Sukuna']),
                                  (12, 2, 'Naruto Uzumaki', ['Naruto'])])


def test_anime_feed_keeps_recent_stories_tags_them_and_strips_html():
    items = news.parse_feed('MAL', RAW, True, UNI, CHARS, NOW)
    by_url = {i['url']: i for i in items}
    assert set(by_url) == {'https://example.com/a', 'https://example.com/b', 'https://example.com/c'}  # old one dropped
    jjk = by_url['https://example.com/a']
    assert jjk['universe_ids'] == [1] and jjk['character_ids'] == [10, 11]
    assert '<' not in jjk['summary'] and 'Sukuna' in jjk['summary']


def test_gaming_feed_keeps_only_anime_stories():
    items = news.parse_feed('Kotaku', RAW, False, UNI, CHARS, NOW)
    assert {i['url'] for i in items} == {'https://example.com/a', 'https://example.com/c'}


def test_excerpt_is_short_and_ends_cleanly():
    long = 'word ' * 200
    e = news.excerpt(long.strip())
    assert len(e) <= news.SUMMARY_CHARS + 1 and e.endswith('…')

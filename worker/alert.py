"""Log a worker failure to error_events and, at most hourly per error, post it to Discord.

  python worker/alert.py "message"   (DATABASE_URL and optional DISCORD_ALERT_WEBHOOK in the environment)
"""
import hashlib
import json
import os
import sys
import urllib.request


def main(message: str) -> None:
    fp = hashlib.sha256(f'worker|{message.split(":")[0]}'.encode()).hexdigest()[:32]
    alert = True
    dsn = os.environ.get('DATABASE_URL')
    if dsn:
        try:
            import psycopg
            with psycopg.connect(dsn) as conn:
                alert = conn.execute('select log_error(%s, %s, %s, null, null)', (fp, 'worker', message[:500])).fetchone()[0]
        except Exception as e:  # the database may be the thing that's down; still try Discord
            print(f'alert: could not log: {e}', file=sys.stderr)
    hook = os.environ.get('DISCORD_ALERT_WEBHOOK', '')
    if alert and hook.startswith('https://discord.com/api/webhooks/'):
        body = json.dumps({'username': 'Anime Power Index', 'content': f'⚠️ **worker error**: {message[:1500]}',
                           'allowed_mentions': {'parse': []}}).encode()
        req = urllib.request.Request(hook, data=body, method='POST', headers={'Content-Type': 'application/json', 'User-Agent': 'AnimePowerIndex/1.0'})
        urllib.request.urlopen(req, timeout=10).read()


if __name__ == '__main__':
    main(' '.join(sys.argv[1:]) or 'Worker failed')

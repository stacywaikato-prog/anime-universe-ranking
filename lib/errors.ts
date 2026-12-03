import 'server-only';
import { IS_LIVE, SITE_URL } from './config';
import { supabaseAdmin } from './supabase/server';

export type ErrorReport = { source: 'server' | 'browser' | 'worker'; message: string; detail?: string | null; url?: string | null };

/** Same error = same fingerprint, so repeats are counted rather than stored again. */
async function fingerprint(r: ErrorReport) {
  const firstFrame = (r.detail ?? '').split('\n').find((l) => l.includes('at ')) ?? '';
  const bytes = new TextEncoder().encode(`${r.source}|${r.message.slice(0, 200)}|${firstFrame.trim()}`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Log an error and, at most once an hour per distinct error, post an alert to Discord
 * (when DISCORD_ALERT_WEBHOOK is set in Vercel). Never throws: reporting must not cause errors.
 */
export async function reportError(r: ErrorReport) {
  if (!IS_LIVE || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const { data: alert } = await supabaseAdmin().rpc('log_error', {
      p_fp: await fingerprint(r), p_source: r.source, p_message: r.message.slice(0, 500),
      p_detail: r.detail?.slice(0, 4000) ?? null, p_url: r.url?.slice(0, 500) ?? null,
    });
    const hook = process.env.DISCORD_ALERT_WEBHOOK;
    if (alert && hook?.startsWith('https://discord.com/api/webhooks/')) {
      const where = r.url ? `\nPage: ${r.url.startsWith('/') ? SITE_URL + r.url : r.url}` : '';
      await fetch(hook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'Anime Power Index',
          content: `⚠️ **${r.source} error**: ${r.message.slice(0, 300)}${where}\nDetails: ${SITE_URL}/moderate#errors`,
          allowed_mentions: { parse: [] },
        }),
        signal: AbortSignal.timeout(5000),
      });
    }
  } catch {
    // swallow: the original error is what matters
  }
}

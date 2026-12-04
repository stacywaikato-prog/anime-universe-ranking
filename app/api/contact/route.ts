import { NextResponse, type NextRequest } from 'next/server';
import { SITE_URL } from '@/lib/config';
import { reportError } from '@/lib/errors';
import { supabaseAdmin } from '@/lib/supabase/server';

const KINDS = new Set(['takedown', 'bug', 'other']);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LABEL: Record<string, string> = { takedown: 'Copyright / takedown', bug: 'Something broken', other: 'Message' };

async function senderHash(ip: string) {
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'local';
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${ip}`)));
  return Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

// Contact form. Saves the message for moderators and, if set up, pings Discord.
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(SITE_URL).origin && !origin.endsWith('.vercel.app')) return fail('Not allowed.', 403);
  const text = await request.text();
  if (text.length > 6000) return fail('That message is too long.', 413);

  let body: Record<string, unknown>;
  try { body = JSON.parse(text); } catch { return fail('Something went wrong sending that. Try again.'); }
  const str = (k: string) => (typeof body[k] === 'string' ? (body[k] as string).trim() : '');

  // Hidden field that people never see; bots fill it in. Pretend it worked.
  if (str('website')) return NextResponse.json({ ok: true });

  const kind = str('kind'), email = str('email'), message = str('message');
  if (!KINDS.has(kind)) return fail('Choose what your message is about.');
  if (!EMAIL.test(email) || email.length > 200) return fail('Enter an email address we can reply to.');
  if (message.length < 10) return fail('Add a bit more detail (at least 10 characters).');
  if (message.length > 4000) return fail('Keep the message under 4,000 characters.');

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  const { data: id, error } = await supabaseAdmin().rpc('submit_contact', {
    p_kind: kind, p_name: str('name').slice(0, 100), p_email: email, p_message: message,
    p_page_url: str('page').slice(0, 500), p_sender_hash: await senderHash(ip),
  });
  if (error) {
    if (error.code === '54000') return fail(error.message, 429);
    await reportError({ source: 'server', message: `contact form: ${error.message}`, url: '/contact' });
    return fail('Your message could not be sent. Try again in a few minutes.', 500);
  }

  const hook = process.env.DISCORD_ALERT_WEBHOOK;
  if (hook?.startsWith('https://discord.com/api/webhooks/')) {
    await fetch(hook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Anime Power Index',
        content: `📬 **${LABEL[kind]}** (#${id}): ${message.slice(0, 200)}${message.length > 200 ? '…' : ''}\nRead it: ${SITE_URL}/moderate#contact`,
        allowed_mentions: { parse: [] },
      }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => undefined);
  }
  return NextResponse.json({ ok: true });
}

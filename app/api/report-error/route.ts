import { NextResponse, type NextRequest } from 'next/server';
import { SITE_URL } from '@/lib/config';
import { reportError } from '@/lib/errors';

// Browser errors from our own pages. Small, same-site payloads only.
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(SITE_URL).origin && !origin.endsWith('.vercel.app')) {
    return new NextResponse(null, { status: 403 });
  }
  const text = await request.text();
  if (text.length > 8000) return new NextResponse(null, { status: 413 });
  let body: { message?: unknown; detail?: unknown; url?: unknown };
  try { body = JSON.parse(text); } catch { return new NextResponse(null, { status: 400 }); }
  if (typeof body.message !== 'string' || !body.message.trim()) return new NextResponse(null, { status: 400 });
  await reportError({
    source: 'browser',
    message: body.message,
    detail: typeof body.detail === 'string' ? body.detail : null,
    url: typeof body.url === 'string' ? body.url : null,
  });
  return new NextResponse(null, { status: 204 });
}

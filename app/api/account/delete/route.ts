import { NextResponse, type NextRequest } from 'next/server';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';

// Deletes the caller's auth user; every table cascades from auth.users.
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: 'bad origin' }, { status: 403 });
  const { data: { user } } = await (await supabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'sign in first' }, { status: 401 });
  const { error } = await supabaseAdmin().auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

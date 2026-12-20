import { randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

// Letters and digits that are hard to confuse when read aloud or typed on a phone.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode() {
  let code = '';
  for (let i = 0; i < 8; i++) {
    if (i === 4) code += '-';
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}

// Creates a single-use invite code, or revokes an unused one when `revoke` is sent.
export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/login', request.url), { status: 303 });

  const { data: profile } = await supabase.from('profiles').select('role, status').eq('id', user.id).single();
  if (profile?.role !== 'admin' || profile?.status !== 'active' || !isSupabaseAdminConfigured) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const formData = await request.formData();
  const admin = createAdminSupabaseClient();
  const revoke = String(formData.get('revoke') ?? '').trim();

  if (revoke) {
    await admin.from('invite_codes').delete().eq('code', revoke).is('used_at', null);
  } else {
    const note = String(formData.get('note') ?? '').trim().slice(0, 120);
    await admin.from('invite_codes').insert({ code: newCode(), note: note || null, created_by: user.id });
  }

  return NextResponse.redirect(new URL('/admin#invites', request.url), { status: 303 });
}

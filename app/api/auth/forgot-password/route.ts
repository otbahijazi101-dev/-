import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const back = new URL('/forgot-password', request.url);
  if (!isSupabaseConfigured || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    back.searchParams.set('error', '1');
    return NextResponse.redirect(back, { status: 303 });
  }
  const supabase = await createServerSupabaseClient();
  const redirectTo = new URL('/auth/callback?next=/reset-password', request.url).toString();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) {
    back.searchParams.set('error', '1');
    return NextResponse.redirect(back, { status: 303 });
  }
  back.searchParams.set('sent', '1');
  return NextResponse.redirect(back, { status: 303 });
}

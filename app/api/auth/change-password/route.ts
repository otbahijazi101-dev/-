import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/login', request.url), { status: 303 });
  const form = await request.formData();
  const password = String(form.get('password') ?? '');
  const confirmPassword = String(form.get('confirmPassword') ?? '');
  if (password.length < 12 || password.length > 128 || password !== confirmPassword) {
    return new NextResponse('كلمتا المرور غير متطابقتين أو لا تحققان الحد الأدنى للطول.', { status: 400 });
  }
  const { error } = isSupabaseAdminConfigured
    ? await createAdminSupabaseClient().auth.admin.updateUserById(user.id, { password })
    : await supabase.auth.updateUser({ password });
  if (error) return new NextResponse('تعذر تحديث كلمة المرور. حاول مرة أخرى.', { status: 400 });
  if (isSupabaseAdminConfigured) {
    const { error: flagError } = await createAdminSupabaseClient().from('profiles').update({ must_change_password: false }).eq('id', user.id);
    if (flagError) return new NextResponse('تم تحديث كلمة المرور لكن تعذر إكمال حالة الحساب. تواصل مع الإدارة.', { status: 500 });
  }
  return NextResponse.redirect(new URL('/account?password=changed', request.url), { status: 303 });
}

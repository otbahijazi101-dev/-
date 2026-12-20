import 'server-only';

import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

// Gives the service client when the signed-in account is an active admin, otherwise null.
export async function requireAdmin() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from('profiles').select('role, status').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin' || profile?.status !== 'active' || !isSupabaseAdminConfigured) return null;
  return { userId: user.id, admin: createAdminSupabaseClient() };
}

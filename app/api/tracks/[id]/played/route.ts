import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin';

// Adds one anonymous play to a published track. Nothing about the listener is stored.
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (isSupabaseAdminConfigured && /^[0-9a-f-]{36}$/i.test(id)) {
    try {
      await createAdminSupabaseClient().rpc('count_play', { track: id });
    } catch {
      // Counting is best effort.
    }
  }
  return new NextResponse(null, { status: 204 });
}

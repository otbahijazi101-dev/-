import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin';

// Adds the seconds a listener has just heard to a track's total. Nothing about the listener is stored.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const seconds = Math.floor(Number(body?.seconds));
  if (isSupabaseAdminConfigured && /^[0-9a-f-]{36}$/i.test(id) && seconds >= 5 && seconds <= 86400) {
    try {
      await createAdminSupabaseClient().rpc('add_listening', { track: id, seconds });
    } catch {
      // Counting is best effort.
    }
  }
  return new NextResponse(null, { status: 204 });
}

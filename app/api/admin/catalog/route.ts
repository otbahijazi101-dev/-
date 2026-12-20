import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-guard';

function back(request: Request, query: string) {
  return NextResponse.redirect(new URL(`/admin/tracks${query}`, request.url), { status: 303 });
}

// Saves artist names for many tracks at once, or pins and unpins one track.
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return new NextResponse('Forbidden', { status: 403 });
  const { admin } = session;
  const form = await request.formData();
  const action = String(form.get('action') ?? '');

  if (action === 'pin' || action === 'unpin') {
    const id = String(form.get('id') ?? '');
    const { error } = await admin.from('tracks')
      .update({ pinned_at: action === 'pin' ? new Date().toISOString() : null }).eq('id', id);
    revalidatePath('/');
    return back(request, `?state=${error ? 'error' : action === 'pin' ? 'pinned' : 'unpinned'}`);
  }

  if (action === 'artists') {
    const wanted = new Map<string, string | null>();
    for (const [key, value] of form.entries()) {
      if (!key.startsWith('artist:') || typeof value !== 'string') continue;
      wanted.set(key.slice(7), value.trim().slice(0, 120) || null);
    }
    if (!wanted.size) return back(request, '?state=saved&n=0');
    const { data: rows, error } = await admin.from('tracks').select('id, artist').in('id', Array.from(wanted.keys()));
    if (error) return back(request, '?state=error');
    let changed = 0;
    for (const row of rows ?? []) {
      const next = wanted.get(row.id as string) ?? null;
      if (next === ((row.artist as string | null)?.trim() || null)) continue;
      const { error: saveError } = await admin.from('tracks').update({ artist: next }).eq('id', row.id);
      if (saveError) return back(request, '?state=error');
      changed++;
    }
    if (changed) revalidatePath('/');
    return back(request, `?state=saved&n=${changed}`);
  }

  return new NextResponse('Bad Request', { status: 400 });
}

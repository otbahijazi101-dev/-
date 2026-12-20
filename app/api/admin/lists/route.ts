import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-guard';

type Item = { track_id: string; sort_order: number | null; created_at: string };

function go(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, request.url), { status: 303 });
}

// Creates, renames, deletes and fills the lists that every listener sees.
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return new NextResponse('Forbidden', { status: 403 });
  const { admin, userId } = session;
  const form = await request.formData();
  const action = String(form.get('action') ?? '');
  const title = String(form.get('title') ?? '').trim().slice(0, 120);

  if (action === 'create') {
    if (!title) return go(request, '/admin/lists?state=invalid');
    const { data, error } = await admin.from('playlists').insert({ owner_id: userId, title }).select('id').single();
    if (error || !data) return go(request, '/admin/lists?state=error');
    return go(request, `/admin/lists/${data.id}`);
  }

  const id = String(form.get('id') ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return go(request, '/admin/lists?state=missing');
  // Only lists owned by an admin are managed here; a listener's own lists never leave the device.
  const { data: list } = await admin.from('playlists')
    .select('id, owner:profiles!playlists_owner_id_fkey(role)').eq('id', id).maybeSingle();
  const rawOwner = list?.owner as unknown;
  const owner = (Array.isArray(rawOwner) ? rawOwner[0] : rawOwner) as { role?: string } | null | undefined;
  if (!list || owner?.role !== 'admin') return go(request, '/admin/lists?state=missing');

  const here = `/admin/lists/${id}`;
  const touch = async () => {
    await admin.from('playlists').update({ updated_at: new Date().toISOString() }).eq('id', id);
    revalidatePath('/');
  };

  if (action === 'delete') {
    if (form.get('confirm') !== 'yes') return go(request, `${here}?state=confirm`);
    const { error } = await admin.from('playlists').delete().eq('id', id);
    revalidatePath('/');
    return go(request, error ? `${here}?state=error` : '/admin/lists?state=deleted');
  }

  if (action === 'rename') {
    if (!title) return go(request, `${here}?state=invalid`);
    const { error } = await admin.from('playlists').update({ title }).eq('id', id);
    await touch();
    return go(request, `${here}?state=${error ? 'error' : 'renamed'}`);
  }

  const { data: itemRows } = await admin.from('playlist_items')
    .select('track_id, sort_order, created_at').eq('playlist_id', id);
  const items = ((itemRows ?? []) as Item[])
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.created_at.localeCompare(b.created_at));

  if (action === 'add') {
    const have = new Set(items.map((item) => item.track_id));
    const wanted = form.getAll('track')
      .filter((value): value is string => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) && !have.has(value));
    if (!wanted.length) return go(request, `${here}?state=none`);
    const start = items.reduce((max, item) => Math.max(max, item.sort_order ?? 0), 0) + 1;
    const { error } = await admin.from('playlist_items')
      .insert(wanted.map((track, index) => ({ playlist_id: id, track_id: track, sort_order: start + index })));
    await touch();
    return go(request, `${here}?state=${error ? 'error' : 'added'}`);
  }

  const track = String(form.get('track') ?? '');
  const position = items.findIndex((item) => item.track_id === track);
  if (position === -1) return go(request, `${here}?state=error`);

  if (action === 'remove') {
    const { error } = await admin.from('playlist_items').delete().eq('playlist_id', id).eq('track_id', track);
    await touch();
    return go(request, `${here}?state=${error ? 'error' : 'removed'}`);
  }

  if (action === 'up' || action === 'down') {
    const target = position + (action === 'up' ? -1 : 1);
    if (target < 0 || target >= items.length) return go(request, here);
    const order = items.map((item) => item.track_id);
    [order[position], order[target]] = [order[target], order[position]];
    for (let index = 0; index < order.length; index++) {
      if (items[index].track_id === order[index] && items[index].sort_order === index + 1) continue;
      const { error } = await admin.from('playlist_items')
        .update({ sort_order: index + 1 }).eq('playlist_id', id).eq('track_id', order[index]);
      if (error) return go(request, `${here}?state=error`);
    }
    await touch();
    return go(request, `${here}#t-${track}`);
  }

  return new NextResponse('Bad Request', { status: 400 });
}

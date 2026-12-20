import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-guard';

// Points a track at a new copy of its audio that an admin has just uploaded, then removes the old file.
// Normally the new copy must be lighter; `replace` lifts that, to put back audio that was stored wrong.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (!session) return new NextResponse('Forbidden', { status: 403 });
  const { admin, userId } = session;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const path = typeof body?.path === 'string' ? body.path : '';
  const replace = body?.replace === true;
  const name = path.slice(userId.length + 1);
  if (!path.startsWith(`${userId}/`) || !/^[0-9a-f-]{36}\.mp3$/i.test(name) || !/^[0-9a-f-]{36}$/i.test(id)) {
    return new NextResponse('Bad Request', { status: 400 });
  }

  // A file that some track already plays from is never treated as a fresh upload.
  const { count: inUse } = await admin.from('tracks').select('id', { count: 'exact', head: true }).eq('storage_path', path);
  if (inUse) return new NextResponse('Conflict', { status: 409 });

  const reject = async (status: number) => {
    await admin.storage.from('audio').remove([path]);
    return new NextResponse('Rejected', { status });
  };

  const { data: track } = await admin.from('tracks')
    .select('id, storage_path, file_size, source_size, mime_type').eq('id', id).maybeSingle();
  if (!track || !String(track.mime_type ?? '').startsWith('audio/')) return reject(404);

  const { data: files } = await admin.storage.from('audio').list(userId, { search: name, limit: 5 });
  const size = Number(files?.find((file) => file.name === name)?.metadata?.size ?? 0);
  // Compression only ever swaps a file for a smaller one.
  if (!size || (!replace && size >= Number(track.file_size ?? 0))) return reject(409);

  const { error } = await admin.from('tracks').update({
    storage_path: path,
    mime_type: 'audio/mpeg',
    file_size: size,
    source_size: track.source_size ?? track.file_size,
  }).eq('id', id);
  if (error) return reject(500);

  const { count: stillUsed } = await admin.from('tracks')
    .select('id', { count: 'exact', head: true }).eq('storage_path', track.storage_path);
  if (!stillUsed) await admin.storage.from('audio').remove([track.storage_path as string]);

  return NextResponse.json({ ok: true, size });
}

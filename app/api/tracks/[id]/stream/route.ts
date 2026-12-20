import { redirectToTrackFile } from '@/lib/catalog';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return redirectToTrackFile(id, 'audio');
}

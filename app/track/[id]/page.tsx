import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ListenerApp } from '@/components/listener/app';
import { getCatalog } from '@/lib/catalog';
import { LISTENER_VIEWPORT, listenerMetadata } from '@/lib/listener/meta';

export const revalidate = 60;
export const viewport = LISTENER_VIEWPORT;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const catalog = await getCatalog();
  const track = catalog.tracks.find((item) => item.id === id);
  // A shared link shows the track's own cover when it has one.
  return listenerMetadata(catalog.siteName, track?.title, `/track/${id}`, track?.cover ? `/api/tracks/${id}/cover` : undefined);
}

// A shared track link opens the app with that track offered at the top.
export default async function TrackPage({ params }: Props) {
  const { id } = await params;
  const catalog = await getCatalog();
  if (!catalog.tracks.some((item) => item.id === id)) redirect('/');
  return <ListenerApp catalog={catalog} focusId={id} />;
}

import type { Metadata } from 'next';
import { ListenerApp } from '@/components/listener/app';
import { getCatalog } from '@/lib/catalog';
import { LISTENER_VIEWPORT, listenerMetadata } from '@/lib/listener/meta';

// The catalogue is the same for every visitor, so the page is cached and refreshed every minute.
export const revalidate = 60;
export const viewport = LISTENER_VIEWPORT;

export async function generateMetadata(): Promise<Metadata> {
  const { siteName } = await getCatalog();
  return listenerMetadata(siteName);
}

export default async function HomePage() {
  const catalog = await getCatalog();
  return <ListenerApp catalog={catalog} />;
}

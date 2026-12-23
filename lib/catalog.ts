import 'server-only';

import { cache } from 'react';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from '@/lib/supabase/config';
import type { Catalog, ReadyList, Track } from '@/lib/listener/types';

export const FALLBACK_SITE_NAME = 'سمّعني';

// Cookie-free client for public data, so listener pages can be cached for every visitor.
export function createPublicSupabaseClient() {
  return createClient(supabaseUrl, supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

type TrackRow = {
  id: string;
  title: string;
  artist: string | null;
  duration_seconds: number | null;
  waveform: unknown;
  cover_path: string | null;
  mime_type: string | null;
};

type PlaylistRow = {
  id: string;
  title: string;
  owner: { role: string | null } | { role: string | null }[] | null;
  playlist_items: { sort_order: number | null; track_id: string }[] | null;
};

const WAVE_POINTS = 48;

function compactWaveform(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const numbers = value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item)).map(Math.abs);
  if (numbers.length < 8) return null;
  const peak = Math.max(...numbers);
  if (peak <= 0) return null;
  const points: number[] = [];
  for (let i = 0; i < WAVE_POINTS; i++) {
    const start = Math.floor((i * numbers.length) / WAVE_POINTS);
    const end = Math.max(start + 1, Math.floor(((i + 1) * numbers.length) / WAVE_POINTS));
    let sum = 0;
    for (let j = start; j < end; j++) sum += numbers[j];
    points.push(Math.round((sum / (end - start) / peak) * 100) / 100);
  }
  return points;
}

export const getCatalog = cache(async (): Promise<Catalog> => {
  const empty: Catalog = { siteName: FALLBACK_SITE_NAME, logo: false, tracks: [], lists: [] };
  if (!isSupabaseConfigured) return empty;

  try {
    const supabase = createPublicSupabaseClient();
    const [settings, trackResult, playlistResult] = await Promise.all([
      supabase.from('site_settings').select('site_name, logo_path').eq('id', 1).maybeSingle(),
      supabase.from('tracks')
        .select('id, title, artist, duration_seconds, waveform, cover_path, mime_type')
        .eq('status', 'published')
        .order('pinned_at', { ascending: false, nullsFirst: false })
        .order('published_at', { ascending: false })
        .limit(2000),
      supabase.from('playlists')
        .select('id, title, owner:profiles!playlists_owner_id_fkey(role), playlist_items(sort_order, track_id)')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    const tracks: Track[] = ((trackResult.data ?? []) as TrackRow[])
      .filter((row) => !row.mime_type || row.mime_type.startsWith('audio/'))
      .map((row) => ({
        id: row.id,
        title: row.title,
        artist: row.artist?.trim() || null,
        dur: row.duration_seconds && row.duration_seconds > 0 ? row.duration_seconds : 0,
        wave: compactWaveform(row.waveform),
        cover: Boolean(row.cover_path),
      }));

    // Only playlists made by an admin are offered to every listener.
    const known = new Set(tracks.map((track) => track.id));
    const lists: ReadyList[] = ((playlistResult.data ?? []) as unknown as PlaylistRow[])
      .filter((row) => {
        const owner = Array.isArray(row.owner) ? row.owner[0] : row.owner;
        return owner?.role === 'admin';
      })
      .map((row) => ({
        id: row.id,
        title: row.title,
        ids: [...(row.playlist_items ?? [])]
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
          .map((item) => item.track_id)
          .filter((id) => known.has(id)),
      }))
      .filter((list) => list.ids.length > 0);

    return {
      siteName: settings.data?.site_name?.trim() || FALLBACK_SITE_NAME,
      logo: Boolean(settings.data?.logo_path?.startsWith('logos/')),
      tracks,
      lists,
    };
  } catch {
    return empty;
  }
});

// Answers with a redirect to a fresh signed link for a published track's audio or cover,
// so the app can use one stable address that never expires.
export async function redirectToTrackFile(id: string, kind: 'audio' | 'cover') {
  if (!isSupabaseConfigured || !/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Not found', { status: 404 });

  const supabase = createPublicSupabaseClient();
  const { data: track } = await supabase.from('tracks')
    .select('storage_path, cover_path').eq('id', id).eq('status', 'published').maybeSingle();
  const path = kind === 'audio' ? track?.storage_path : track?.cover_path;
  if (!path) return new NextResponse('Not found', { status: 404 });

  const { data: signed } = await supabase.storage.from(kind === 'audio' ? 'audio' : 'covers').createSignedUrl(path, 3600);
  if (!signed?.signedUrl) return new NextResponse('Unavailable', { status: 503 });

  return NextResponse.redirect(signed.signedUrl, {
    status: 302,
    // Shorter than the signed link's life, so a cached redirect never points at a dead link.
    headers: { 'Cache-Control': 'private, max-age=2700' },
  });
}

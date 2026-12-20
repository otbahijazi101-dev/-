import type { NextConfig } from 'next';

// Pages the listener app replaced. Old links keep working by landing in the app.
const RETIRED = ['/search', '/favorites', '/playlists', '/following', '/recent', '/offline', '/community-playlists', '/publisher/:username'];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [
      ...RETIRED.map((source) => ({ source, destination: '/', permanent: false })),
      { source: '/community-playlists/:id', destination: '/?list=:id', permanent: false },
    ];
  },
};

export default nextConfig;

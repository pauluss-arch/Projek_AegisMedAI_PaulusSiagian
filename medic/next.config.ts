import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      { source: '/katalog', destination: '/catalog', permanent: true },
      { source: '/katalog/:path*', destination: '/catalog', permanent: true },
    ];
  },
};

export default nextConfig;

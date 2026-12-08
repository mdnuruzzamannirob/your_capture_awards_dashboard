import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
  },
  allowedDevOrigins: ['10.10.28.200', '10.10.13.193', 'connected-specially-normally-physics.trycloudflare.com']
};

export default nextConfig;

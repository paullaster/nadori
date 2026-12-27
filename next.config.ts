import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    unoptimized: true,
  },
  allowedDevOrigins: [
    'ais-dev-ap7xj4o747z22spvs3hxsk-359730235230.europe-west3.run.app',
    'ais-pre-ap7xj4o747z22spvs3hxsk-359730235230.europe-west3.run.app',
    'localhost',
    '127.0.0.1',
  ],
  serverExternalPackages: ['pg', 'firebase-admin', 'nodemailer'],
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
};

export default nextConfig;

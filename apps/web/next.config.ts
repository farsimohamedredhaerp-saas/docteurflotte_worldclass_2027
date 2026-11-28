import type { NextConfig } from 'next';

const sovereignOfflineOnly = process.env.NEXT_PUBLIC_SOVEREIGN_OFFLINE_ONLY !== 'false';
const apiUrlOrigin = (() => {
  try {
    const raw = process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_NEST_API_URL;
    return raw ? new URL(raw).origin : '';
  } catch {
    return '';
  }
})();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  productionBrowserSourceMaps: false,
  transpilePackages: ['@docteurflotte/contracts'],
  async headers() {
    const scriptSrc = sovereignOfflineOnly
      ? "script-src 'self' 'unsafe-eval' 'unsafe-inline'"
      : "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://unpkg.com https://cdn.jsdelivr.net";
    const imgSrc = sovereignOfflineOnly
      ? "img-src 'self' data: blob:"
      : "img-src 'self' data: blob: https: http:";
    const connectSrc = sovereignOfflineOnly
      ? `connect-src 'self' ${apiUrlOrigin} http://localhost:* ws://localhost:*`.replace(/\s+/g, ' ').trim()
      : "connect-src 'self' http://localhost:* ws://localhost:* https://*";

    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), geolocation=(self)',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              scriptSrc,
              "style-src 'self' 'unsafe-inline'",
              "font-src 'self' data:",
              imgSrc,
              connectSrc,
              "worker-src 'self' blob:",
              "frame-ancestors 'none'",
            ].join('; '),
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/maps',
        destination: '/live-cockpit',
        permanent: false,
      },
      {
        source: '/map',
        destination: '/live-cockpit',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;

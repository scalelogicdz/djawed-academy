/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/7days', destination: '/7days-landing.html' },
        { source: '/7days/', destination: '/7days-landing.html' },
        { source: '/kt', destination: '/kt-landing.html' },
        { source: '/kt/', destination: '/kt-landing.html' },
        {
          source: '/',
          has: [{ type: 'host', value: 'course.djawedkhalfaoui.com' }],
          destination: '/recorded-course-landing-v2.html',
        },
      ],
      afterFiles: [
        { source: '/course', destination: '/recorded-course-landing-v2.html' },
      ],
    };
  },
  async headers() {
    const isDevelopment = process.env.NODE_ENV === 'development';
    const scriptSources = [
      "'self'",
      "'unsafe-inline'",
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
      'https://assets.mediadelivery.net',
      'https://connect.facebook.net',
      'https://analytics.tiktok.com',
    ];
    const connectSources = [
      "'self'",
      'https://*.supabase.co',
      'wss://*.supabase.co',
      'https://formspree.io',
      'https://*.facebook.com',
      'https://analytics.tiktok.com',
      ...(isDevelopment ? ['http:', 'https:', 'ws:', 'wss:'] : []),
    ];

    const contentSecurityPolicy = [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      `script-src ${scriptSources.join(' ')}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https:",
      `connect-src ${connectSources.join(' ')}`,
      "frame-src https://iframe.mediadelivery.net https://player.vimeo.com https://www.youtube-nocookie.com",
      "media-src 'self' blob: https:",
      "worker-src 'self' blob:",
      "upgrade-insecure-requests",
    ].join('; ');

    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
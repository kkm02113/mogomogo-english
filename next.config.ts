import type { NextConfig } from 'next';

const serverPdfFiles = [
  './node_modules/pdfjs-dist/legacy/build/pdf.mjs',
  './node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
  './node_modules/pdfjs-dist/package.json',
  './node_modules/pdfjs-dist/wasm/**',
];

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  serverExternalPackages: [
    '@napi-rs/canvas',
    '@myriaddreamin/typst.ts',
    '@myriaddreamin/typst-ts-web-compiler',
  ],
  outputFileTracingIncludes: {
    '/api/layout-profiles/analyze': serverPdfFiles,
    '/api/references/*/extract': serverPdfFiles,
    '/api/render': [
      './lib/render/typst-worker.mjs',
      './lib/render/templates/**/*.typ',
      './public/fonts/*.ttf',
      './node_modules/@myriaddreamin/typst.ts/**',
      './node_modules/@myriaddreamin/typst-ts-web-compiler/**',
      './node_modules/idb/**',
    ],
  },
};

export default nextConfig;

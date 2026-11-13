import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  agentRules: false,
  serverExternalPackages: [
    '@napi-rs/canvas',
    '@myriaddreamin/typst.ts',
    '@myriaddreamin/typst-ts-web-compiler',
  ],
  outputFileTracingIncludes: {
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

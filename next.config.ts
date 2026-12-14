import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  serverExternalPackages: ['wakii-cc-driver'],
  outputFileTracingIncludes: {
    '/api/lessons/auto-generate': [
      './.claude/**/*',
      './tools/lesson-kit/**/*',
      './node_modules/@anthropic-ai/**/*',
    ],
    '/api/lessons/check-glm': [
      './.claude/**/*',
      './tools/lesson-kit/**/*',
      './node_modules/@anthropic-ai/**/*',
    ],
    '/api/assistant/chat': [
      './.claude/**/*',
      './tools/lesson-kit/**/*',
      './node_modules/@anthropic-ai/**/*',
    ],
    '/api/health': [
      './.claude/**/*',
      './tools/lesson-kit/**/*',
      './node_modules/@anthropic-ai/**/*',
    ],
  },
  allowedDevOrigins: ['**.run.app', '*.run.app', '**.localhost', 'localhost', '127.0.0.1'],
  images: {
    // src/ imports .jpg files and uses them as string URLs (Vite behavior).
    // Keep string typing + bundler asset emission; no next/image.
    disableStaticImages: true,
  },
};

export default nextConfig;

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  allowedDevOrigins: ['**.run.app', '*.run.app', '**.localhost', 'localhost', '127.0.0.1'],
  images: {
    // src/ imports .jpg files and uses them as string URLs (Vite behavior).
    // Keep string typing + bundler asset emission; no next/image.
    disableStaticImages: true,
  },
};

export default nextConfig;

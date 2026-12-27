'use client';

import dynamic from 'next/dynamic';
import { Companion3DCanvas } from '../src/components/Companion3DCanvas';
import { ErrorBoundary } from '../src/components/ErrorBoundary';

const App = dynamic(() => import('../src/App'), {
  ssr: false,
  loading: () => (
    <div
      className="min-h-screen bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] atelier-paper-dots text-[#182945] flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
      aria-label="Đang tải"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute w-36 h-36 rounded-full bg-[#BAE6FD]/55 blur-2xl atelier-aura-pulse"
          />
          <Companion3DCanvas
            companionType="owl"
            level={4}
            emote="dance"
            trackGlobalPointer={true}
            reactToScroll={false}
            fallbackSize="lg"
            ariaLabel="Cú thông thái Bubo 3D"
            className="relative w-52 h-52 sm:w-64 sm:h-64"
          />
        </div>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="w-2 h-2 rounded-full bg-[#1769AA] animate-bounce [animation-delay:0ms]" />
          <span className="w-2 h-2 rounded-full bg-[#F59E0B] animate-bounce [animation-delay:150ms]" />
          <span className="w-2 h-2 rounded-full bg-[#158D64] animate-bounce [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  ),
});

export function AppShell() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

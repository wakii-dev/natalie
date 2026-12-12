'use client';

import dynamic from 'next/dynamic';
import { ErrorBoundary } from '../src/components/ErrorBoundary';

const App = dynamic(() => import('../src/App'), { ssr: false });

export function AppShell() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

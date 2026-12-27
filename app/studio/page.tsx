'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MinimalAssistantStudio } from '../../src/components/MinimalAssistantStudio';
import { ErrorBoundary } from '../../src/components/ErrorBoundary';

function StudioPageContent() {
  const router = useRouter();
  const params = useSearchParams();
  const kitId = params.get('kit');

  return (
    <MinimalAssistantStudio
      initialKitId={kitId}
      onExit={() => router.push('/')}
      onOpenGrammar={() => router.push('/grammar')}
    />
  );
}

export default function StudioPage() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div className="min-h-screen bg-[#FAF9F6]" />}>
        <StudioPageContent />
      </Suspense>
    </ErrorBoundary>
  );
}

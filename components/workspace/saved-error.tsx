'use client';

import { Button } from '@/components/ui/button';
import { useWorkspace } from './workspace-provider';

export function SavedError() {
  const { savedError, retrySaved } = useWorkspace();
  return (
    <div className="info-banner" role="alert">
      <p>{savedError}</p>
      <Button variant="outline" onClick={retrySaved}>
        다시 시도
      </Button>
    </div>
  );
}

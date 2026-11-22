'use client';

import { useEffect, useState } from 'react';
import { useAccount } from '@/components/workspace/account-provider';
import type { SavedLayout } from '@/lib/format-import/layout-workspace';
import { listPreviewLayouts } from '@/lib/preview/browser-store';

export async function layoutRequest<T>(path = '', options?: RequestInit): Promise<T> {
  const response = await fetch('/api/layout-profiles' + path, { cache: 'no-store', ...options });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(data?.error || '양식 정보를 불러오지 못했습니다. 다시 시도해 주세요.');
  return data as T;
}

export function layoutJson(method: 'POST' | 'DELETE', value: unknown, signal: AbortSignal) {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(value),
    signal,
  };
}

export function useSavedLayouts(active = true) {
  const { accountEpoch, signedIn, passageSession, preview } = useAccount();
  const [attempt, setAttempt] = useState(0);
  const key = active && signedIn ? accountEpoch.current + ':' + passageSession + ':' + attempt : '';
  const [result, setResult] = useState<{
    key: string;
    layouts: SavedLayout[];
    error: string;
  }>();
  useEffect(() => {
    if (!key) return;
    const epoch = accountEpoch.current;
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && epoch === accountEpoch.current;
    void Promise.resolve()
      .then(() =>
        preview
          ? { layouts: listPreviewLayouts() }
          : layoutRequest<{ layouts: SavedLayout[] }>('', { signal: controller.signal }),
      )
      .then(({ layouts }) => {
        if (current()) setResult({ key, layouts, error: '' });
      })
      .catch((error: unknown) => {
        if (current())
          setResult({
            key,
            layouts: [],
            error: error instanceof Error ? error.message : '저장한 양식을 읽지 못했습니다.',
          });
      });
    return () => controller.abort();
  }, [accountEpoch, key, preview]);
  const current = key && result?.key === key ? result : undefined;
  return {
    layouts: current?.layouts ?? [],
    error: current?.error ?? '',
    loading: Boolean(key && !current),
    refresh: () => setAttempt((value) => value + 1),
  };
}

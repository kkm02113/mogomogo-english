'use client';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { writeWorkspaceStorage, type WorkspaceSnapshot } from './draft-storage';

export function useWorkspaceStorage(
  snapshot: WorkspaceSnapshot | null,
  accountEpoch: RefObject<number>,
  revision: number,
) {
  const [status, setStatus] = useState<{
    kind: 'idle' | 'pending' | 'saved' | 'unavailable';
    savedAt: number | null;
  }>({ kind: 'idle', savedAt: null });
  const pending = useRef<{ value: WorkspaceSnapshot; epoch: number } | null>(null);
  useEffect(() => {
    if (!snapshot) {
      pending.current = null;
      return;
    }
    let active = true;
    const epoch = accountEpoch.current;
    pending.current = { value: snapshot, epoch };
    queueMicrotask(() => {
      if (active) setStatus((previous) => ({ ...previous, kind: 'pending' }));
    });
    const timer = setTimeout(() => {
      if (!active || epoch !== accountEpoch.current) return;
      const saved = writeWorkspaceStorage(snapshot);
      pending.current = null;
      setStatus({ kind: saved ? 'saved' : 'unavailable', savedAt: saved ? Date.now() : null });
    }, 2000);
    return () => {
      active = false;
      clearTimeout(timer);
      pending.current = null;
    };
  }, [snapshot, accountEpoch, revision]);
  useEffect(() => {
    const flush = () => {
      const item = pending.current;
      if (item && item.epoch === accountEpoch.current) {
        writeWorkspaceStorage(item.value);
        pending.current = null;
      }
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [accountEpoch]);
  return status;
}

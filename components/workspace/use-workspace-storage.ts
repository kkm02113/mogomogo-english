'use client';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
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
  const suspended = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const suspend = useCallback(() => {
    suspended.current = true;
    clearTimeout(timer.current);
    pending.current = null;
  }, []);
  useEffect(() => {
    if (!snapshot || suspended.current) {
      pending.current = null;
      return;
    }
    let active = true;
    const epoch = accountEpoch.current;
    pending.current = { value: snapshot, epoch };
    queueMicrotask(() => {
      if (active) setStatus((previous) => ({ ...previous, kind: 'pending' }));
    });
    timer.current = setTimeout(() => {
      if (!active || suspended.current || epoch !== accountEpoch.current) return;
      const saved = writeWorkspaceStorage(snapshot);
      pending.current = null;
      setStatus({ kind: saved ? 'saved' : 'unavailable', savedAt: saved ? Date.now() : null });
    }, 2000);
    return () => {
      active = false;
      clearTimeout(timer.current);
      pending.current = null;
    };
  }, [snapshot, accountEpoch, revision]);
  useEffect(() => {
    const flush = () => {
      const item = pending.current;
      if (!suspended.current && item && item.epoch === accountEpoch.current) {
        writeWorkspaceStorage(item.value);
        pending.current = null;
      }
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [accountEpoch]);
  return { status, suspend };
}

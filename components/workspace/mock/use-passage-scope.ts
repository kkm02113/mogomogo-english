'use client';

import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

export function usePassageScope(accountEpoch: RefObject<number>) {
  const alive = useRef(true);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return useCallback(() => (alive.current ? accountEpoch.current : -1), [accountEpoch]);
}

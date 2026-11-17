'use client';

import { useEffect, useState } from 'react';

export type Mode = 'mock' | 'school';

export function useModePreference(pathname: string) {
  const [lastMode, setLastMode] = useState<Mode>('mock');
  useEffect(() => {
    const mode = pathname.startsWith('/mock')
      ? 'mock'
      : pathname.startsWith('/school')
        ? 'school'
        : null;
    let preferred: Mode | null = mode;
    try {
      if (mode) localStorage.setItem('mogo_last_mode', mode);
      else {
        const stored = localStorage.getItem('mogo_last_mode');
        if (stored === 'mock' || stored === 'school') preferred = stored;
      }
    } catch {}
    if (preferred) queueMicrotask(() => setLastMode(preferred));
  }, [pathname]);
  return lastMode;
}

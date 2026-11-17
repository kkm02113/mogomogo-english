'use client';

import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { api } from './api';
import { clearWorkspaceStorage } from './draft-storage';

function useAccountController() {
  const router = useRouter();
  const accountEpoch = useRef(0);
  const [redirecting, startRedirect] = useTransition();
  const [session, setSession] = useState({
    loaded: false,
    ready: false,
    connected: false,
    signedIn: false,
    email: '',
  });
  const [resetVersion, setResetVersion] = useState(0);
  const [passageSession, setPassageSession] = useState(0);
  useEffect(() => {
    let active = true;
    const epoch = accountEpoch.current;
    api('/api/session')
      .then((data) => {
        if (!active || epoch !== accountEpoch.current) return;
        setSession({
          loaded: true,
          ready: data.aiReady,
          connected: true,
          signedIn: !!data.signedIn,
          email: data.email || '',
        });
      })
      .catch(() => {
        if (active && epoch === accountEpoch.current)
          setSession({ loaded: true, ready: false, connected: false, signedIn: false, email: '' });
      });
    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    const epoch = ++accountEpoch.current;
    try {
      const { error } = await getBrowserSupabase().auth.signOut();
      if (error) throw error;
      if (epoch !== accountEpoch.current) return;
      accountEpoch.current++;
      clearWorkspaceStorage();
      setSession((previous) => ({ ...previous, signedIn: false, email: '' }));
      setResetVersion((value) => value + 1);
      startRedirect(() => router.replace('/'));
      toast.info('로그아웃했습니다.');
    } catch {
      if (epoch === accountEpoch.current) {
        setPassageSession((value) => value + 1);
        toast.error('로그아웃하지 못했습니다. 다시 시도해 주세요.');
      }
    }
  }
  return { ...session, accountEpoch, signOut, passageSession, resetVersion, redirecting };
}

const AccountContext = createContext<ReturnType<typeof useAccountController> | null>(null);

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const account = useAccountController();
  return (
    <AccountContext.Provider value={account}>
      <Fragment key={account.resetVersion}>{children}</Fragment>
    </AccountContext.Provider>
  );
}

export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error('AccountProvider가 필요합니다.');
  return account;
}

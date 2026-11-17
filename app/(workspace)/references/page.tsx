'use client';
import { ReferenceLibrary } from '@/components/reference-library';
import { useAccount } from '@/components/workspace/account-provider';
export default function ReferencesPage() {
  const { signedIn } = useAccount();
  return <ReferenceLibrary signedIn={signedIn} />;
}

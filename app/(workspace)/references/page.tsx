'use client';
import { ReferenceLibrary } from '@/components/reference-library';
import { useAccount } from '@/components/workspace/account-provider';
export default function ReferencesPage() {
  const { signedIn, preview } = useAccount();
  if (preview)
    return (
      <section className="auxiliary-screen">
        <div className="page-heading">
          <h1>자료함</h1>
          <p>Mock 테스트에서는 시험지에 예시 지문을 넣거나 텍스트를 직접 입력할 수 있습니다.</p>
        </div>
      </section>
    );
  return <ReferenceLibrary signedIn={signedIn} />;
}

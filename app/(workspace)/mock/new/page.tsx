import { CreateScreen } from '@/components/workspace/create-screen';
import { Suspense } from 'react';

export default function Page() {
  return (
    <Suspense fallback={<p role="status">작성 화면을 불러오고 있습니다.</p>}>
      <CreateScreen />
    </Suspense>
  );
}

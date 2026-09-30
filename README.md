# 모고모고

고2 영어 지문으로 시험지 초안을 만들고, 교사가 문항을 검토한 뒤 학생용·교사용 PDF를 출력하는 Next.js 앱입니다. 예시 시험지 편집과 출력은 로그인 없이 사용할 수 있습니다. 계정별 저장과 교사 자료함에는 Supabase가, AI 생성에는 OpenRouter가 필요합니다.

## 로컬 실행

```bash
npm ci
cp .env.example .env.local
npm run dev
```

`NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 채우면 이메일 링크 로그인, 시험지 저장, 자료함을 쓸 수 있습니다. `OPENROUTER_API_KEY`와 `OPENROUTER_MODEL`은 서버 환경 변수로만 설정합니다. 둘 다 비어 있으면 예시 체험 모드로 실행됩니다. 키를 채팅이나 Git에 넣지 마세요.

Supabase SQL은 [`supabase/migrations/`](supabase/migrations/)의 파일명 순서대로 적용합니다. Vercel 연결, Auth 콜백, 배포 확인 항목은 [배포 안내](docs/deployment-vercel.md)에 있습니다.

## 검증

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

브라우저 테스트는 Google Chrome이 설치된 macOS에서 앱을 `127.0.0.1:3001`로 띄운 뒤 `npx playwright test tests/*.spec.ts`로 실행합니다. 실DB 경쟁 상태와 직접 쓰기 권한 테스트는 `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY`, `TEST_SUPABASE_EMAIL`, `TEST_SUPABASE_PASSWORD`로 전용 테스트 계정을 설정한 뒤 `node --experimental-strip-types --test tests/supabase-live.test.ts`로 실행합니다. 이 환경 변수가 없으면 실DB 테스트는 건너뜁니다.

모델 선택 전에는 [평가 기준](docs/evaluation-rubric.md)에 따라 사용 권한이 확인된 지문 20개 이상으로 동일 조건 블라인드 비교를 수행합니다. 평가가 끝나기 전까지 `OPENROUTER_MODEL`은 비워 둘 수 있습니다.

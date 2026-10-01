# 모고모고 Vercel 배포

## 현재 연결 (2026-10-01)

- VS Code 작업 폴더: `/Users/kkangmay/Project/mogomogo/web`
- 비공개 GitHub 저장소: `kkm02113/mogomogo-english`의 `main`
- Vercel 프로젝트와 공유 주소: `mogomogo-english`, `https://mogomogo-english.vercel.app/`
- Supabase 프로젝트: `ytrynnjvmohiexbouyzs` (Seoul). 기존 migration을 적용했고, Auth Site URL과 콜백 주소를 위 Vercel 도메인으로 설정했다. 사진 업로드 기능은 `20261001_05_reference_photos.sql` 적용이 추가로 필요하다.
- Vercel Production 환경 변수: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, 서버 전용 Secret `OPENROUTER_API_KEY`, `OPENROUTER_MODEL=google/gemini-3.1-flash-lite`. 키 값은 저장소나 문서에 기록하지 않는다.

이 저장소는 Vercel 프로젝트의 Git 설정에 연결돼 있다. `web` 폴더에서 `main`에 커밋하고 푸시하면 새 배포가 시작된다. 환경 변수를 바꾼 경우에는 새 배포가 완료되어야 사이트에 반영된다. 첫 공개 모델은 사용자의 선택에 따른 비용 우선 후보이며, 모의고사 문항 품질 평가 결과로 선정된 모델은 아니다.

1. Supabase 프로젝트를 만든 뒤 SQL Editor에서 `supabase/migrations/` 파일을 파일명 순서대로 한 번씩 실행한다. `20261001_04_hardening.sql`은 시험지 직접 쓰기 차단과 자료 승인·삭제 잠금에 필요하며, `20261001_05_reference_photos.sql`은 사진 파일 예약에 필요하다. `teacher-references` Storage 버킷은 migration에서 비공개로 만든다.
2. Supabase Authentication의 Site URL을 최종 Vercel 주소로 설정하고 Redirect URL에 `https://<project>.vercel.app/auth/callback`을 추가한다. 이메일 OTP와 PKCE를 켠다.
3. Vercel에 `package.json`이 있는 앱 디렉터리를 Next.js 프로젝트로 연결한다. `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 넣는다. `OPENROUTER_API_KEY`는 준비될 때까지 비워 둔다. 연결 후에는 서버 전용 환경 변수로만 넣는다.
4. 전용 Supabase 테스트 계정으로 `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY`, `TEST_SUPABASE_EMAIL`, `TEST_SUPABASE_PASSWORD`를 로컬 환경에 설정하고 `node --experimental-strip-types --test tests/supabase-live.test.ts`를 실행한다. 이 테스트는 직접 시험지 쓰기가 막혔는지, 승인과 삭제가 동시에 일어나도 문단이 되살아나지 않는지 확인한다. 두 교사 계정으로 서로의 시험지·자료가 보이지 않는지도 확인한다.
5. 새 주소에서 예시 시험지 편집, 학생용/교사용 PDF, 이메일 링크 로그인, 저장·재접속·삭제, 문서·사진 업로드와 OCR·승인·삭제를 확인한다. 스캔 PDF는 OCR 10쪽 이내, 사진은 8MB 이내다. 문제 만들기의 임시 파일은 추출 후 삭제하고, 교사 자료함의 승인 자료만 문항 형식 참고에 검색된다. 360/390/430px에서 가로 넘침과 버튼 접근을 확인하고, 실제 iPhone Safari와 Android Chrome에서도 촬영·PDF 다운로드를 확인한다.
6. 새 주소가 모두 통과한 뒤 교사 공유 링크를 교체한다. 문제가 생기면 이전 Sites 주소 `https://mogomogo-english.kkm02113.chatgpt.site/`를 다시 공유한다.

AI 키를 연결할 때는 [모델 평가표](evaluation-rubric.md)로 동일 지문 블라인드 비교를 먼저 진행한다. 운영자가 `OPENROUTER_MODEL`을 설정하기 전에는 AI 생성 버튼이 연결 전 상태로 표시된다. 키와 모델은 모두 서버 환경 변수이며 브라우저에 노출하지 않는다.

예전 Sites의 익명 쿠키 시험지는 새 계정으로 자동 이전되지 않는다. 전환 전에 이전 주소에서 PDF를 다운로드한다.

# 모고모고 비하네스 고도화 계획 (Codex 작업용)

작성일: 2026-10-14 · 대상: `web/` · 상태: 초안. 결정이 필요한 항목은 §9에 모았다.

이 문서는 **하네스(문항 생성·검증·평가 파이프라인)를 제외한** 앱 전체의 고도화 계획이다. 코드를 직접 읽고 `npm test`(64 통과·2 skip), `npx tsc --noEmit`, `npm run lint`(모두 무오류)를 확인한 뒤 작성했다. E2E(Playwright)는 실행하지 않았다.

---

## 0. 요약

1. **가장 큰 갭은 "모의고사"라는 제품 약속과 실제 구조의 불일치다.** 지금은 한 지문에서 최대 10문항(`lib/exam.ts:12`, `app/api/exams/route.ts:17`, `lib/generation/handler.ts:12`), 단일 컬럼 PDF만 나온다. 50문항 문항집은 앱 밖 Python 스크립트(`scripts/build-photo-demo.py`)로 만들었다. 즉 사용자가 원하는 결과물은 앱 안에서 만들 수 없다.
2. **둘째 갭은 검토 경험이다.** 문항 20~45개를 검토·수정·재사용하는 흐름이 없다. 문항당 체크박스 1개, 근거 하이라이트·되돌리기·자동저장·문항 추가/삭제/순서 변경이 없다.
3. **구조가 확장을 막는다.** `app/page.tsx`는 30KB짜리 단일 클라이언트 컴포넌트(Home에 `useState` 22개, URL 라우팅 없음)이고, 시험지는 JSONB 1행이다. 학습용을 얹기 전에 라우팅·정규화 DB·문항 유형 레지스트리부터 바꿔야 한다.
4. **학습용은 추가를 권장한다. 단 별도 제품이 아니라 같은 문항 엔진의 두 번째 화면으로, 교사 연결형(교사가 검수한 시험을 학생이 온라인으로 풀기)부터 시작한다.** 대학생은 그 뒤 수요 검증 후에 연다. 근거는 §3.
5. 하네스와는 **계약(`lib/contracts`) + Mock 생성기**로 분리해 병렬 개발한다. 하네스가 끝나길 기다리지 않고 앱 개발·CI를 진행할 수 있다.

### 로드맵

| Phase | 목표 | 작업 패키지(WP) | 종료 게이트 |
|---|---|---|---|
| 0 | 정리·규약·계약 | P0-1 ~ P0-4 | CI green, 계약 문서 합의 |
| 1 | 구조·데이터 | P1-1 ~ P1-3 | 기존 기능·불변식 테스트 전부 통과, v1 시험지 열림 |
| 2 | 교사 제품 핵심 | P2-1 ~ P2-6 | 교사 5인 동행 테스트 (§7) |
| 3 | 재사용·계정·운영 | P3-1 ~ P3-4 | 약관·개인정보 법률 검토 완료 |
| 4 | 학습용 S1: 교실 연결 | P4-1 ~ P4-4 | 교사 1명이 10분 안에 발행→학생 20명 응시 |
| 5 | 학습용 S2·S3, 선택 기능 | P5-1 ~ P5-4 | 하네스 품질 게이트 통과 (§3.3) |

---

## 1. 범위와 하네스 경계

### 1.1 가정 (틀리면 §1.2 표만 고치면 된다)

"하네스" = 문항 생성·검증·평가 파이프라인. 프롬프트, 모델 호출, 품질 검수, 지문 조사·초안, 생성용 참고자료 검색, 모델 평가 스크립트를 포함한다.

### 1.2 경로별 소유

| 구분 | 경로 | 규칙 |
|---|---|---|
| **하네스 소유** (수정 금지) | `lib/generation/**`, `app/api/generate/route.ts`, `app/api/passages/draft/route.ts`, `lib/references/search.ts`(`searchReferenceChunks`), `scripts/evaluate-models.mjs`, `scripts/evaluation-core.mjs`, `docs/evaluation-rubric.md`, `docs/research/**`, `tests/generation-*.test.ts`, `tests/passage-*.test.ts`, `tests/model-evaluation.test.ts`, `tests/references-search.test.ts` | 필요한 변경은 PR 본문에 "하네스 요청"으로 기록한다 |
| **공유** (합의 후 수정) | `lib/exam.ts`(`parseQuestions`는 하네스, 나머지는 앱), `app/api/exams/route.ts`의 zod 스키마, `supabase/migrations/*_03_generation.sql`(쿼터) | P0-4·P1-3에서 분리한다 |
| **앱 소유** | 위 외 전부 | 이 문서의 대상 |

### 1.3 계약: 하네스가 앱에 제공해야 하는 것

앱 UX가 의존하는 인터페이스다. 하네스 담당과 합의한 뒤 `docs/contracts/generation-v1.md`에 확정한다 (P0-4).

| # | 앱이 필요한 것 | 이유 | 쓰이는 WP |
|---|---|---|---|
| 1 | 다지문 요청 `GenerationRequest{passages[{id,text,types[]}], difficulty, audience, counts}` | 모의고사는 여러 지문 | P2-1 |
| 2 | 진행 이벤트 `{phase, doneItems, totalItems}` + 취소(`AbortSignal`) | 비동기 작업 UX | P2-2 |
| 3 | 구조화된 품질 플래그 `QualityFlag{questionId, severity, code, messageKo, evidenceSpan?}` | 문항 카드 안 인라인 경고·하이라이트 (현재는 자유 문자열 `QualityWarning`) | P2-3 |
| 4 | 단일 문항 재생성 `regenerate({questionId, instruction?})` | 문항별 다시 만들기 (README에 "미구현"으로 명시) | P2-3 |
| 5 | 호출별 사용량 `{model, inputTokens, outputTokens, costMicroUsd?, latencyMs}` | 사용량 원장 | P3-3 |
| 6 | 유형별 생성기 등록 `registerGenerator(typeId, …)` | 신규 유형 | P2-6 |
| 7 | 검증 상태 `verification{level, checks[], harnessVersion}` | 학생 노출 게이트 | P5-1 |
| 8 | 힌트·단계별 해설 | 학습용 | P4·P5 |

**앱이 하네스에 제공하는 것**: (a) 키 없이 돌아가는 `MockGenerator`, (b) AI 원본 대비 교사 수정 diff(`question_revisions`)와 오류 신고(`question_reports`). 이 둘은 하네스 품질 평가에 쓸 수 있는 실제 교사 데이터다.

### 1.4 하네스 설계 문서와의 대응

대상: [2026-10-13-ai-pipeline-design-rev1.md](2026-10-13-ai-pipeline-design-rev1.md) (하네스 설계 개정 1). 아래 대응을 `docs/contracts/generation-v1.md`(P0-4)에 그대로 옮겨 합의한다.

| 하네스 설계 | 앱 계획서의 대응 | 합의할 점 |
|---|---|---|
| `QuestionVerdict`, `Verdict` | 계약 #3 `QualityFlag` + #7 `verification`. 저장은 `questions.verification_status`, `questions.quality_flags` | 키는 `questionId`. `fail`은 하네스 안에서 재생성 뒤 `review`로 강등되므로 앱은 `pass`·`review`만 받는다 |
| `pipeline.ts`의 `Stage.run(): Promise<StageContext>` | 계약 #2 `GenerationEvent` 스트림 | 단계 결과(progress / question / flag / usage)를 이벤트로 흘리도록 `AsyncIterable`로 노출한다. 생성 작업(P2-2)이 이를 소비하고 취소 신호(`AbortSignal`)를 넘긴다 |
| `RunTrace`(모델·호출 수·토큰) | 계약 #5 `UsageReport` → `usage_ledger`(P3-3) | 토큰을 포함한다. 하네스 A-1의 `onUsage`(현재 `generateQuestions`는 `usage`를 버린다)가 선행 조건이다 |
| `Exam.verification`, `Exam.provenance`, `Question.standardCodes` | P1-2 도메인 v2: `questions.quality_flags`·`verification_status`, `passages.source_kind`+출처 jsonb, `questions.curriculum` | P1-2 이전에는 하네스 A-0의 `lib/exam-schema.ts`가 저장 스키마의 단일 출처이고, P1-2에서 도메인 스키마로 흡수한다 |
| `VERIFY_ENABLED` 플래그, `harness_version` | 작업 레코드(`generation_jobs.request`)에 값을 기록 | 어떤 하네스 버전·설정으로 만든 결과인지 추적한다 |
| "Workers 한도 대응" 결정 (비동기 / 오프라인) | P2-2 생성 작업 큐 | **비동기를 권장한다.** `app/api/generate/route.ts`에 `maxDuration`이 없고 현재 최악이 약 13.5분이다 |
| `evals/` 골든셋, 교사 채점 | 앱의 `question_revisions`(AI 원본 대 교사 수정본), `question_reports` | 앱이 수집한 수정 diff·신고를 골든셋 후보로 내보내는 기능을 후속으로 둔다 |
| `CLAUDE.md`, `scripts/check-scope.mjs` 허용 경로 | `web/AGENTS.md`(P0-1), §1.2 소유 표 | 지침 파일은 `AGENTS.md` 하나로 통합하고, 경로 목록은 한 곳에서 관리해 스크립트가 읽는다 |

---

## 2. 현재 상태 진단

### 2.1 보존할 것 (리팩터링 중 깨면 안 되는 불변식)

- 검토 완료 + 경고 확인 전에는 출력 불가 (`canExport`, `lib/exam.ts:37`).
- 로그아웃하면 시험지·입력·미리보기·진행 중 초안이 사라지고, 로그아웃 뒤 도착한 응답이 비공개 자료를 복원하지 않는다 (`tests/logout.spec.ts`).
- 타 계정 데이터 접근 불가: RLS + 쿼터 RPC 패턴 (`supabase/migrations/*_01b_save_exam.sql`, `*_04_hardening.sql`). 새 테이블도 같은 방식으로 만든다.
- 입력 크기·Origin 검사(`lib/http.ts` `readBody`), 오류 로그에 본문을 남기지 않는 원칙(`failure()`).
- 업로드 파이프라인: PDF·DOCX·HWPX·TXT·사진 OCR, 스캔 PDF 10쪽 제한, 다단 경고 (`lib/references/extract.ts`).

### 2.2 사용자 만족을 막는 갭

| ID | 갭 | 근거 | 해결 WP |
|---|---|---|---|
| G1 | 한 지문·최대 10문항. 다지문·섹션·배점 개념 없음 | `lib/exam.ts:12`, `app/api/exams/route.ts:17`, `lib/generation/handler.ts:12`(count 3·5·10) | P1-2, P2-1 |
| G2 | 출력이 시험지답지 않음: 원문자 ①→(1) 치환, 1단, 영어도 한글 폰트, 배점·지문그룹·답안지 없음, "고2 영어/2학년" 하드코딩, DOCX 없음 | `lib/pdf.ts:4`, `lib/pdf.ts:25`, `lib/pdf.ts:29`; 앱 밖 python-docx 사용 | P2-4, P2-5 |
| G3 | 검토 UX: 근거 하이라이트·되돌리기·자동저장·문항 추가/삭제/순서 변경 없음. 정답을 숫자 텍스트로 입력 | `app/page.tsx:53`(QuestionCard), `:47` | P2-3 |
| G4 | 6유형·5지선다 고정. 빈칸·삽입·무관한 문장·어휘·요약·제목 없음 | `lib/exam.ts:1`, `:19`, API zod enum | P1-3, P2-6 |
| G5 | 시험지가 JSONB 1행, 30개 상한. 문항·지문 재사용·검색·통계·버전 불가 | `supabase/migrations/*_01_exams.sql`, `*_01b_save_exam.sql` | P1-2, P3-1 |
| G6 | 생성이 단일 HTTP 요청. 최대 4배치+검수를 순차 호출, 진행률·취소·복구 없음, 실패해도 쿼터 환불 없음, `generate` 라우트에 `maxDuration` 미설정 | `lib/generation/handler.ts:39`, `app/api/generate/route.ts`, `grep maxDuration` 결과 draft 라우트에만 있음 | P2-2 |
| G7 | 일일 쿼터가 전체 합계 1행(`generation_usage` PK=day). 한 사용자가 전원의 한도를 소진 가능. 사용자별·비용 기록 없음 | `supabase/migrations/*_03_generation.sql` | P2-2, P3-3 |
| G8 | 구조: 단일 거대 컴포넌트, URL 없음(새로고침하면 검토 중 시험지 소실, 뒤로가기 불가), 한 줄 압축 스타일이라 diff·리뷰 곤란 | `app/page.tsx`, `app/globals.css`(30KB) | P0-1, P1-1 |
| G9 | 레거시 잔재: Cloudflare/Sites/vinext/D1 코드와 의존성, README·PRODUCT·QA가 구버전(D1·체험코드) 서술 | `lib/server.ts`, `lib/connectors.ts`, `db/`, `drizzle/`, `build/`, `vite.config.ts`, `package.json`(name `site-creator-vinext-starter`) | P0-2, P0-1 |
| G10 | 이메일 링크 로그인만. 역할·계정 삭제·약관·개인정보 처리방침·AI 전송 동의 화면 없음 | `app/login/page.tsx` | P3-2 |
| G11 | CI 없음(`.github` 부재), `playwright.config.ts` 부재, 마이그레이션을 SQL Editor에서 수동 실행, 오류·비용·퍼널 관측 없음 | `docs/deployment-vercel.md` | P0-3, P3-4 |
| G12 | 첫 가치까지 멀다: 비로그인은 고정 예시만 체험, 내 지문 생성은 가입+AI 연결 필요 | `app/page.tsx:41` | P3-2 |
| G13 | 학년 하드코딩 (고2): 자료 승인 시 `grade=2` 고정, UI·PDF 문구 | `supabase/migrations/*_04_hardening.sql:44`, `lib/pdf.ts:25` | P1-2, P2-4 |

### 2.3 사용자별 만족 조건

| 사용자 | 핵심 목적 | 지금 | 이 계획의 해결 |
|---|---|---|---|
| 교사·강사 | 시험지를 빨리, 틀리지 않게, 인쇄·편집 가능하게 | 10문항·1지문, PDF만, 검토 UX 빈약 | P2 전체, P3-1 |
| 고등학생 | 풀고, 즉시 피드백, 틀린 것 복습 | 없음 | P4, P5-1·P5-2 |
| 대학생 | 학업 영어(독해·어휘·요약) 이해도 점검 | 없음 (수요 근거도 없음) | P5-3 (검증 후) |

---

## 3. 학습용(고등·대학생) 확장 판단

### 3.1 결론

**추가한다. 단 "두 번째 제품"이 아니라 같은 문항 엔진 위의 학생 화면으로, 교사 연결형(S1)부터.** 학년 확장(고1·고3)은 데이터 모델 파라미터화(P1-2, G13)로 거의 공짜로 따라온다.

### 3.2 근거

1. 기존 기획서가 교사 단일 채널의 한계를 스스로 진단했다 (학교 2,387곳×월 9,900원을 도입률 100%로 가정해도 연 2.84억 원. `../docs/2026-09-30-high2-english-rgb-plan.md`(저장소 루트의 docs) §1). 교사 연결형은 같은 시험지를 학생 수만큼 확장하는 경로이고, 학생 직판 마케팅 없이 사용자가 늘 수 있다. 이 확산 효과는 **가정이며 인터뷰·실사용으로 검증해야 한다.**
2. 재사용 자산이 많다: 지문 입력·OCR, 문항 모델, 교사 검수 게이트, 출력.
3. **교사 검수 게이트가 학생에게 보여줄 품질 보증장치다.** 학생이 직접 AI 생성 문항을 푸는 자습(S2)에는 이 게이트가 없어서 정답 오류의 비용이 훨씬 크다. 그래서 순서는 S1(교사 검수형) → S2(자습, 하네스 품질 게이트 통과 후)이다.
4. 학생 학습 영역에는 이미 성숙한 서비스가 있다 (같은 문서 §1의 클래스카드 등). 일반 암기·학습으로는 승산이 낮고, "내 학교·내 교재 지문 기반 + 교사 검수"가 차별점 후보다. 역시 가설이다.
5. 대학생은 목적·과목·시험이 이질적이고 현재 기획에 근거 자료가 없다. 데이터 모델에 `audience`만 열어 두고(비용 낮음) 서비스는 S1·S2 검증과 인터뷰 후에 연다.

### 3.3 학생 노출 품질 게이트 (하네스와 합의)

| 문항 출처 | 검증 상태 | 학생 노출 |
|---|---|---|
| 교사 검수 완료 | `teacher_verified` | 과제·시험 모드 허용 |
| 자습 생성 + 하네스 자동 검증 통과 | `auto_checked` | 연습 모드만, "AI 초안" 배지, 문항별 오류 신고 |
| 자습 생성 + 검증 실패·경고 | `ai_draft` | 노출 금지 (재생성) |

`auto_checked`의 통과 기준 수치는 하네스 평가 결과(치명 오류율)로 정한다. 이 문서에서 임의의 숫자를 정하지 않는다.

### 3.4 대학생 진입 조건

S1·S2 지표 확인 + 대학생 10명 이상 인터뷰(주 사용 시나리오: 교양영어? 전공 원서? TOEIC/TEPS?) + 하네스가 해당 유형·난이도 체계를 지원.

### 3.5 하지 말 것

- 기출·교재 원문을 학생에게 제공하지 않는다 (기존 권리 원칙 유지).
- 학생 응답 데이터를 별도 동의 없이 모델 학습·평가에 쓰지 않는다.
- 학생 개별 점수를 교사 외에 노출하지 않는다.
- 서술형 점수를 AI가 확정하지 않는다 (교사 확인).

---

## 4. 실행 순서 (Codex 배치)

한 WP = 한 브랜치(`feat/p1-2-domain-v2`처럼) = 작은 PR 묶음. 크기: S ≈ 1 PR(1일 이내), M ≈ 2~4 PR, L ≈ 5 PR 이상.

| 배치 | WP | 병렬 가능 |
|---|---|---|
| A | P0-1, P0-2 | 서로 병렬 |
| B | P0-3, P0-4 | 병렬 (P0-4는 하네스 합의 필요) |
| C | P1-1 → P1-2 → P1-3 | 순차 |
| D | P2-2, P2-3, P2-4 스파이크 | P1 이후 병렬 가능 |
| E | P2-1, P2-4 본작업, P2-5, P2-6 | P2-1이 P2-4·P2-6의 입력이므로 먼저 |
| F | P3-1 ~ P3-4 | 대부분 병렬 |
| G | P4-1 → P4-2 → P4-3, P4-4 | 법률 검토와 병행 |
| H | P5-x | Phase 4 게이트 이후 |

**충돌 방지**: P0-1의 포맷 전용 커밋은 하네스 경로(§1.2)를 제외한다. P1-1 진행 중에는 하네스 담당이 `app/page.tsx`·`components/**`를 수정하지 않기로 합의한다 (하네스 UI 요구는 계약 #3의 `QualityFlag`로 전달).

---

## 5. 작업 패키지 상세

각 WP는 목적 / 변경 범위 / 구현 지시 / 수용 기준 / 하지 말 것 순으로 쓴다. Phase 0~3은 구현 가능한 수준으로, Phase 4~5는 설계 의도와 핵심 수용 기준 수준으로 쓰고 Phase 3 종료 시점에 상세화한다.

---

### Phase 0 — 정리·규약·계약

#### P0-1 AGENTS.md·문서 현행화·포맷 (S)

- **변경 범위**: 신규 `web/AGENTS.md`(§6 초안), `web/README.md`·`PRODUCT.md`·`QA.md` 재작성, 루트 `README.md`는 `web/README.md` 링크만 남김, `.prettierrc`·`.editorconfig`·`.prettierignore` 추가.
- **구현 지시**:
  - README는 현재 구조(Next.js 16 + Supabase + OpenRouter + Vercel, 로컬 실행·테스트·마이그레이션 적용 방법)로 쓴다. 현재 README의 D1·체험 코드·익명 쿠키 설명은 삭제한다.
  - `PRODUCT.md`는 README의 복사본이므로 삭제하고 제품 설명은 `docs/product/overview.md`로 옮긴다.
  - `npm run format`, `npm run format:check` 스크립트 추가. `.prettierignore`에 §1.2 하네스 경로와 `docs/`, `supabase/migrations/`를 넣는다.
  - 포맷 전용 커밋을 따로 만든다 (기능 변경과 섞지 않는다).
- **수용 기준**: `npm run format:check` 통과(비하네스), `npm test` 결과 동일(64 통과·2 skip), 포맷 커밋에 로직 변경 0.

#### P0-2 레거시 제거와 의존성 정리 (S~M)

- **변경 범위**: 부록 A 목록.
- **구현 지시**:
  - 삭제 전 파일마다 `grep -r`로 참조 0건을 확인한다. 확인 결과 `components/connector-error.tsx`(`lib/connector-errors.mts`를 import)와 `app/chatgpt-auth.ts`는 앱 코드 어디서도 쓰이지 않는다.
  - `package.json`의 `name`을 `mogomogo-web`으로 바꾼다. `install:ci` 스크립트가 `scripts/install-ci.mjs`를 가리키므로, 설치 스크립트를 지우면 `package.json`의 해당 항목도 함께 지운다. `tsconfig.json`의 `types`에서 `@cloudflare/workers-types`를 뺀다.
  - 앱 코드가 import하지 않는 의존성(부록 A)은 해당 `components/ui/*` 파일과 함께 제거한다 (shadcn 컴포넌트는 필요할 때 다시 추가하면 된다). `recharts`는 P4-3 분석 차트에 쓸 수 있으므로 유지한다.
  - `tests/runtime.test.ts`는 유지한다 (스크립트가 표준 Next 서버를 쓰는지 확인).
- **수용 기준**: `npm ci && npx tsc --noEmit && npm run lint && npm test && npm run build` 전부 통과. `git grep -iE "cloudflare|vinext|wrangler|drizzle|sites-"`에서 코드 참조 0건 (docs 제외).
- **하지 말 것**: `supabase/migrations/**` 수정. 하네스 경로 수정.

#### P0-3 CI와 마이그레이션 워크플로 (M)

- **변경 범위**: `.github/workflows/ci.yml`, `playwright.config.ts`(신규), `supabase/config.toml`, `docs/runbooks/migrations.md`.
- **구현 지시**:
  - CI job 1: Node 22.13+ · `npm ci` · lint · tsc · `npm test` · `npm run build`.
  - CI job 2: Playwright. 현재 `playwright.config.ts`가 없으므로 새로 만든다 (`webServer`로 `next build && next start`, 프로젝트는 360·390·430px). 기존 `tests/*.spec.ts` 중 게스트·Mock으로 도는 것을 먼저 연결한다. 로그인이 필요한 시나리오는 Mock 인증 또는 전용 테스트 계정 환경변수가 있을 때만 실행한다.
  - 마이그레이션 파일명이 `20261001_01_exams.sql` 형식이라 Supabase CLI의 타임스탬프 규격과 다르다. **운영 DB에는 이미 적용된 상태**이므로 파일을 임의로 바꾸지 않는다. Codex는 baseline 전환안(`docs/runbooks/migrations.md`: 기존 파일 보관 위치, 새 파일 명명 규칙, 운영 DB 이력 정합 절차)을 문서로 제안하고, 운영 DB 실행은 사용자가 한다. CLI 명령은 공식 문서로 확인한 뒤 쓴다.
  - 스테이징용 별도 Supabase 프로젝트와 Vercel Preview 환경변수 설정은 사용자 작업이다. 문서에 절차만 쓴다.
- **수용 기준**: PR마다 CI green. 마이그레이션 적용 절차가 문서화돼 있고, 운영 DB에 SQL을 직접 붙여넣는 절차가 "스테이징 선적용 → 운영" 순서로 바뀐다.

#### P0-4 앱↔하네스 계약과 Mock 생성기 (M · **하네스 담당 합의 필수**)

- **변경 범위**: 신규 `lib/contracts/generation.ts`, `lib/contracts/mock-generator.ts`, `docs/contracts/generation-v1.md`, `tests/contracts.test.ts`.
- **구현 지시**:
  - zod 스키마와 타입: `GenerationRequest`, `GenerationEvent`(progress / question / flag / usage / done / error), `GeneratedQuestion`, `QualityFlag`, `UsageReport`. §1.3의 8항목을 반영한다.
  - 포트: `interface QuestionGenerator { generate(req, ctx: {signal: AbortSignal}): AsyncIterable<GenerationEvent>; regenerate(req, ctx): Promise<GeneratedQuestion> }`.
  - `MockGenerator`: `lib/sample.ts`를 확장한 fixture 기반. 지연·부분 실패·전체 실패·취소 시나리오를 옵션으로 지원. 환경변수 `MOCK_GENERATOR=1`로 선택한다.
  - 구버전 `/api/generate` 응답을 계약 이벤트로 바꾸는 임시 어댑터는 앱 쪽 `lib/generation-adapter.ts`에 둔다 (하네스 경로는 건드리지 않는다).
- **수용 기준**: 하네스 담당이 `generation-v1.md`(§1.4 대응표 포함)를 서면 승인. Mock으로 P2-2의 정상·실패·취소 시나리오가 돌아간다. 계약 테스트가 Mock과 (준비되면) 하네스 구현에 같은 스키마 검증을 건다.

---

### Phase 1 — 구조·데이터

#### P1-1 라우팅·화면 분해 (L · 선행 P0-1, P0-2)

- **목적**: `app/page.tsx` 해체, URL 기반 화면, 새로고침해도 작업이 유지된다.
- **변경 범위**: `app/`, `components/` (하네스 경로 제외), `app/globals.css` 분리.
- **구현 지시**:
  - 라우트: 부록 C. `app/(app)/layout.tsx`에 사이드바·상단바, `/create`, `/exams`, `/exams/[id]`, `/library`, `/guide`. `app/page.tsx`는 최근 시험지 + "새로 만들기" 대시보드(≤150줄).
  - 컴포넌트 분리: `components/layout/*`, `components/create/*`, `components/review/QuestionCard.tsx` 등 파일당 250줄 이하를 목표로 한다. 새 코드는 prettier 포맷으로 읽기 쉽게 쓴다.
  - 현재 `accountEpoch`(로그아웃 후 지연 응답을 무시하는 패턴, `app/page.tsx:32`)를 `AccountProvider`(React Context)로 캡슐화하고 동일한 보장을 유지한다.
  - 미저장 초안: 게스트 샘플은 `localStorage`(exam id 키), 로그인 사용자는 서버 저장. 로그아웃 시 둘 다 삭제한다.
  - CSS: 클래스명은 유지한 채 `app/styles/*.css`로 파일만 분리한다 (이번 WP에서 디자인 변경 금지).
- **수용 기준**: 기존 `mobile.spec.ts`·`logout.spec.ts` 시나리오가 (URL 변경 외) 수정 없이 통과. `/exams/[id]` 새로고침 후 복원. 뒤로가기 정상. 화면 문구·동작 변경 없음 (별도 PR).
- **하지 말 것**: API 응답 형식 변경, 하네스 경로 수정, 문구 개편.

#### P1-2 도메인 v2와 DB 정규화 (L · 선행 P1-1)

- **목적**: 다지문·다문항·재사용·버전·학년 파라미터를 담을 수 있는 데이터 모델. 부록 B의 DDL 스케치 참고.
- **변경 범위**: `supabase/migrations/`(추가 전용), `lib/domain/{exam,question,passage}.ts`(zod 단일 출처), `lib/exam-store.ts`, `app/api/exams/**`.
- **구현 지시**:
  - 기존 `exams` 테이블은 유지하고 컬럼을 추가한다 (`title`, `grade`, `audience`, `status`, `settings jsonb`, `schema_version int default 1`, `deleted_at`). 새 테이블 `passages`, `questions`, `exam_sections`, `exam_items`, `question_revisions`, `question_reports`.
  - **이중 읽기 → 전환**: v1 행(blob)은 `lib/domain/legacy.ts: fromV1(exam)`으로 읽을 때 v2로 변환한다. 쓰기는 항상 v2로 하고, 롤백 대비 1개 릴리스 동안 `data` 컬럼도 함께 갱신한다. 기존 데이터를 지우는 마이그레이션은 이 WP에서 하지 않는다.
  - 쓰기는 RPC `save_exam_v2(p_exam jsonb)` 하나로 (한 트랜잭션에서 문항·아이템 갱신, 소유권·쿼터 확인). 기존 `save_exam`과 같은 보안 패턴(`security definer`, `search_path` 고정, anon revoke, advisory lock)을 따른다.
  - `question_revisions`: 문항 저장 시 AI 원본(`source='ai'`)과 교사 수정본(`source='teacher'`)을 보관한다. 되돌리기와 하네스 평가 데이터의 원천.
  - 쿼터는 임시로 시험지 100개·시험당 60문항 (플랜화는 P3-3).
  - `reference_documents.grade`·`approve_reference_document`의 `grade=2` 고정은 추가 마이그레이션으로 파라미터화한다 (기존 파일 수정 금지).
- **수용 기준**: 샘플 6문항·생성본 fixture의 v1→v2 변환 단위 테스트. `tests/supabase-contract.test.ts`에 v2 RLS(타 계정 접근 불가, 직접 INSERT/UPDATE 거부) 추가. 기존에 저장된 v1 시험지가 열리고 다시 저장된다. 하네스의 선택 필드(`verification`, `provenance`, `standardCodes`)가 저장 후 재조회에서 보존된다 (zod가 선언하지 않은 키를 제거하므로 왕복 회귀 테스트 필수, §1.4). 스테이징에서 마이그레이션 up 검증 (down 절차는 문서화).
- **하지 말 것**: 운영 DB 직접 적용, 기존 마이그레이션 파일 수정, 파괴적 DDL.

#### P1-3 문항 유형 레지스트리와 구조화 지문 (M · 선행 P1-2)

- **목적**: 유형 추가가 "파일 1개 + 등록 1줄"이 되고, 화면·PDF·DOCX가 같은 구조를 소비한다.
- **변경 범위**: 신규 `lib/question-types/{order,grammar,topic,content,bracket,writing}.ts`와 `index.ts`, `lib/domain/question.ts`, `lib/exam.ts`(호환 re-export).
- **구현 지시**:
  - 유형 정의: `{id, label, description, payloadSchema(zod), structuralValidate(q), toPrintBlocks(q), Editor}`. 구조 검증(선택지 수·마커 개수·빈칸 1개 등)은 앱 소유, 의미 검증은 하네스 소유.
  - 지문 마커 구조화: 현재 `passage` 문자열에 ①②③이 섞여 있다 (`parseQuestions`가 정규식으로 보정). `passageSegments: {text, marker?: 1-5, style?: 'underline'|'bold'|'blank'}[]`로 바꾸고, 레거시 문자열 파서 `fromMarkedText`를 제공한다.
  - 선택지 수 가변(4~5), 서술형 채점 기준 `rubric[]`, 문항 배점 필드를 추가한다.
  - `app/api/exams/route.ts`의 하드코딩 enum·길이 제한을 레지스트리·도메인 스키마에서 유도한다.
- **수용 기준**: 기존 6유형 시험지의 화면·PDF 결과가 스냅샷 테스트로 동일. 새 유형 추가 절차가 `docs/guides/add-question-type.md` 체크리스트로 문서화. `validQuestion`·`canExport`는 호환 래퍼로 유지.

---

### Phase 2 — 교사 제품 핵심

#### P2-1 시험 구성기 (L · 선행 P1-3, P0-4)

- **목적**: 다지문·다문항·섹션·배점으로 모의고사를 구성한다.
- **구현 지시**:
  - 시험 = 섹션[] → 아이템[]. 아이템 = 문항 + 배점 + (선택) 지문 그룹. 지문 그룹은 한 지문에 문항 1~3개를 묶고 `[41~42] 다음 글을 읽고 물음에 답하시오.` 같은 안내를 자동 생성한다. 번호는 자동, 총점은 표시한다.
  - `/exams/[id]/compose`: 목차(섹션·문항) 드래그 정렬, 문항 추가(유형·지문 선택), 삭제, 복제, 배점 일괄 설정, 총점 맞춤 도우미. 드래그 라이브러리(예: `@dnd-kit`) 추가는 사용자 승인 후.
  - `/create` 개편: 지문 여러 개 추가(파일 여러 개·텍스트 여러 개) → 지문별 유형·문항수 지정 → 요약 → 생성. 프리셋은 사용자가 편집 가능한 "구성표 템플릿"으로만 제공한다. 실제 기출 구성 비율은 확인된 자료 없이 하드코딩하지 않는다.
  - 상한: 지문 20개, 문항 60개. 12,000자 상한은 지문 단위.
- **수용 기준**: 3지문×3유형 + 수동 추가 문항을 구성하면 번호·배점·총점이 정확하고 PDF에 그룹 안내가 나온다. 순서를 바꾸면 정답표가 갱신된다. Mock 생성기로 20지문 45문항 E2E 통과.

#### P2-2 생성 작업(Job) 오케스트레이션 (L · 선행 P0-4, P1-2)

- **목적**: 생성이 새로고침·이탈·실패에 견딘다.
- **구현 지시**:
  - 테이블 `generation_jobs` (부록 B). `POST /api/jobs`는 즉시 `202 {jobId}`를 반환하고 실행은 서버 백그라운드에서 이어간다 (Vercel의 백그라운드 실행 방식은 구현 전 공식 문서로 확인하고 `docs/decisions/job-runner.md`에 선택 이유 기록). 상태는 DB에 기록하고 클라이언트는 `GET /api/jobs/[id]`를 폴링(2초)한다.
  - 진행 화면: 지문별·배치별 진행률, 취소 버튼, 페이지를 떠나도 유지, 완료 시 알림과 `/exams/[id]` 이동. 실패 시 성공한 부분은 보존하고 "실패한 문항만 다시 생성"을 제공한다.
  - 쿼터: 작업 시작 시 예약, 실패·취소 시 환불 RPC, **사용자별 일일 한도 + 전체 상한 병행**. 기존 `reserve_generation_attempt`는 호환 유지.
  - 중복 클릭 방지(idempotency key). 취소하면 `AbortSignal`로 이후 하네스 호출을 중단한다.
- **수용 기준**: 탭을 닫았다가 다시 열어도 진행 중 작업이 보이고 결과를 받는다. 취소 후 추가 호출 0건 (Mock 호출 카운터로 확인). 사용자 A의 소진이 B에 영향 없음. 로그아웃 후 작업 결과가 다른 계정에 노출되지 않음 (`logout.spec.ts` 시나리오 확장).

#### P2-3 검토 UX (L · 선행 P1-3)

- **구현 지시** (`/exams/[id]`):
  - 상단 진행 바(검토 n/N, 경고 m건), 필터(미검토·경고·유형·수정됨), 키보드 이동(J/K 이동, E 편집, Space 검토 완료), 모바일은 이전/다음 버튼.
  - 2패널: 지문(근거 하이라이트: `evidence`를 지문에서 찾아 `<mark>`, 못 찾으면 "근거를 지문에서 찾지 못함" 배지) + 문항·해설. 모바일은 탭 전환.
  - 경고를 문항 카드 안에 인라인 표시한다 (현재는 상단 별도 패널). 경고 확인 → 출력 게이트 불변식은 유지.
  - 유형별 에디터(레지스트리), 정답은 라디오 선택(현재 숫자 텍스트 입력), 선택지 순서 변경, 즉시 검증 메시지.
  - AI 원본 대비 변경 표시·되돌리기(`question_revisions`), 로컬 undo.
  - 일괄: "경고 없는 문항 모두 검토 완료"(확인 모달), 선택 삭제.
  - 문항별 "다시 만들기"(계약 #4), "오류 신고"(사유 코드 + 메모 → `question_reports`).
  - 자동 저장(디바운스 2초, 저장 상태 표시, `updated_at` 낙관적 락으로 충돌 처리).
- **수용 기준**: 45문항 시험에서 문항당 검토 인터랙션 ≤ 2회(키보드·버튼). 새로고침해도 편집 유지. 경고 미확인 시 출력 잠금(`mobile.spec.ts` 품질 경고 시나리오 통과). 포커스 이동·`aria-live` 점검 (`@axe-core/playwright` 추가는 승인 후).

#### P2-4 출력 엔진 v2 (L · 선행 P2-1 구조, 스파이크는 먼저)

- **목적**: 실제 모의고사 양식의 학생용 시험지 + 교사용 정답·해설 + 답안지 + 빠른 정답표.
- **스파이크 (S, 선행)**: 같은 fixture 3종(5문항 1지문 / 28문항 다지문 / 서술형 포함)을 (a) pdf-lib 좌표 확장, (b) `@react-pdf/renderer`, (c) HTML/CSS + 서버 Chromium으로 출력해 `docs/decisions/pdf-engine.md`에 비교한다. 기준: ①–⑤ 글리프, 한영 혼합 줄바꿈, 2단 조판, 지문 그룹 페이지 유지, 파일 크기(현재 폰트 2MB 전체 임베딩 `subset:false`), 서버리스 번들·실행시간 한도(공식 문서 확인), 모바일 다운로드, **미리보기=출력 일치**. 가설은 (b) 또는 (c)로, 하나의 템플릿으로 미리보기와 PDF를 모두 해결하는 것이다. 결정은 스파이크 결과로 한다.
- **구현 요건 (엔진 무관)**: A4, 머리말(학교·학년·과목·회차·시간·배점은 `exam.settings`), 이름·번호 칸, 1단/2단, 원문자 ①–⑤ 유지, 지문 그룹 안내, 배점 `[3점]`, 쪽번호, 정답표(번호→정답 가로 표), 해설 지면, 흑백 인쇄 가독성, **A/B형**(문항·선택지 순서 섞기, 시드 저장, 형별 정답표).
- **폰트**: 한글·영문 모두 표시되는 OFL 라이선스 폰트를 라이선스 확인 후 사용한다. `QA.md`에 서브셋 시 글자가 사라진 이력이 있으므로 엔진별로 재검증한다.
- **하드코딩 제거**: `'고2 영어'`, `'2학년'`(`lib/pdf.ts:25,29`) → `exam.grade/subject/settings.header`.
- **수용 기준**: 28문항 다지문 fixture의 모든 페이지에서 여백 침범·잘림 0 (`QA.md`의 좌표 검사 방식 계승 또는 시각 회귀). 교사 2인이 `docs/qa/print-checklist.md`로 인쇄 품질 육안 확인. 미리보기와 PDF의 페이지 나눔 차이 0.

#### P2-5 DOCX 내보내기 (M · 선행 P2-1)

- **구현 지시**: `docx` 패키지로 학생용·교사용 Word 파일 생성 (`/api/exams/[id]/export?format=docx&kind=student|teacher`). 레이아웃 참고는 `scripts/build-photo-demo.py`(①②③ 원문자, 정답·해설 구분). 교사가 Word에서 수정하기 쉽도록 스타일(제목·지문·선택지)을 정의하고 표 사용은 최소화한다. 검토 완료 게이트를 동일하게 적용한다.
- **수용 기준**: Word·LibreOffice에서 열린다 (CI 스모크: `soffice --headless --convert-to pdf`). 문항 수·정답이 일치한다.
- **후속**: HWPX 쓰기는 입력 파서(`lib/references/extract.ts`)가 있어도 별도 난이도다. 교사 수요 확인 후 P5-4.

#### P2-6 신규 문항 유형 UI·렌더 (M · 하네스와 병행)

- **우선순위 가설**: 빈칸 추론, 문장 삽입, 무관한 문장, 어휘(문맥상 낱말), 요약문 완성 (A)(B), 제목, 글의 목적·심경 변화(일반 5지선다). 실제 빈출 분포는 최근 기출 구성표로 확인한 뒤 순서를 조정한다.
- **구현 지시**: 유형별 payload 스키마, 에디터(예: 삽입은 지문의 삽입 위치 5곳을 눌러 지정), 렌더(`<보기>` 박스, 밑줄, 빈칸 선), 구조 검증(마커 5개·빈칸 1개 등).
- **수용 기준**: 유형당 fixture 2개로 HTML·PDF·DOCX 렌더 스냅샷, 에디터 E2E 1개. 하네스가 생성기를 등록하기 전에도 수동 작성·Mock으로 사용 가능.

---

### Phase 3 — 재사용·계정·운영

#### P3-1 문제은행 (M~L · 선행 P1-2)

- `/library/passages`, `/library/questions`: 제목·태그·유형·난이도·검증 상태·사용 이력으로 검색. 시험지에서 "은행에서 추가", 시험지 복제, 최근 N개 시험에서 이미 쓴 문항이면 중복 출제 경고.
- 기존 "교사 자료함"(AI 참고 자료, 비공개 검색 컨텍스트)과 "내 지문"(출제용)의 UI 문구를 구분한다.
- 검색은 Postgres FTS(영문) + `pg_trgm`(한글 제목). 삭제는 소프트 삭제 + 30일 복구.
- **수용 기준**: 100지문·500문항 시드에서 검색 응답 < 300ms(로컬 측정), RLS로 타 계정 접근 불가.

#### P3-2 계정·약관·온보딩 (M)

- 카카오·구글 OAuth 추가 (Supabase 기본 제공 provider 우선. 네이버는 별도 방식이 필요하므로 공식 문서를 확인한 뒤 결정). 이메일 링크는 유지. 로그인 문구 "선생님 로그인"을 역할 중립으로 바꾼다.
- `profiles(role: teacher|student|admin, display_name, school?)`, 최초 로그인 시 역할 선택.
- 이용약관·개인정보 처리방침·AI 처리 고지(OpenRouter와 선택된 모델 제공자에게 전송됨. 현재는 `app/page.tsx` 이용 안내에만 있음)·저작권 확인 화면. **초안은 Codex가 쓰되 법률 검토는 사용자 작업이다.** `consents(user_id, doc, version, accepted_at)` 저장.
- 계정 삭제(전 테이블·Storage 삭제), 데이터 내보내기(JSON + PDF zip).
- 온보딩: 첫 로그인 후 3단계 체크리스트(예시 열기 → 내 지문 붙여넣기 → PDF 받기). "게스트 1회 생성 체험"은 비용·남용 위험이 있어 §9 결정 항목이다 (한다면 레이트리밋 + Turnstile류 사람 확인 사용, 우회 시도는 하지 않음).
- **수용 기준**: 삭제 후 모든 테이블·버킷에서 해당 사용자 데이터 0건(통합 테스트). OAuth·이메일 계정 연결 정책 문서화.

#### P3-3 사용량 원장·플랜 (M · 선행 P2-2)

- `usage_ledger(user_id, job_id, kind, model, tokens_in, tokens_out, cost_micro_usd, created_at)`, `user_quotas(plan, daily_generation_limit, …)`. 하네스가 계약 #5로 사용량을 주면 기록한다.
- 내부 `/admin/usage`(role=admin): 일별 비용, 사용자별 상위, 실패율.
- **결제는 범위 밖** (플랜 필드와 한도 표시 UI까지만. 결제는 P5-4).
- **수용 기준**: 사용자 A의 소진이 B에 영향 없음, 환불 정확성, 동시 요청 안전(기존 advisory lock 패턴).

#### P3-4 관측성·분석 (S~M)

- 오류 추적(Sentry 등), 요청 ID·job ID 로깅, **지문·문항 본문은 로그·이벤트에 넣지 않는다.**
- 제품 이벤트(§7)를 수집한다 (자체 `events` 테이블 또는 외부 도구는 개인정보 영향 검토 후 선택). `/api/health`는 DB·Storage·AI 키 존재 여부만 반환한다.
- **수용 기준**: 이벤트 스키마 문서, 퍼널 조회 SQL 제공.

---

### Phase 4 — 학습용 S1: 교실 연결 (설계 의도)

세부는 Phase 3 종료 시점에 확정한다. **법률 검토(학생 개인정보)가 선행 조건이다.**

- **P4-1 학급·과제**: `classes`, `class_members(user_id | guest_id, nickname)`, `assignments(class_id, exam_snapshot_id, mode: exam|practice, opens_at, due_at, time_limit, show_answers_after)`. 과제는 발행 시점의 **시험 스냅샷**을 가리켜 이후 교사 수정이 진행 중 응시에 영향을 주지 않게 한다. 발행 조건은 `canExport`와 같다 (전 문항 검토 완료).
  - **정답 비노출**: 학생용 API는 제출 전에 `answer/explanation/evidence`를 반환하지 않는다. 별도 RPC·뷰(`get_assignment_for_student`)로 컬럼을 분리하고 RLS 테스트로 보증한다.
- **P4-2 풀이 화면** (모바일 우선): `/s/[code]` → 코드+닉네임 또는 로그인 → 지문 고정·문항 이동, 임시저장, 타이머. 시험 모드는 해설 없음, 연습 모드는 문항별 즉시 확인. 제출 시 객관식 자동 채점, 서술형은 교사 채점 큐.
- **P4-3 결과·분석**: 학생 오답노트 자동 생성. 교사 대시보드(제출 현황, 문항별 정답률·선지 선택 분포, 평균 소요시간, CSV). 정답률이 비정상적으로 낮은 문항은 "정답 오류 의심"으로 플래그하고 하네스 평가 데이터로 환류한다 (recharts 사용).
- **P4-4 개인정보**: 수집 최소화(닉네임, 게스트 입장), 보관기간·삭제 옵션, 교사 책임 고지.
- **핵심 수용 기준**: 교사 1명이 10분 안에 시험 발행 → 학생 20명 동시 응시 (Playwright 다중 컨텍스트). 학생 컨텍스트에서 제출 전 정답이 네트워크 응답에 없다.

### Phase 5 — 학습용 S2·S3, 선택 기능 (설계 의도)

- **P5-1 자습**: 내 지문(텍스트·사진 OCR) → 연습세트. §3.3 품질 게이트 통과 전에는 열지 않는다. "AI 초안" 배지, 문항별 신고, 해설 단계별 공개.
- **P5-2 복습**: 오답 재풀이와 간격 반복(단순 Leitner형), 유형별 약점 분석, 주간 리포트.
- **P5-3 대학생**: `audience='univ'` 프리셋(어휘·요약·추론·논지), 강의자료·논문 초록 업로드. 진입 조건 §3.4.
- **P5-4 조건부**: 결제 연동, HWPX 내보내기.

---

## 6. Codex 운영 프로토콜

### 6.1 `web/AGENTS.md` 초안 (P0-1에서 작성)

```markdown
# AGENTS.md (web/)

## 프로젝트
모고모고: 영어 시험지 제작 웹앱. Next.js 16(App Router) + React 19 + Supabase(Auth/Postgres/Storage) + OpenRouter. 배포는 Vercel.

## 명령
- 설치 `npm ci` · 린트 `npm run lint` · 타입 `npx tsc --noEmit` · 단위 `npm test` · 빌드 `npm run build` · E2E `npx playwright test`
- 모든 PR은 린트·타입·단위·빌드를 통과해야 한다.

## 경계 (수정 금지: 하네스 소유)
lib/generation/**, app/api/generate/route.ts, app/api/passages/draft/route.ts,
lib/references/search.ts(searchReferenceChunks), scripts/evaluate-models.mjs, scripts/evaluation-core.mjs,
docs/evaluation-rubric.md, docs/research/**, tests/generation-*.test.ts, tests/passage-*.test.ts,
tests/model-evaluation.test.ts, tests/references-search.test.ts
하네스와의 연결은 lib/contracts/** 만 통해서 한다. 필요한 변경은 PR 본문에 "하네스 요청"으로 적는다.

## 규칙
- 코드: prettier 포맷, 한 줄 압축 금지, 파일 250줄 이하 지향. 주변 코드 스타일을 따르되 새 코드는 읽기 쉽게.
- 테스트 호환: `npm test`는 `node --experimental-strip-types`로 `tests/*.test.ts`만 실행한다. 테스트가 불러오는 런타임 import는 `.ts` 확장자를 붙이고(`'../http.ts'`), 타입 전용 import만 생략 가능하다. enum·namespace는 쓰지 않는다. 새 테스트 파일은 `tests/` 바로 아래에 둔다.
- DB: supabase/migrations에 추가 전용. 기존 파일 수정 금지. 모든 테이블 RLS. 쓰기는 RPC(security definer + search_path 고정), anon revoke. 운영 DB에 직접 실행하지 않는다.
- 보안: .env* 를 읽거나 출력하지 않는다. 로그·이벤트에 지문·문항 본문을 넣지 않는다.
- API: zod 검증, readBody(크기·Origin 검사), failure()로 오류 변환.
- UI: 한국어, 본문 16px 이상, 버튼 높이 44px 이상, 360/390/430px에서 가로 넘침 금지, 색만으로 상태를 구분하지 않는다.
- 불변식(깨지 말 것): 검토·경고 확인 전 출력 불가 / 로그아웃 시 비공개 데이터 제거 / 타 계정 접근 불가 / 학생에게 제출 전 정답 비노출.
- 의존성 추가는 PR 본문에 사유를 적고 사용자 승인을 받는다.

## PR
작은 PR. 제목 `P1-2: …`. 본문에 해당 WP의 수용 기준 체크리스트와 실행한 검증 명령 결과를 적는다. 실행하지 못한 검증은 못 했다고 적는다.
```

### 6.2 WP별 지시 템플릿 (Codex에 붙여 넣는 형식)

```
작업: <WP-ID> <제목>
읽을 것: web/AGENTS.md, web/docs/plans/2026-10-14-non-harness-upgrade-plan.md 의 해당 WP, <관련 파일>
목표: <한 문장>
범위: <변경 가능 경로>   금지: 하네스 경로, 기존 마이그레이션, .env*
완료 정의: 계획서의 수용 기준 전부 + lint/tsc/test/build 통과
막히면: 추측으로 진행하지 말고 PR 본문 "열린 질문"에 적고 해당 부분만 중단
```

---

## 7. 지표와 게이트

**가설 수치의 출처**: 기존 기획서(`../docs/2026-09-30-high2-english-rgb-plan.md`(저장소 루트의 docs) §4)가 제안한 검증 기준이다. 조사 결과가 아니라 목표 가설이다.

| 대상 | 지표 | 이벤트 |
|---|---|---|
| 교사 | 첫 PDF까지 걸린 시간, 문항 채택률(수정 없이 검토 완료한 비율), 시험지 재사용률(복제·은행 추가), 주간 재방문, 출력 형식 비율, 검토 이탈률 | `exam_started` `passage_added` `generation_started/succeeded/failed` `question_reviewed` `export_pdf/docx` `exam_reused` |
| 학생 | 과제 완료율, 제출까지 시간, 오답노트 재풀이율, 문항당 오류 신고율 | `assignment_joined` `attempt_submitted` `wrong_note_retried` `question_reported` |

이벤트에는 지문·문항 본문을 넣지 않는다.

**게이트**
- Phase 2 → 3: 교사 5인 동행 테스트. 기획서 가설은 "8명 중 6명 이상이 기존 방식보다 완성 시간이 짧다". 인원·기준은 사용자가 확정한다.
- Phase 3 → 4: 학생 개인정보 법률 검토 완료 + 교사 5명 이상 인터뷰에서 온라인 배포 수요 확인.
- Phase 4 → P5-1: §3.3의 하네스 품질 게이트 통과.

---

## 8. 위험과 대응

| 위험 | 대응 |
|---|---|
| 하네스 계약 미합의로 재작업 | P0-4를 Phase 1 전에 끝낸다. Mock 기반으로 앱을 먼저 개발한다 |
| 운영 DB 마이그레이션 사고 | 추가 전용 + 이중 읽기 + 스테이징 선적용. Codex는 운영 DB를 직접 건드리지 않는다 |
| 대규모 리팩터(P1-1)가 하네스 브랜치와 충돌 | 하네스 경로를 건드리지 않고, 진행 중 `app/page.tsx`·`components/**` 수정 동결에 합의 |
| PDF 엔진이 서버리스 한도에 걸림 | P2-4 스파이크를 본작업 전에 하고 결정 문서를 남긴다 |
| 학생 개인정보·저작권 | P3-2·P4-4를 법률 검토와 함께 진행. 학생 데이터 수집 최소화 |
| 학생에게 노출된 AI 정답 오류로 신뢰 붕괴 | §3.3 게이트. 교사 검수형(S1)을 먼저 |
| 범위 팽창으로 교사 제품 품질 개선이 지연 | Phase 2 게이트 통과 전에는 Phase 4 착수 금지 |

---

## 9. 결정이 필요한 것

1. **하네스 범위** (§1.1 가정): `lib/generation/**` + 평가 스크립트 + 지문 조사·생성용 검색으로 맞는가?
2. **학습용 순서**: 교사 연결형(S1) 먼저, 자습(S2)은 하네스 게이트 후, 대학생은 인터뷰 후 — 동의하는가?
3. **출력 형식 우선순위**: PDF → DOCX → (후순위) HWPX. 교사들의 한글(HWP) 사용 비중을 알고 있는가?
4. **소셜 로그인**: 카카오·구글 우선. 카카오 개발자 앱 등록은 사용자 작업이다.
5. **게스트 1회 생성 체험**을 허용할 것인가 (비용·남용 vs 첫 가치 도달)?
6. **법률 검토 시점**: 약관·개인정보·저작권(P3-2), 학생 데이터(P4-4).
7. **하네스 계약 승인자**: P0-4의 `generation-v1.md`를 누가 승인하는가?
8. **결제·요금제 시점**: P3-3은 원장까지만 한다. 결제(P5-4)를 언제 열 것인가?

---

## 부록 A — 삭제 후보 (참조 0건 확인 후)

- 코드: `lib/server.ts`, `lib/connectors.ts`, `lib/connector-context.ts`, `lib/connector-contract.mts`, `lib/connector-errors.mts`, `lib/connector-preview.d.ts`, `components/connector-error.tsx`, `db/`, `drizzle/`, `drizzle.config.ts`, `build/`, `vite.config.ts`, `cloudflare-env.d.ts`, `app/chatgpt-auth.ts`(참조 확인), `examples/`, `.openai/`, `.sites-runtime/`(ignored)
- 스크립트: `scripts/connector-preview/`, `scripts/sites-env.*`, `scripts/run-framework.mjs`, `scripts/install-ci.*`, `scripts/install-pnpm.sh`, `scripts/pnpm-install.mjs`, `scripts/npm-install.mjs`, `scripts/execution-profile.mjs`, `scripts/build-verified.sh` (각각 사용처 확인)
- 의존성 후보: `vinext`, `vite`, `wrangler`, `@cloudflare/vite-plugin`, `@cloudflare/workers-types`, `@vitejs/plugin-react`, `@vitejs/plugin-rsc`, `drizzle-orm`, `drizzle-kit`, `json-rpc-2.0`, `raw-body`, `react-server-dom-webpack`
- 앱 코드는 import하지 않고 `components/ui/*` 파일 1개씩만 쓰는 의존성(해당 UI 파일과 함께 제거): `embla-carousel-react`, `react-day-picker`, `cmdk`, `input-otp`, `vaul`, `react-resizable-panels`, `next-themes`, `react-hook-form` (`recharts`도 같은 상태지만 P4-3용으로 유지)
- 어디서도 import되지 않음: `date-fns`, `@hookform/resolvers`
- 정리 참고: `web/work`(75MB), `web/outputs`는 이미 gitignore. `web/deliverables/*`(PDF·DOCX 9개)는 추적 중이므로 `docs/demo/`로 옮길지 결정. 루트의 `backend/`, `tests/`는 빈 폴더, 루트 `output/`은 ignore 대상.

## 부록 B — DB 스케치 (구현 시 정식 DDL로 작성)

```
passages(id, owner_id, title, body, source_kind[teacher_text|upload|ocr|ai_draft],
         rights_confirmed_at, word_count, tags text[], created_at, deleted_at)

questions(id, owner_id, passage_id?, type, stem, body jsonb[유형별 payload], answer jsonb,
          explanation, evidence jsonb[spans], difficulty, points?, grade, audience,
          verification_status[ai_draft|auto_checked|teacher_verified], quality_flags jsonb,
          generation jsonb{model, run_id, harness_version}, version, created_at, updated_at, deleted_at)

exams(+ title, grade, audience, status[draft|reviewing|ready], settings jsonb, schema_version, deleted_at)
exam_sections(id, exam_id, position, title, instructions)
exam_items(id, exam_id, section_id?, position, question_id, points, passage_group_id?)

question_revisions(id, question_id, version, source[ai|teacher], snapshot jsonb, created_at)
question_reports(id, question_id, reporter_id, reason_code, note, created_at)

generation_jobs(id, owner_id, status[queued|running|succeeded|failed|canceled], request jsonb,
                progress jsonb, result_exam_id?, error_code?, idempotency_key, created_at, finished_at)
usage_ledger(id, user_id, job_id?, kind, model, tokens_in, tokens_out, cost_micro_usd, created_at)
user_quotas(user_id, plan, daily_generation_limit, …)
profiles(user_id, role, display_name, school?)       consents(user_id, doc, version, accepted_at)

# Phase 4
classes · class_members · assignments · exam_snapshots · attempts · attempt_answers · wrong_notes
```

모든 테이블은 RLS 필수. 사용자 쓰기는 `security definer` RPC로만 허용한다.

## 부록 C — 라우트 맵

```
/                       대시보드(최근 시험지, 새로 만들기)
/create                 지문 추가 → 유형·문항 수 → 생성
/jobs/[id]              생성 진행
/exams                  내 시험지
/exams/[id]             검토
/exams/[id]/compose     구성(섹션·배점·순서)
/exams/[id]/print       인쇄 미리보기(= PDF 템플릿)
/library/passages       내 지문
/library/questions      문제은행
/library/references     참고 자료함 (기존 교사 자료함)
/guide                  이용 안내
/login                  로그인
/settings               계정·약관·데이터 내보내기·삭제
/admin/usage            (admin) 사용량
/s/[code]               (Phase 4) 학생 입장·풀이
/classes/[id]           (Phase 4) 학급·과제·결과
```

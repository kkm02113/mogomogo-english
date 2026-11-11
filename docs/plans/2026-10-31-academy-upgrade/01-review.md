# 01. 현재 코드 냉정한 검토 (2026-10-31)

결론부터 쓴다. **지금 코드는 "지문 1개로 학습지 10문항"을 만드는 프로토타입이고, 모의고사·내신 대량 생성 제품의 기반으로 쓰기에는 유형 체계, 조판, 생성 실행 구조가 모두 맞지 않는다.** 보안·저장·검토 게이트는 잘 만들어져 있어서 그대로 살린다.

## 기준선

| 항목 | 결과 | 비고 |
| --- | --- | --- |
| `npx tsc --noEmit` | 통과 | |
| `npm test` | 58개 중 55 통과, 2 건너뜀, 1 실패 | 실패한 `tests/references-extract.test.ts`는 코드 문제가 아니다. 설치된 `node_modules`에 `@napi-rs/canvas`의 macOS(darwin-arm64) 바이너리만 있어서 Linux에서 로드에 실패했다. Linux CI에서는 `npm ci`로 다시 설치하면 해결된다. macOS에서 재확인할 것 |
| `npm run lint`, `npm run build` | 미실행 | W0-A에서 Codex가 실행한다 |
| E2E(Playwright) | 미실행 | `playwright.config.ts`가 없다. README는 macOS Chrome 기준 수동 실행만 안내한다 |

## 지킬 것 (잘 되어 있음)

- 검토 완료와 경고 확인 전에는 출력이 불가능하다 (`lib/exam.ts`의 `canExport`).
- RLS와 `security definer` RPC로 계정 간 접근을 차단한다 (`supabase/migrations/*`).
- 입력 크기·Origin 검사(`lib/http.ts` `readBody`)를 하고, 오류 로그에 본문을 남기지 않는다(`failure`).
- 업로드 파일의 실제 형식을 검사하고 압축 폭탄을 제한한다 (`lib/references/format.ts`).
- 로그아웃 뒤 늦게 도착한 응답을 무시한다 (`app/page.tsx`의 `accountEpoch`).
- 생성 지문이 참고 자료와 12단어 이상 겹치면 거절한다 (`lib/generation/passage-draft.ts` `longOverlap`).

## 결함 목록

심각도: **치명** = 핵심 목표를 막음, **높음** = 품질·비용에 큰 영향, **보통** = 개선 필요.

| ID | 심각도 | 결함 | 근거 | 영향 | 해결 WP |
| --- | --- | --- | --- | --- | --- |
| R1 | 치명 | 문항 유형이 모의고사 유형과 다르다. 6종 중 `bracket`(괄호 치기)·`writing`(주제문 쓰기)은 학습지 유형이고, 목적·심경·주장·함축 의미·제목·도표·안내문·어휘·빈칸·무관한 문장·삽입·요약·장문·지칭이 없다 | `lib/exam.ts:1-8`, `app/api/exams/route.ts:10` zod enum, `lib/generation/handler.ts` 스키마 | "모의고사처럼"이 구조적으로 불가능하다 | W2 |
| R2 | 치명 | PDF가 모의고사 양식이 아니다. ①~⑤를 `(1)~(5)`로 바꾸고, `→`를 `->`로 바꾸고, 1단 조판에 나눔고딕 한 가지 글꼴만 쓴다. 배점, 지문 묶음 안내(`[41~42]`), 각주(`* word: 뜻`), 2단, 정답표가 없다. 머리말과 학년이 하드코딩돼 있다 | `lib/pdf.ts:4`(치환), `:25`(머리말 `고2 영어 · 모고모고`), `:29`(`학년: 2학년`), `:43`(글꼴) | 강사가 받는 결과물이 모의고사처럼 보이지 않는다 | W3 |
| R3 | 높음 | 미리보기와 PDF가 다르다. 미리보기 HTML은 ①을 그리고 PDF는 `(1)`을 그린다. 페이지 나눔도 미리보기에 없다 | `app/page.tsx:51`(미리보기), `lib/pdf.ts:4` | 보고 승인한 것과 다른 결과물이 나온다 | W3 |
| R4 | 치명 | 규모 제한. 한 번에 3/5/10문항, 시험지당 최대 10문항, 지문 1개(`Exam.passage` 단일), 계정당 시험지 30개 | `handler.ts:12`, `app/api/exams/route.ts:17`, `lib/exam.ts:12`, `lib/exam-store.ts:14` | 28문항 모의고사, 150문항 내신 세트를 만들 수 없다 | W2, W5 |
| R5 | 높음 | 생성이 HTTP 요청 하나 안에서 배치를 **순차로** 돈다. 호출당 90초 제한 × 배치 4개 × 시도 2회 + 비평이면 최악 수백 초다. `app/api/generate/route.ts`에는 `maxDuration`도 없다. 진행률·취소·부분 성공 보존·실패 시 한도 환불이 없다 | `handler.ts:39-48`, `provider.ts:70`, `grep maxDuration`이 `passages/draft`에만 있음 | 대량 생성은 이 구조로 불가능하다. Vercel Hobby 함수 최대 300초 | W5 |
| R6 | 높음 | 난이도는 `기본/보통/심화` 라벨을 프롬프트에 넣을 뿐이다. 측정하거나 보정하는 장치가 없다 | `handler.ts:12`, `prompt.ts` | "모의고사와 비슷한 난이도"를 확인할 방법이 없다 | W1, W4 |
| R7 | 높음 | 정답을 가린 독립 풀이 검증이 없다. 비평(`critiqueExam`)은 정답표를 본 상태에서 생성과 같은 모델로 검토한다. 실제 점검에서 어법 정답 오류가 났다 | `quality.ts`, `handler.ts:71`, `docs/research/2026-10-01-flash-lite-live-smoke.md` | 틀린 정답이 강사에게 그대로 간다 | W4 |
| R8 | 높음 | 업로드 추출이 모의고사·학교 시험지 구조를 모른다. 2단 PDF는 경고만 하고 읽는 순서를 고치지 않는다. 문항·지문 경계 없이 8,000자 단위로 자른다. OCR 프롬프트가 **영어만** 받아써서 한국어 지시문·배점·주석이 사라진다. 바이너리 `.hwp`는 지원하지 않는다(`.hwpx`만) | `lib/references/extract.ts:99-111`, `:17`, `lib/references/ocr.ts:16`, `format.ts:31` | 내신 자료와 학교 기출을 올려도 지문 분리·유형 분석이 안 된다 | W6 |
| R9 | 높음 | OpenRouter 요청에 데이터 정책이 없다. `provider` 필드가 없어서 데이터를 수집하는 제공자로 라우팅될 수 있다. 출력 형식도 `json_object`라서 스키마를 모델에 강제하지 못한다 | `provider.ts:69` 요청 본문, `ocr.ts:15` | 학원·학교 자료 유출 위험, 형식 실패와 재시도 비용 | W4 |
| R10 | 보통 | 사용량과 비용을 기록하지 않는다. 응답의 `usage`(토큰·비용)를 버린다. 쿼터가 전체 사용자 합계 1행(일 30회)이다 | `provider.ts`, `supabase/migrations/20261001_03_generation.sql` | 한 강사가 전원의 한도를 소진한다. 원가를 모른다 | W5 |
| R11 | 보통 | OCR·생성·비평·지문 조사가 모두 같은 `OPENROUTER_MODEL`을 쓴다 | `ocr.ts:7`, `generate/route.ts:11` | 작업별로 적합한 모델을 고를 수 없다 | W4, W9 |
| R12 | 보통 | UI 구조. `app/page.tsx`가 30KB짜리 단일 클라이언트 컴포넌트(한 줄 압축)이고 URL 라우팅이 없다. 새로고침하면 검토 중 작업이 사라진다 | `app/page.tsx`, `app/globals.css`(30KB, 한 줄 압축) | 기능을 얹을수록 회귀 위험이 커진다 | W7 |
| R13 | 보통 | UI 가독성. 12~13px 글자가 39곳 쓰인다. 사이드바 표어, `PROTOTYPE 0.1`, 반짝이 아이콘 같은 장식이 있다. 폐기된 옛 사이트 링크가 남아 있다 | `globals.css` font-size 집계, `app/page.tsx:28`, `:48` | 업무 도구로서 산만하고 신뢰감이 떨어진다 | W7 |
| R14 | 보통 | 레거시 잔재. `package.json` 이름 `site-creator-vinext-starter`, Cloudflare·vinext·wrangler·drizzle 의존성, `layout.tsx`의 `codex-preview` 메타데이터 | `package.json`, `app/layout.tsx:8` | 빌드·보안 표면이 불필요하게 넓다 | W0 |
| R15 | 보통 | 학년 2 고정 | `supabase/migrations/20261001_04_hardening.sql:44`(`grade=2`), `lib/pdf.ts:29` | 고1·고3 대비로 확장할 수 없다 | W2 |
| R16 | 보통 | 50문항 시연 자료가 앱 밖 Python 스크립트로 만들어졌고, 선택지가 A~E다 | `scripts/build-photo-demo.py`, `docs/photo-demo-50.md` | 강사에게 보여 준 결과물을 앱이 재현하지 못한다 | W3 |
| R17 | 보통 | CI가 없다(`.github` 없음). 마이그레이션은 SQL Editor에서 수동 실행한다 | `docs/deployment-vercel.md` | 회귀를 자동으로 못 잡는다 | W0 |

## 이 검토가 확인하지 못한 것

- `npm run lint`, `npm run build`, Playwright E2E 결과.
- `lib/exam.ts`의 `parseQuestions` 외 모든 문항 경로의 실제 AI 출력 품질(키 연결 상태의 측정이 없다).
- 운영 Supabase의 실제 스키마가 저장소 마이그레이션과 같은지.
- `components/reference-library.tsx`, `lib/references/store.ts`, `workflow.ts`의 세부 동작.

W0-A에서 Codex가 위 항목을 확인하고, 이 표와 다른 점을 보고서로 남긴다.

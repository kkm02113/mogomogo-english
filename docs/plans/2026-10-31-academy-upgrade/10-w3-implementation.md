# W3 Typst WASM Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 검토 완료 시험지를 LayoutProfile 기반 학생용·빠른 정답표·교사용 PDF로 출력하고 같은 바이트를 미리보기·다운로드한다.
**Architecture:** 서버 POST /api/render → 검증·canExport → 순수 문서 표현 → 고정 Typst 템플릿 + 가상 JSON → 요청별 WASM worker. PDF.js는 반환 PDF를 페이지 canvas로 표시하며 다운로드는 보관한 동일 바이트를 쓴다. 원문은 저장/로그/외부 전송하지 않는다.
**Tech Stack:** Next16/React19, zod, typst.ts/web-compiler 0.7.0, 기존 pdfjs-dist, Node worker_threads.
**Spec:** 02 §4, 06 W3, 08 §2, docs/decisions/render-engine.md. 사용자가 D 선택·PR6 병합·구현 PR 작성을 승인했고 검수 허용 오차 ±1pt를 확정했다.

## Global Constraints

- Vercel 중지, 배포/운영 환경 변수/운영 SQL/실제 모델 호출 없음. 기존 연결 worktree, 최신 main d30bc70 기준.
- .env*를 읽거나 출력하지 않는다. 기출 원문/이미지/글꼴은 복사하지 않는다. 합성 문항만 테스트한다.
- canExport를 클라이언트와 서버에서 모두 검사한다. 로그아웃/닫기 후 응답·canvas·URL이 화면이나 다운로드를 되살리지 않는다.
- LayoutProfile은 08 §2 전체 필드를 지원한다. 치수는 프로필에 모은다. 추가 인쇄 치수는 기본값을 가진 확장 필드로 명시한다.
- A4 기본, JIS B4(257×364mm) 선택. 본문 serif는 OFL NanumMyeongjo, sans는 NanumGothic, 기호는 Noto Sans Symbols. 라이선스 동봉.
- W1의 인쇄 배율·역할 미측정은 미측정으로 남긴다. 원본의 큰 용지 크기/여백과 A4 수치를 동일하다고 주장하지 않는다. 직접 비교 가능한 글자/선 두께·줄 간격은 ±1pt.
- 새 패키지는 D 선택에 필요한 typst.ts/web-compiler 0.7.0 두 개만 직접 추가한다(선택 승인 범위와 사유를 PR에 명시).
- 신규 파일 250줄 이하 지향, 포맷 적용. 생성/DB 구조 변경 없음. PDF 텍스트를 Typst 코드로 보간하거나 eval하지 않는다.

## Review Focus

1. 구조가 다른 grouped question override를 누락하거나 지문/번호 순서를 바꾸지 않는다 → document test.
2. student PDF/worker 문서에 정답·해설·근거가 섞이지 않는다 → document + actual PDF test.
3. 긴 한글/URL/서술형/장문 그룹이 여백을 넘거나 발문만 남지 않는다 → geometry fixture + visual QA.
4. 취소·로그아웃·탭/용지 전환 후 예전 PDF가 표시/다운로드되지 않는다 → browser delayed response tests.
5. worker 실패/취소/시간 초과가 worker와 슬롯을 정리하며 문항 본문을 로그에 남기지 않는다 → server worker/API tests.

## Task 1: LayoutProfile + 문서 계약

**Files:** lib/render/profile.ts, defaults.ts, document.ts, segments.ts, types.ts, tests/render-document.test.ts, tests/render-profile.test.ts, 합성 fixtures.
**Consumes:** ExamV2, effectiveSegments, registry TypeId.
**Produces:**
- layoutProfileSchema, type LayoutProfile; defaultLayoutProfile(settings, family='mock'): LayoutProfile. type.body.leading는 절대 기준선 간격(pt).
- type RenderVariant = 'student' | 'answer-key' | 'teacher'.
- prepareRenderDocument(exam: ExamV2, variant: RenderVariant, profile: LayoutProfile): RenderDocument.
- RenderDocument: { title, headerValues:{academyName,grade,subject,round,title}, blocks: RenderBlock[], answers:{number:number,answer:string}[] }.
- RenderBlock: {id:string, group:boolean, paragraphs:RenderParagraph[]}.
- RenderParagraph: {role:'stem'|'body'|'given'|'summary'|'part'|'choice'|'gloss'|'answer'|'group'|'title'|'teacher', runs:RenderRun[], number?:number, points?:number}; RenderRun: {text:string, underline?:boolean, blank?:boolean, bold?:boolean}.

- [x] RED: 08의 전체 필드, 잘못된 치수·알 수 없는 자리표시·기관 브랜드 거절, A4/B4·1/2단 기본값·학습지 선택·설정 보존.
- [x] RED: native 20종+legacy 6종, 같은 공유 본문 1회 출력, 다른 override/given/parts 보존, 지시문 실행 없음, 학생용 정답 제외, 교사용 근거/각주, settings 번호 유지.
- [x] Implement pure validated profile/defaults and document representation. No engine/UI imports.
- [x] GREEN: node --experimental-strip-types --test tests/render-profile.test.ts tests/render-document.test.ts. Commit.

## Task 2: 요청별 Typst worker + 템플릿 + API

**Files:** lib/render/server.ts, typst-worker.mjs, template/*.typ, handler.ts, app/api/render/route.ts, tests/render-pdf.test.ts, tests/render-handler.test.ts. Config/assets/SDK controlled by root.
**Consumes:** Task1 exports. Renderer input includes full typed profile.
**Produces:** renderExamPdf(exam:unknown,variant:RenderVariant,profile?:LayoutProfile,signal?:AbortSignal): Promise<Uint8Array>. createRenderHandler({authenticate,render}) returns POST(Request).

- [x] RED: unreviewed/unacknowledged export rejected before worker; 3 outputs parse as PDF; A4/B4 dimensions; circled marks/한영/boxes/underline/blank; no injection; concurrent distinct inputs don't leak.
- [x] RED: handler enforces readBody Origin/type/size/zod; guests only sample, private requires auth; no-store PDF response; abort/failure safe; errors via failure().
- [x] Implement fixed Typst source + shadow JSON. Only trusted template is code. All profile dimensions and header/footer templates read from JSON, whitelist placeholders.
- [x] Request별 isolated worker: local fixed font+WASM assets, no network loaders; bounded concurrent2, no queue, 20s timeout/abort terminates worker and releases slot. Generic diagnostics only. PDF output cap10MB. Worker never persists input.
- [x] Templates honor all08fields: header/footer/student box/body/stem/number/gap/keepGroup/choices/points/gloss/given/summary/confidence/source accepted. Keep ordinary questions; oversized block continues with label, stem+first content retained, groups kept if they fit. Answer key fits 60 native choices on one page; long free-response answers may continue safely.
- [x] GREEN: actual WASM tests and handler tests. Commit only owned files.

## Task 3: 동일 PDF 미리보기·다운로드 + UI

**Files:** components/print-preview-dialog.tsx, pdf-pages.tsx, print-options.tsx, lib/render/client.ts, app/page.tsx, app/globals.css, tests/render-preview.spec.ts. Delete obsolete lib/pdf.ts and replace its old test in root coordination.
**Consumes:** Task1 profile/defaults/types, POST /api/render body {exam:canonicalExamV2,variant,profile}, returns application/pdf binary or JSON error.
**Produces:** PrintPreviewDialog({exam:Exam,onOpenChange:(open:boolean)=>void,getAccountEpoch:()=>number}), mounted only when exam&&preview; renders open dialog.

- [x] RED E2E: phone no overflow; student/key/teacher tabs; preview pages actual PDF; download bytes exactly equal response; switch/paper changes invalidate old result; close/logout delayed responses discarded.
- [x] Print options: academyName/grade/round via settings, paperA4/B4, columns1/2, familymock/worksheet, showPoints + student fields via profile. Local printing changes do not save DB/generation data.
- [x] Fetch with AbortController; guard active+account epoch. Clear old PDF immediately on input changes; disable download until current preview pages ready. Blob URLs revoked, PDF.js tasks/documents destroyed on cleanup. PDF.js receives copy so download bytes remain attached.
- [x] Load existing pdfjs browser worker with bundled package URL, no remote CDN/new dep. Allpagecanvas fit390px, Korean status/error/retry, controls44px/16px.
- [x] Remove HTML article preview and old browser pdf-lib download function; preserve existing review/logout behavior and test labels.
- [x] GREEN E2E against actual local API and delayed response cases; tsc/lint. Root coordinates .next exclusive runs. Commit owned files.

## Task 4: Artifact QA, bundle evidence, report/handoff, implementation PR

**Files:** scripts/verify-render-bundle.mjs, scripts/render-qa.mjs, tests/render snapshots/fixtures, docs/reports/w3-render-implementation-2026-11-12.md, handoff, QA.md, next.config.ts, package.json/lock, .github/workflows/ci.yml.
**Consumes:** completed Task1–3 + full three templates.

- [x] Before first PDF generation run PDF artifact marker once. Generate synthetic full20type fixture/student/key/teacher,5shared,oversizedworksheet and60questions; no copyrighted content.
- [x] Allpage PNG visual QA; semantic snapshots pernative20/legacy; extractedtext circles/brands/answers; geometry margins/columns/size/leading/marks; compare every W1 row numerically or explicit unmeasured/notcomparable.
- [x] Next production trace includes worker/templates/fonts/WASM/JS packages; measure uncompressed traced bytes and verify <250MB. Node22/Linux CI actual WASM output tests; never deploy.
- [x] lint/tsc/unit/build/format/E2E pass; regression suites and fresh readonly final review, fix real blockers with RED→GREEN.
- [x] Record D selection, PR6 merge SHA, tolerance approval, exact dependency rationale/license, checks, caps, remaining W1 physical unknowns, captures, next WP. Implementation PR stays open, no merge authorization.

검증 완료(2026-11-12): 단위205통과/2DB건너뜀, 생산 E2E27통과, 합성33PDF47쪽. 독립 검토의 머리말 겹침·개행·넓은 짧은 정답3건은 실제PDF RED→GREEN과 재검토로 수정 확인했다. 구현 PR과 CI 최신 상태는 docs/handoffs/2026-11-12-w3-typst-renderer.md를 따른다.

# W4 생성 파이프라인 v2 구현 계획

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development to implement this plan task by task. Steps use checkbox syntax for tracking.

**Goal:** 최신 main `fed8267`에서 W4를 구현하고 Mock만으로 검증한 구현 PR을 만든다.
**Architecture:** 중앙 LLM 전송부 → 청사진 기반 문항 단위 생성 → 독립 풀이 3회 → 실패 단위 재생성 → 결정적 후처리 → v2 시험지. 기존 API 입력·응답은 어댑터로 보존한다.
**Tech stack:** 기존 TypeScript, zod, node:test. 새 의존성 없음.
**Spec:** `00-README.md`, `06-work-packages.md` W4, `07-codex-prompts.md` W4, `05-openrouter-agent.md` §2·5, `02-mock-exam-spec.md` §2·5, rev1 독립 검증 설계.

## Global Constraints

- Vercel은 중지 상태로 둔다. 배포·운영 환경 변경·SQL·실제 모델 호출 금지. `.env*`를 읽거나 출력하지 않는다.
- 기본 실행은 Mock이다. 키가 존재한다는 이유로 실제 호출하지 않는다. 실제 전송은 명시적 실행 옵션이 있어야 한다. 모든 OpenRouter HTTP는 `lib/llm/client.ts`에만 있다.
- 모델 입력·출력은 불신한다. zod 구조 검증과 서버 소유 id/type/points/number/reviewed=false를 적용한다. 경고 acknowledgedAt=null. 모델은 DB 쓰기·정답 확정·검토 완료·출력을 하지 않는다.
- 솔버 입력은 질문 본문·발문·보기만 허용한다. 정답·해설·근거·기존 판정은 포함하지 않는다. 문항 하나마다 독립 3회. 생성과 다른 계열의 실제 모델을 확인할 수 없으면 review.
- 파싱·풀이 오류는 문항 review이며 전체 요청 실패가 아니다. 3표 pass/fail/review 판정은 rev1 표 그대로. 실패한 생성 단위만 기본 1회 재생성(최대 2회 설정), 남은 실패는 review로 보존한다.
- 취소 후 새 작업을 시작하지 않는다. 동시성 기본 6, 기본 호출 상한 문항 수×10(생성1+풀이3+비평1을 최초·재생성 각1회). 예산 초과는 남은 문항 review. 지연·부분 실패·전체 실패·취소를 Mock 검증한다.
- UI·PDF·마이그레이션 변경 없음. 기존 6유형·3/5/10 요청 호환 유지. 새 v2 입력은 schemaVersion=2로 구분한다. W2b 도표·안내문은 구현하지 않는다. 28문항 Mock은 지원 유형으로 구성한 테스트이며 공식 28문항 완성 증명이 아니다.
- 지문·문항 본문은 로그/이벤트 진단에 넣지 않는다. 진행 이벤트 question/done의 업무 데이터와 usage/진단 메타데이터를 구분한다. 토큰/비용 미제공은 null, Mock의 알려진 비용만 0.
- 테스트는 합성 자료만 쓴다. 모든 PR은 lint/type/unit/build/format/E2E 및 render-bundle 검증 결과와 수용 기준·열린 질문을 기록한다.

## Shared interfaces

Task 1 publishes `requestCompletion(input, options)` and exported types in `lib/llm`. Input: role(generate|verify|ocr|parse|judge), optional model override, messages, strict response schema, optional signal/temperature/maxTokens/tools. Options retain key/fetchImpl injection, require explicit allowNetwork for native fetch, allow injected synthetic fetch without real network. Result: text, actual model (null if absent), annotations, usage {promptTokens,completionTokens,totalTokens,costUsd}, nullable if unavailable.

Task 2 publishes `lib/contracts/generation.ts` for all later consumers:
- GenerationRequest: requestId UUID, title, difficulty, canonical settings/passages, slots (1..60) with id/typeId/legacyType?/passageId/number/points/groupId?/groupInstruction?.
- GenerationBackend: draft({request,slots,attempt,avoidChoices}, {signal}) and solve({requestId,questionId,typeId,legacyType?,stem,body,choices,attempt}, {signal}), each returns {value:unknown,model:string|null,usage}. Solver DTO is allowlisted and excludes answers. requestId scopes Mock state across concurrent requests; transport prompts need not include it. Critique has a separate candidate-bearing DTO.
- Draft returns canonical QuestionV2[] (unknown until validated); choice solve returns {kind:'choice',chosen,validOptions}; brackets solve returns {kind:'brackets',text} for token-span normalization.
- GenerationEvent discriminants progress/question/flag/usage/done/error. Usage/trace contains metadata only. QuestionGenerator.generate(request,{signal}) is AsyncIterable. regenerate is a unit-level operation; its exact type is exported before Task 4.
- MockBackend exposes delay/partial failure/all failure/malformed vote/disagreement/cancel scenarios and synthetic canonical structures. MockGenerator in Task 4 wraps the same production pipeline and this backend.

### Task 1: Central client and provider/OCR migration

**Files:** `lib/llm/**`, `lib/generation/provider.ts`, `lib/references/ocr.ts`, focused tests (existing and new).

- [x] Read relevant spec and current provider/OCR/tests. Write focused tests first, record expected RED.
- [x] Implement strict JSON schema, provider data_collection=deny, require_parameters=true, max_price configurable ceilings (default prompt=1/completion=4 USD per million tokens, guards not price quotes); role vars LLM_MODEL_GENERATE/VERIFY/OCR/PARSE/JUDGE, fallback OPENROUTER_MODEL only.
- [x] Preserve provider research/generation/quota and OCR public interfaces, cancellation/timeouts/typed safe errors, actual model and nullable usage. Use a text JSON wrapper where existing API returns a string. Never expose provider error bodies or key values.
- [x] Fake-fetch tests cover request settings, refusal without opt-in, role fallback, actual model/usage, bad JSON/status/timeout/cancel, and existing OCR/provider behavior. No real HTTP.
- [x] Focused tests, type check and full unit suite once; format owned files, self-review, commit only owned files. Report exact signatures for consumers.

### Task 2: Contracts, blueprint units and Mock backend

**Files:** `lib/contracts/**`, `lib/generation/blueprint.ts`, `lib/generation/mock/**`, focused tests.

- [x] Write contract/blueprint/Mock tests first. Export shared interfaces above and notify controller early.
- [x] Validate references, unique slots, supported type IDs, max60, group units/shared passages; reject unknown W2b types explicitly. Generation one question per call except shared-passage group unit. No silently omitted slots.
- [x] Implement synthetic registry-valid fixtures for all supported native and legacy types without importing tests from production. Server-side IDs/review status; private Mock answer map used for solver simulation only, not leaked in DTO.
- [x] Mock backend supports deterministic pass/disagreement/malformed/delay/partial/all failures and AbortSignal, reports distinct draft/solver model families and known zero usage/cost.
- [x] Focused tests, type and full unit once, format, self-review, owned-file commit and report.

### Task 3: Independent verification and deterministic postprocessing

**Files:** `lib/generation/verify/**`, `lib/generation/postprocess/**`, focused tests. Consumes Task 2 contract; no orchestrator yet.

- [x] TDD rev1 eight cases: K=3; 333 singleton pass; 333 with one V{3,5} review; 331 review; 111 excluding3 fail; 113 excluding3 fail; 113 with V{1,3} review; 124 review; null vote review. Null/malformed takes precedence over fail. Do not accept chosen absent from validOptions.
- [x] Solver prompt payload whitelist; independent calls and type-safe choice permutation/mapping; grammar bracket normalization token spans [start,end), sentence intact, any disagreement review. Writing word count rule and critique compatibility.
- [x] Distribution balances numeric answers within one when feasible, preserves question semantics/structured markers, remaps answer and verification votes/references consistently. Unsafe transformation stays fixed with review warning. Do not replace arbitrary dates/numbers or alter evidence offsets.
- [x] Detect normalized evidence overlap (including containment), apply existing numeric difficulty/calibration ranges and preserve unknown vocabulary metric as null; quality findings unacknowledged, reviewed remains false. No educational-correctness claim from metric ranges.
- [x] Tests type-aware transformations, evidence/difficulty boundaries, solver failure/model-family unknown/samefamily, no answer leakage. Focused/type/full unit once, format, self-review, commit/report exported APIs.

### Task 4: Orchestration, real adapter and compatible API

**Files:** `lib/generation` pipeline/backend/handler adapters, `app/api/generate/route.ts` wiring only, tests. May adjust earlier interfaces if needed, document changes and cover regression.

- [x] TDD shared pipeline for MockGenerator and explicit live backend. Registry promptFragment + strict schema. Validate draft and override server-owned fields; independent solver/critique errors degrade review. Preserve independent rule evidence checks.
- [x] Bounded concurrency/call budget/AbortSignal, no unhandled work after cancel; item/unit repair only failed units, passed choices supplied as avoidance context. Partial/allfailure/progress events and aggregate v2 schema validity. No invented successful items.
- [x] API readBody/zod/auth/context/quota behavior retained. Legacy request/response adapter + explicit v2 blueprint input. Mock default, keys never trigger live automatically. LLM critique compatibility handled without weakening warnings.
- [x] Role environment variables take priority in legacy provider wrappers too; an old route passing OPENROUTER_MODEL must not accidentally override a configured LLM_MODEL_GENERATE/PARSE. Explicit new backend model overrides remain available for evaluation. Existing UI aiReady gate is documented; no product UI redesign.
- [x] Integration tests 28 supported-type blueprint through actual pipeline, grouped unit, up to60, failures, cancel, budget, one-unit repair, three solves, safe usage trace, both request shapes/auth/quota. canExport remains blocked until human review+ack.
- [x] Focused tests/type/fullunit once, format, self-review and commit/report.

### Task 5: QA evidence, handoff and PR

**Files:** `scripts/qa` Mock-only report if useful, `docs/reports` W4 report and existing handoff, tests only for necessary QA harness; no product UI.

- [x] Run repository checks sequentially where `.next`/test-results race: lint, type, fullunit, build with synthetic env, format, E2E, render-bundle. Count real calls=0 via injected throwing transport in integration tests.
- [x] Capture actual Mock QA results and GitHub checks via browser; Vercel read only if available. Do not claim current dashboard state if login prevents it. Capture/progress evidence paths outside repository.
- [x] Update handoff with base/branch/tests/limits/next W7 or W5 decision order, no fabricated model cost/accuracy or deployment verification.
- [x] Whole-branch review, address material findings, verify impacted checks, push feature branch and create W4 PR with W4 acceptance/check results/open questions. User explicitly authorized push/PR, not merge or deploy.

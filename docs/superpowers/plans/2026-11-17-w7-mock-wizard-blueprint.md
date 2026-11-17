# W7 mock wizard and blueprint implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this approved W7 specification inline, with one fresh whole-branch review at the end.

**Goal:** 모의고사 만들기를 지문 준비 → 18~45번 구성표 → 확인·모의 생성의 세 화면으로 나눈다.

**Architecture:** 기존 Account/Workspace provider와 계정별 sessionStorage를 확장해 여러 지문·연결·배점·단계를 복원한다. 기존 v2 생성 계약으로 요청하고 동일 Mock pipeline·검토·출력 경로를 쓴다. 서버 API 응답·생성·조판 로직은 변경하지 않는다.

**Tech Stack:** 기존 Next16/React19/zod/CSS/Playwright/Node22. 새 의존성 없음.

**Spec:** 우선 계획 `docs/plans/2026-10-31-academy-upgrade/04-ui-spec.md` §5.1·7·8.2, `02-mock-exam-spec.md` §1·2, `07-codex-prompts.md` W7. 사용자 요청은 기존 명세의 이 단계 실행이다.

## Global constraints and implementation decisions

- 기준 main `e70ae8e1fbd25bf948b18a579f458df746137150`, 브랜치 `codex/w7-mock-wizard-blueprint`.
- Vercel 중지, 배포/운영 환경 변수/운영 SQL/실제 모델 호출 금지. API·pipeline·렌더러·의존성 변경 없음.
- 현재 레지스트리에 없는 25·27·28번은 28행 구성표에 지원 예정으로 표시·잠금. 독해 전체 프리셋은 지원 25/28문항·57점, 고난도는 빈칸/순서/삽입 8문항·20점이다. W2b를 이번에 확장하지 않는다.
- 단계 URL은 `/mock/new?step=passages|blueprint|confirm`. 기본 첫 단계는 기존 `/mock/new`도 허용한다. 직접 후속 URL에 들어가면 필요한 이전 단계로 돌린다.
- 지문은 최대28개·각12000자·50단어 이상. 500단어 초과는 편집 안내만 표시하며 난이도 실측 기준으로 주장하지 않는다.
- 구성표에서 번호별 선택·지문·2/3점, 전체/고난도/직접 선택 프리셋, 장문41~42·43~45의 지문 연결을 함께 갱신한다. 지문 삭제는 관련 연결을 비워 재선택시킨다.
- 18~45번 유지 또는 선택 문항을1번부터 연속 번호로 출력한다. 확인 화면은 선택수·총점·지문 연결·난이도·A4/B4 2단을 보여 준다. 가져온 양식 선택은 W11 전까지 제공하지 않는다.
- 현재 서버는 Mock 기본이다. 확인 화면에서 합성 예시 문항임과 비용0·실제 생성 비용/시간 미측정을 알린다. 인증/할당량 보호는 유지하고 키 유무로 Mock 요청을 막지 않는다.
- 기존 출처 표시를 유지하기 위해 공식 출처 최대4개를 client exam view에 보존한다. 초과는 명시적 오류이며 조용히 버리지 않는다. 원문은 URL/로그/문서에 넣지 않는다.
- 기존 v1 저장/로그인 handoff를 읽고 새 mock 초안이 손상된 경우 해당 초안만 기본값으로 복구한다. 계정 변경/로그아웃/늦은 응답·canExport를 유지한다.
- 활성 화면 주 동작1개·모바일 하단25%/폭90%/높이48px·조작44px·390px 가로 넘침 없음.

## Review focus

1. 여러 지문 편집/삭제/이동과 업로드·조사 늦은 응답이 잘못된 지문을 덮지 않는다.
2. 새로고침·뒤로가기·모드 이동·guest 로그인 handoff와 계정 변경에서 구성/지문을 잃거나 다른 계정에 복원하지 않는다.
3. 부분 장문 묶음·지문 삭제·미지원 유형·빈 선택·손상 저장·200000바이트 초과 요청이 조용히 다른 시험지를 만들지 않는다.
4. 생성 중 중복 클릭/로그아웃/부분 실패/네트워크 실패가 출력 잠금을 우회하거나 입력을 지우지 않는다.
5. 390px 구성표와 마지막 확인 화면의 고정 주 동작·팝업·모바일 탭이 입력/버튼을 가리지 않는다.

## Task1 — Draft model and canonical request

**Files:** new `lib/mock-exam/{catalog,draft,request}.ts`, new `tests/mock-wizard.test.ts`.
**Interfaces:** `createMockDraft()`, `mockDraftSchema`, `updateRowPassage(draft,number,passageId)`, `applyPreset(draft,preset)`, `removePassage(draft,id)`, `validatePassages(draft)`, `validateBlueprint(draft)`, `buildMockRequest(draft,title,difficulty,requestId?)` → canonical schemaVersion2 request.

- [x] Node22 baseline284pass/2DBskip; isolated branch from latestmain.
- [x] Write and run wizard E2E against existing build; expect missing next-step button failure.
- [x] Write model assertions for 28rows/25supported/57points, hard8/20points, groups, deletes, missing/short/large bodies and source limits; see failure before implementation.
- [x] Implement catalog, strict persisted state, preset/group assignment and canonical payload helpers. Confirm API parser/buildGenerationUnits and real MockGenerator accept the whole/partial configurations without real calls.
- [x] Commit model and tests after checks pass.

## Task2 — Three-step UI and private state

**Files:** new `components/workspace/mock/{use-mock-draft,passage-list,blueprint-screen,confirm-screen}.tsx/ts`, modify `use-workspace-draft`, `draft-storage`, `use-exam-actions`, `create-screen`, `passage-section`, `home-screen`, route page; new CSS and wizard E2E.
**Interfaces:** mock draft is authoritative for active passage/text/source fields, exposed through existing passage setters. Optional `form.mock` preserves old storage shape. Action `generateMock()` builds/validates v2 input, retains source metadata and handles partial results with existing epoch checks.

- [x] Implement schema restoration/login handoff and stable setters; test legacy/signed/guest/private reset.
- [x] Implement URL steps, focus/scroll, edit passages with upload/research keyed by active passage, and next/back actions with validation.
- [x] Implement accessible responsive blueprint rows/presets/group links and confirmation/output settings/Mock disclosure.
- [x] Replace obsolete flat create components; migrate existing E2E through the new steps while preserving the behaviors under test.
- [x] Test URL/direct entry, history/reload, multiple passages, invalid/group data, sources, request payload, partial/failure/retry, logout/account switches and the existing review/export gate.
- [x] Check 390×844 and1366×768 all three steps against existing visual helper; capture actual Chrome UI.
- [x] Commit UI after relevant checks pass.

## Task3 — Verification and PR

- [x] Run Node22 lint/type/unit/build/format/render-bundle/full E2E with synthetic auth and Mock only.
- [x] Fresh whole-branch review, grade findings and fix important defects RED→GREEN with appropriate rechecks.
- [x] Update implementation report/handoff and previous handoff pointer, with unsupported3 rows/unmeasured estimates and remaining W7 scope explicit.
- [x] Commit/push new branch, create/attach W7 PR with acceptance checklist/commands/results/open questions. Do not merge.
- [최종 원격 확인 결과](https://github.com/kkm02113/mogomogo-english/pull/11): 마지막 문서 push 뒤의 CI·Vercel 차단·캡처·clean 상태는 PR 본문에 기록한다.

# W7 review and print UI implementation plan

> **For agentic workers:** Use superpowers:executing-plans inline, task by task, with one fresh whole-branch review at the end. Existing approved academy UI specification and the user's remaining-W7 execution request are the authority.

**Goal:** 검토 PC2단/휴대폰 한 문항, 필터·키보드·일괄 작업, 출력 화면과 150문항 UI 반응 측정을 완성한다.

**Architecture:** 기존 Workspace/Account provider와 계정별 sessionStorage에 검토·출력 UI 상태를 더한다. 순수 검토 모델과 현재 한 문항만 마운트하는 workbench를 분리한다. 기존 `/api/generate`의 canonical Mock 요청을 재생성에 재사용하고, 출력은 기존 canExport + requestExamPdf/PdfPages 경로를 그대로 쓴다.

**Tech Stack:** 기존 Next16/React19/zod/CSS/Playwright/Node22/내장 webpack·TypeScript. 의존성 추가 없음.

**Spec:** `docs/plans/2026-10-31-academy-upgrade/04-ui-spec.md` §5.4·5.5·7·8.2·9, `06-work-packages.md` W7, `07-codex-prompts.md` W7, `AGENTS.md`.

## Global constraints and decisions

- 시작 main `345605da9d6c4d95f49b8218f61208841cf5b098`, 브랜치 `codex/w7-review-print-ui`. 기존 isolated worktree 재사용.
- Vercel 중지. 배포/운영 환경 변수/운영SQL/실제 모델 호출 금지. API 응답·생성·조판 로직·기존 마이그레이션 변경 없음.
- 기존04 명세에 대한 직접 실행 요청으로 진행한다. 별도 설계 승인 루프나 새 도구/플랫폼을 추가하지 않는다.
- PDF API는 모든 검토/경고 확인 뒤에만 허용한다. 검토 중 왼쪽은 본문·근거 보기이며 PDF 미리보기라고 표시하지 않는다. 실제 PDF는 완료 후 출력 화면에서 같은 renderer로 표시한다.
- 계약은 최대60문항이다. 150문항은 실제 workbench를 합성 데이터로 구동하는 별도 브라우저 성능 측정이며150문항 저장/출력을 주장하지 않는다. 그 확장은 W6다.
- 다시 만들기는 기존 canonical Mock 생성 API를 사용한다. 장문 묶음은 함께 요청하고 전부 성공한 경우만 원자적으로 바꾼다. 기존 경고를 조용히 없애지 않고 재생성 대상은 미검토·경고 미확인으로 되돌린다.
- 데이터 변경은 사람이 버튼/명시적 키보드로만 한다. 입력 중 단축키·누른 채 반복·수정 뒤 늦은 응답·계정 변경을 방어한다.
- 자동 저장은2초 지연의 계정별 브라우저 초안이다. pagehide에서 안전하게 flush하고 로그아웃 epoch가 바뀐 초안을 다시 쓰지 않는다. 서버 저장은 기존 명시적 저장 버튼이다.
- 출력 설정은 이번 계정/시험지의 브라우저 초안으로 복원하며 canonical 시험지 설정/서버 저장을 몰래 바꾸지 않는다. DOCX(W8)·가져온 양식(W11)·문제은행은 준비 중으로 표시한다.
- 본문16px/보조14px/조작44px, 활성 주 동작1개, 휴대폰 주 동작48px·너비90%·하단25%, 390px 넘침 없음.

## Review focus

1. 필터에서 제외되는 검토 완료 문항도 경고 확인까지 현재 화면에 남고 이동·삭제 후 올바른 문항을 고른다.
2. 문항 편집·재생성·삭제가 canonical 그래프/장문 묶음·검증 참조를 깨뜨리거나 기존 누락 경고와 출력 잠금을 지우지 않는다.
3. 키보드는 입력/조합/다이얼로그/반복 키에서 작동하지 않으며 경고 확인이나 출력·삭제를 자동 실행하지 않는다.
4. 저장 지연·pagehide·로그아웃 실패/성공·guest 로그인·시험지 이동·재생성 늦은 응답에서도 계정 간 데이터가 섞이지 않는다.
5. 출력 설정/종류/배율/URL 변경·실패·로그아웃 후 오래된 PDF canvas/다운로드가 살아나지 않고 모바일 입력과 주 동작이 가리지 않는다.

## Task 1 — Pure review model and safe mutations

**Files:** new `lib/review/{model,mutations,regeneration,state}.ts`, new `tests/review-model.test.ts`.
**Interfaces:** `ReviewPrefs`(activeId/status/type/passageId/modifiedIds/selectedIds/editing), `filterQuestions(exam,prefs)`, `reviewStats(exam)`, `nextQuestionId(exam,ids,currentId,direction)`, `eligibleReviewIds(exam,ids)`, `deleteQuestions(exam,ids)`, `buildRegenerationRequest(exam,ids)`, `mergeRegeneration(exam,result,ids)`, `workspaceUiSchema`(review/print records).

- [x] RED: tests for status/type/passage/modified filters, counts/distribution, safe bulk review, current-after-filter movement, deleting partial/full groups and warning/verification references, last-question rejection.
- [x] RED: tests for regeneration group expansion and existing API parser; reject missing/foreign/partial replacements; preserve IDs/settings/unaffected questions and old warnings while resetting affected review/acks.
- [x] Implement helpers without changing API/domain schemas. Parse through existing canonical validators at supported boundaries; preserve editable drafts for ordinary selection/deletion.
- [x] GREEN: Node22 focused tests and full `npm test`; commit pure helpers/tests.

## Task 2 — Review workbench, persistence and actions

**Files:** new `components/workspace/review/` focused components/hooks, rewrite `review-screen.tsx`/`question-card.tsx`, modify `draft-storage.ts`/`use-workspace-draft.ts`/`use-exam-actions.ts`; new review CSS and E2E.
**Interfaces:** model helpers fromTask1; optional `ui` in account snapshot/login form; `useWorkspaceStorage(snapshot,accountEpoch)` → storage status, flush onpagehide; stable per-exam `setReviewPrefs`/`setPrintPrefs`; one-question workbench receives plain props/callbacks and no router/provider dependence so benchmark can exercise the real component.

- [x] RED E2E: PC reading/edit panes together, phone one question, answer cards/evidence highlighting/not-found state, per-question warnings/verification, editing re-locks review/acks.
- [x] Implement filter controls/status counts/distribution, question selector/previous/next, active item pinned after completion until explicit movement/filter change; safe empty state and selected-ID pruning.
- [x] Implement J/K navigation, E focus editor, Space markreviewed only, R explicit Mock regeneration; ignore editable targets/composition/repeat/dialog. Main action progresses review→warning wait→next→output, never auto-acknowledges warnings.
- [x] Add confirmation for safe bulk review and selected deletion/bulk regeneration; copy; unsupported problem-bank state. Reuse API with auth/quota and account/lifecycle/base-exam guards; do not overwrite edits or unrelated exam onlate response.
- [x] Add2s local persistence/status plus pagehide flush, optional UI state recovery, login transfer and logout cancellation. Existing owner checks remain.
- [x] GREEN E2E: filters/history/reload/two-exam/guestlogin/account changes, stale regeneration/partial/error/manualretry and print gate. Adapt existing tests only to new navigation/explicit confirmation while preserving assertions.
- [x] Commit after focused checks pass.

## Task 3 — Dedicated output screen

**Files:** new `components/print/` screen/PDF lifecycle hook, refactor existing print options, modify `exam-route.tsx`/`workspace-dialogs.tsx` and print CSS; new/migrated output E2E.
**Interfaces:** Task2 per-exam print prefs; existing `requestExamPdf()`/`PdfPages` and unchanged `RenderVariant`/`LayoutProfile`/canExport.

- [x] RED: direct locked print URL fetches noPDF, return keepsreviewstate; authorized output restoresoptions/variant acrossclose/reload while canonical/save payload stays unchanged.
- [x] Replace overlay-only output with a screen at existing `/exams/[id]/print`: actualPDF + controls for3variants, built-in layouts, academy/round/A4/B4/columns/student fields, zoom, disabled DOCX/importedtemplate labels.
- [x] Extract and retain request abort/key/epoch/objectURL/download-byte/ready guards. Invalid settings give actionable local errors; retries retaininputs. Every setting/variant/zoom change invalidates stale readiness immediately.
- [x] GREEN: existing realPDF bytes/canvas/download/retry/logout/close tests and390/1366 geometry after adapting screen scope; commit.

## Task 4 — Performance, verification and PR

**Files:** benchmark entry under `tests/fixtures/`, standalone measurement script/loader using existing webpack+TypeScript, report/handoff.

- [x] Bundle the real provider-free workbench into an ignored standalone browser harness with150 original synthetic questions and actual production CSS. Measure browser input event→committed/painted state for filter and question movement; record repeats/p50/p95/max and200ms target honestly. No production benchmark route, API expansion or real models.
- [x] Verify viewport390×844/1366×768 and capture actual Chrome screens using synthetic state. Keep raw materials/outputs Git excluded.
- [x] Run lint/type/unit/build/format/render-bundle/full E2E onNode22, Mock only. Fix failures based on reproduced causes.
- [x] Record the measured report and handoff; commit verified implementation and run the task completion checks.

## Finish — Branch review and PR

- [x] Fresh whole-branch review per executing-plans; fix important findings RED→GREEN, ledger deferred minors/rulings.
- [x] Update reports/handoff and previous pointer; create/attach W7 PR with acceptance checklist/results/open questions. Do not merge.

Final operational verification (recorded in the PR body to avoid a CI-result documentation commit retriggering CI): latest head CI, Vercel paused/blocked, capture, clean tree and owned servers stopped.

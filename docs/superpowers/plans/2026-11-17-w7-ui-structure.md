# W7 UI structure implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task by task.

**Goal:** W7의 첫 PR로 기존 화면을 URL과 작은 컴포넌트로 분리하고 계정 경계를 유지한다.

**Architecture:** App Router의 `(workspace)` 공유 layout 안에서 AccountProvider가 세션과 accountEpoch를 소유한다. WorkspaceProvider는 작성·검토 상태를 유지하며 탭의 sessionStorage에 계정별 초안을 복원한다. 화면은 기존 JSX/CSS를 유지한다.

**Tech Stack:** 기존 Next.js 16, React 19, zod, Playwright. 의존성 추가 없음.

**Spec:** `docs/plans/2026-10-31-academy-upgrade/07-codex-prompts.md` W7 1단계, `06-work-packages.md` W7, `04-ui-spec.md`.

## Global Constraints

- 최신 main `94acc03013b8debef71546d4ca6adea82cf2bd80`에서 시작한다.
- 구조 분해, 디자인 변경, 새 화면은 별도 PR이다. 이번에는 기존 화면 모양·문구를 유지한다.
- API 응답 형식, 생성·조판 로직, 운영 환경 변수, SQL을 변경하지 않는다.
- Vercel 배포는 중지 상태다. 실제 모델 호출은 하지 않는다.
- accountEpoch와 canExport를 유지하고 로그아웃하면 초안·미리보기·늦은 응답을 폐기한다.
- 새 컴포넌트 파일은 250줄 이하를 지향한다. 기존 장문 컴포넌트는 이번 범위 밖이다.

## Review Focus

1. 새로고침과 앞·뒤 이동이 작성 내용과 검토 게이트를 보존한다.
2. 다른 계정 또는 guest가 이전 계정의 저장 초안을 복원하지 않는다.
3. 로그아웃 뒤 늦은 session/list/generation/upload/PDF 응답이 화면을 되살리지 않는다.
4. 삭제·알 수 없는 ID·미검토 print URL은 출력 게이트를 우회하지 않는다.
5. 브라우저 저장소 불가·손상·구형 로그인 초안이 정상 사용을 막지 않는다.

## Task 1: URL and account lifecycle extraction

**Files:** `app/(workspace)/**`, `components/workspace/**`, 기존 `app/page.tsx`, `tests/workspace-routing.spec.ts`.

**Interfaces:** AccountProvider는 session, accountEpoch, signOut, passageSession을 제공한다. WorkspaceProvider는 기존 form/exam/saved/actions를 제공한다. 화면은 `/`, `/mock/new`, `/exams`, `/exams/[id]`, `/exams/[id]/print`, `/references`, `/guide`를 사용한다.

- [ ] 기존 단위 기준선 실행: 284 통과, 기존 DB 검사 2 생략.
- [ ] 작성·검토 새로고침, URL 이동, 계정 불일치, 미검토 print, 늦은 session/list의 E2E를 먼저 작성한다.
- [ ] 기존 빌드에서 신규 E2E를 실행해 URL/복원 동작이 없는 실패를 기록한다.
- [ ] 공유 layout/providers, 계정별 초안 저장, 작은 화면 컴포넌트를 구현한다. 기존 JSX/CSS는 유지한다.
- [ ] 타입·lint와 신규 E2E, 기존 mobile/logout/passage-account/render-preview/exam-v2 시나리오를 통과시킨다.
- [ ] `refactor(w7): split workspace routes and account lifecycle` 커밋.

## Task 2: Verification and delivery

**Files:** 신규 보고서·핸드오프, Task 1 테스트.

**Interfaces:** Task 1의 URL과 계정 경계를 기준으로 검토한다.

- [ ] 전체 lint, tsc, unit, production build, format, render-bundle, E2E를 Node 22에서 실행한다.
- [ ] 데스크톱·390px 캡처를 남기고 기존 화면 보존, 가로 넘침을 확인한다.
- [ ] 독립 whole-branch 검토 후 중요한 결함을 수정·검증한다.
- [ ] 핸드오프에 이번 PR 완료 범위와 다음 디자인·새 화면 PR의 미완료 기준을 구분한다. 참고 앱 캡처가 없으면 §4.2를 따른다고 기록한다.
- [ ] 테스트 통과 후 W7 구조 PR을 만들고 원격 CI와 Vercel 차단 상태를 기록한다. 병합하지 않는다.

## Scope decisions

기존 승인된 W7 설계를 실행한다. 내비게이션·새 홈·모바일 한 문항 검토·aiReady 안내 개선·신규 학교/작업 화면은 후속 PR이다. API가 없는 W5/W6 기능을 작동하는 것처럼 만들지 않는다. 참고 앱 개인 캡처는 현재 폴더에 없으므로 계획서의 기본 패턴을 적용하며 이번 구조 PR에는 디자인 변경이 없다.

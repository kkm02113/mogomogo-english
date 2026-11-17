# W7 home, navigation and visual design implementation plan

> **For agentic workers:** Use superpowers:executing-plans for this approved W7 specification, then request a fresh whole-branch review.

**Goal:** W7의 두 모드 홈·PC 사이드바·휴대폰 하단 탭과 현재 화면의 디자인 기준을 구현한다.

**Architecture:** 기존 AccountProvider/WorkspaceProvider와 URL·초안·출력 게이트를 유지한다. 홈·더보기·설정·내신 진입 화면을 연결하고, 모드 선호에는 비공개 내용 없는 브라우저 저장 값만 사용한다. 새 CSS는 공통 토큰·화면·내비게이션 책임으로 나눈다.

**Tech Stack:** 기존 Next.js 16, React 19, lucide, CSS, Playwright. 새 의존성 없음.

**Spec:** `docs/plans/2026-10-31-academy-upgrade/04-ui-spec.md` §2·3·4.2·6·7·8.2, `07-codex-prompts.md` W7 2·3단계. 사용자 요청에 따라 내비게이션과 디자인을 이번 PR에 함께 구현한다.

## Global Constraints

- 기준 main `11c45ffb18c1a4b97dc8688b84d960c8c8fdf8bf`, 브랜치 `codex/w7-home-navigation-design`.
- Vercel 중지, 배포·운영 환경 변수·SQL·실제 모델 호출 금지. API·생성·조판·의존성 변경 없음.
- 로그아웃 뒤 비공개 내용과 늦은 응답을 차단하고, 모든 문항·경고 확인 전 출력하지 않는다.
- PC 내비게이션 1024px 이상, 그 아래 하단 5탭. 홈의 같은 크기 시작 카드 2개, 최근 모드 우선, 이어서 하기와 최근 시험지 최대 5개.
- 본문 16px 이상, 보조 14px 이상, 클릭 영역 44×44px 이상, 모바일 주 동작 48px 이상·아래 25%·폭 90% 이상, 화면당 data-primary 1개.
- 회색 + 짙은 녹색 강조 하나 + 의미 색. 표어·prototype 표기·반짝이·그림자 로고·게임 요소 제거.
- 개인 참고 앱 캡처가 없으므로 계획의 명시적 대안 04 §4.2를 따른다. 새 조판/검토 엔진·학교 프로젝트 API·작업 큐는 후속 범위다.

## Design decisions

기존 승인 설계와 현재 코드가 시각·구조 기준이다. 새 라이브러리나 전면 재구축 대신 기존 화면에 새 shell/홈과 디자인 토큰을 적용한다. 홈에는 같은 크기 두 모드 링크와 최근 사용 모드의 주 동작을 둔다. 모바일 주 동작은 하단 탭 위 고정 영역에 표시한다. 내신 진입은 현재 가능한 자료함 준비로 연결하고 미제공 학교 프로젝트·대량 생성은 명확히 안내한다. 생성 키 같은 운영 구현 정보는 제품 문구에서 제거한다.

## Review Focus

1. 저장소 불가/손상에서도 홈·모드 이동이 동작하고 모드 순서만 안전하게 기본값을 쓴다.
2. 이어서 하기와 최근 시험지는 계정별이며 로그아웃/계정 변경 뒤 복원되지 않는다.
3. 1023/1024px 경계와 390px에서 메뉴가 중복되거나 주 동작·하단 탭이 콘텐츠/서로를 덮지 않는다.
4. 검토/경고/직접 print URL 및 실제 PDF 바이트·로그아웃 늦은 응답 보장을 유지한다.
5. 내신·도우미·설정에 실제로 없는 생성/저장 기능을 작동하는 것처럼 만들지 않는다.

## Task 1: Home and navigation

**Files:** `components/workspace/{home-screen,navigation,mobile-navigation,auxiliary-screen,mode-preference,routes,workspace-shell,use-workspace-controller}.*`, `app/(workspace)/**`, `tests/workspace-design.spec.ts`.

**Interfaces:** useWorkspace의 lastMode는 `mock | school`; `/` 홈, `/mock/new`, `/school`, `/exams`, `/references`, `/more`, `/settings`, `/guide`를 유지/연결한다. 모드 저장에는 지문·문항·계정 정보가 없다.

- [x] Node22 단위 기준선: 284 통과, 기존 DB 2 생략.
- [x] 홈 두 시작 카드·최근 모드 순서·PC/모바일 메뉴·복원·로그아웃 E2E를 작성하고 기존 빌드에서 실패를 확인한다.
- [x] 새 홈·반응형 메뉴·내신 진입/더보기/설정·숨긴 도우미 자리를 구현한다.
- [x] 기존 E2E의 작성 진입을 `/mock/new`로, 메뉴 접근을 새 내비게이션에 맞춘다. 검사하는 행동과 assertion은 유지한다.

## Task 2: Design and accessibility

**Files:** `app/globals.css`, `app/styles/**`, 기존 workspace 화면·자료함·PDF dialog, `tests/workspace-design.spec.ts`와 시각 기준 검사 helper.

**Interfaces:** 활성 화면(main 또는 dialog)마다 data-primary 하나, data-status에는 설명 글자/aria-label, PC/모바일 메뉴는 aria-current로 구분한다.

- [x] 회색/녹색 토큰, 읽기 크기, 큰 터치 영역과 상태 문구를 적용하고 불필요한 장식을 제거한다.
- [x] 기존 화면의 주 동작을 하나로 정하고 모바일에서는 하단 탭 위 고정한다.
- [x] 390×844와 1366×768에서 주 동작 개수·위치·폭, 클릭 영역, 가로 넘침, 상태 이름, URL 새로고침을 검사한다. 기존 출력 게이트도 검사한다.
- [x] 실제 Chrome 화면의 PC·390px 홈/작성/검토·더보기를 캡처해 검수한다.

## Task 3: Delivery

**Files:** 보고서·핸드오프, PR 본문.

- [x] lint·tsc·unit·build·format·render-bundle·전체 E2E를 Node22/Mock으로 통과시킨다.
- [x] 독립 전체 diff 검토 후 중요한 결함을 수정하고 재검증한다.
- [x] 핸드오프와 다음 단계(새 모의고사 흐름/검토/출력·학교/작업 API 미완료)를 갱신한다.
- [ ] PR 생성·연결 후 원격 CI를 확인하고 Vercel paused/blocked를 캡처한다. 병합하지 않는다.

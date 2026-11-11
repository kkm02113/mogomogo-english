# W0-B 정리·CI 실행 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 사용하지 않는 이전 실행 환경을 제거하고 로컬·Ubuntu에서 같은 검사를 실행하는 PR을 만든다.

**Architecture:** 현재 Next.js와 Supabase 경로를 유지한다. 폐쇄된 레거시 파일 집합의 외부 참조를 조사한 뒤 제거하고, 포맷 전용 커밋을 분리한다. Playwright는 합성 인증·모델 응답과 전용 로컬 서버를 사용한다.

**Tech Stack:** Next.js 16, Node 22, npm, Prettier, Playwright, GitHub Actions.

**Spec:** docs/plans/2026-10-31-academy-upgrade/07-codex-prompts.md W0-B, 06-work-packages.md W0-B, docs/reports/baseline-2026-10-31.md.

## Global Constraints

- Vercel 중지 유지. 배포 명령·운영 설정 변경·운영 DB 쓰기·실제 모델 호출 금지.
- `.env*` 및 `private/` 원문을 읽거나 출력하지 않는다.
- 기능 동작·화면 문구·기존 Supabase 마이그레이션 변경 금지.
- 사용자에게 승인된 W0-B의 Prettier 외에 의존성을 추가하지 않는다.
- 단계별 커밋, 포맷 전용 커밋 분리, 테스트 결과와 삭제 참조 표를 PR에 기록한다.

## Review Focus

- 깨끗한 Ubuntu 체크아웃에서 플랫폼별 네이티브 PDF 패키지가 설치되는가.
- CI와 로컬 E2E가 실계정·유료 모델·기존 개발 서버를 사용하지 않는가.
- 기존 게스트·로그아웃·PDF 다운로드·업로드 회귀 19개가 유지되는가.
- 포맷 전용 커밋의 JS/TS AST 및 CSS 내용이 동일한가.
- 삭제 집합 밖의 현재 Next.js 코드가 제거한 모듈·의존성을 참조하지 않는가.

## Task 1: 비공개 경로·레거시 정리

Files: .gitignore, 이전 build/db/examples/d1/connector/install 스크립트와 설정.
Interfaces: 현재 app/lib/components의 Next.js 경로와 Supabase 경로를 보존한다.

- [x] `/private/`와 `/outputs/` 제외를 확인한다. 기존 추가분은 중복 커밋하지 않는다.
- [x] 후보별 `git grep` 결과를 기록하고 삭제 집합 외부의 실행 참조가 없는지 확인한다.
- [x] 레거시를 제거하고 삭제만 담은 커밋을 만든다.
- [x] 기존 단위 검사 66 통과·2 건너뜀을 유지한다.

## Task 2: 패키지·타입·메타데이터 정리

Files: package.json, package-lock.json, tsconfig.json, app/layout.tsx.
Interfaces: npm ci/dev/build/start/lint/test 명령을 유지한다.

- [x] 패키지명을 mogomogo-web으로 바꾸고 레거시에서만 쓰던 의존성·스크립트·타입을 제거한다.
- [x] codex-preview 메타데이터만 제거하고 화면 문구는 보존한다.
- [x] npm ci, lint, tsc, unit, build를 실행하고 별도 커밋한다.

## Task 3: 포맷

Files: package.json, package-lock.json, .prettierrc.json, .prettierignore, 현재 앱·검사 소스.
Interfaces: npm run format, npm run format:check.

- [x] 지정된 개발 의존성 Prettier와 설정을 먼저 커밋한다.
- [x] 역사적 문서·기존 마이그레이션·비공개 자료·생성물을 제외하고 포맷한다.
- [ ] AST·CSS 의미와 기존 검사를 확인한 뒤 포맷만 별도 커밋한다.

## Task 4: CI·브라우저 검사

Files: .github/workflows/ci.yml, playwright.config.ts, package.json, tests/*.spec.ts.
Interfaces: npm run test:e2e가 전용 서버를 시작하고 기존 19개 spec을 Chromium에서 실행한다.

- [ ] Ubuntu·Node 22에서 npm ci → lint → tsc → test → build와 포맷 검사를 연결한다.
- [ ] macOS 전용 실행 경로를 제거하고 합성 설정의 전용 서버·Chromium·실패 아티팩트를 연결한다.
- [ ] 로컬 전체 검사, 독립 리뷰, GitHub CI를 확인한다.
- [ ] main 대상 PR을 만들고 체크 결과·Vercel 중지 화면을 캡처한다. 병합하지 않는다.

## 구현 커밋 시점의 검증

- main 262c845 기준으로 시작했다. 기존 단위 66 통과·2 운영 DB 검사 건너뜀과 브라우저 19 통과를 유지했다. W0-A 이후 PR #1에서 추가된 PDF 회귀 2개를 포함한다.
- 삭제 후보 36개 각각을 git grep으로 조사했다. 삭제 집합 내부 참조와 함께 제거할 패키지/타입 설정을 제외하면 현재 앱의 외부 코드 참조는 0개다. 상세 표는 PR 본문에 남긴다.
- 남은 의존성의 잠긴 버전 변경은 없다. Prettier 3.6.2를 개발 의존성으로 추가했다.
- 포맷 전용 커밋에서 JS/TS 65개 파일의 TypeScript 변환 후 AST가 동일했다. JSX의 연속 텍스트 자식은 합쳐 비교했다. CSS와 전체 소스의 Prettier AST·안정성 검사도 통과했다.
- npm ci, lint, tsc, unit, build, format:check, test:e2e 모두 통과했다. 원격 CI와 PR 상태는 PR 본문의 검증 결과가 최종 기록이다.

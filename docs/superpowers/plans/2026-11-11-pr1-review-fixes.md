# PR #1 검토 결함 수정 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 로그아웃 관련 결함 2건과 짧은 PDF 페이지 누락을 수정하고, 검증 후 PR #1을 main에 병합한다.

**Architecture:** 기존 Home의 accountEpoch를 업로드·지문 조사 요청에 전달한다. 로그인 상태가 바뀌면 두 입력 컴포넌트를 새로 마운트해 파일·문단·결과를 초기화하고, 이전 계정의 비동기 결과는 계정 세대로 거절한다. 로그아웃 실패 시에도 입력 컴포넌트를 초기화해 이전 요청을 거절하면서 재시도를 허용한다. PDF의 OCR 분기는 실제 이미지가 있을 때만 실행한다.

**Tech Stack:** 기존 Next.js/React/TypeScript, node:test, Playwright, pdf-lib. 새 의존성 없음.

**Spec:** AGENTS.md 불변식 2, 2026-11-11 PR #1 리뷰의 P1 두 건·P2 한 건, 사용자의 수정·검증·병합 요청.

## Global Constraints

- Vercel 중지 유지. 배포·운영 설정·운영 DB·실제 모델 호출 없음.
- 기존 마이그레이션과 W0-A 기준선 기록은 수정하지 않는다.
- PR #1의 photo-demo-50 브랜치에 수정한다. 기능 고도화 W0-B 이후 작업은 수행하지 않는다.

## Review Focus

- 완료된 업로드 문단·파일·권리 체크가 로그아웃 후 보이지 않아야 한다.
- 진행 중인 추출·지문 조사 응답이 늦게 도착해도 상태를 복원하지 않아야 한다.
- 화면 이동으로 컴포넌트가 먼저 해제된 경우에도 부모 콜백은 보호되어야 한다.
- 정상적인 업로드·지문 조사 결과 적용과 기존 출력 검토 게이트는 유지되어야 한다.
- 로그아웃 요청이 실패해도 추출·지문 조사를 다시 실행할 수 있고 이전 응답은 적용되지 않아야 한다.
- 빈 PDF·스캔 PDF·짧은 텍스트 페이지가 섞여도 텍스트와 쪽 번호를 보존해야 한다.

## Task 1: 계정 경계

Files: app/page.tsx, components/passage-upload.tsx, components/passage-research.tsx, tests/passage-account.spec.ts, tests/logout.spec.ts.

Interfaces: Home이 getAccountEpoch(): number를 전달하고, onPassage 콜백은 요청/추출 시점 epoch를 추가로 받아 현재 계정과 대조한다.

- [x] 정상 완료·지연 응답·화면 이동 후 로그아웃 회귀 테스트를 작성하고 원본에서 실패를 확인한다.
- [x] 로그인 상태 변경 시 입력 상태 초기화, 오래된 결과/콜백 차단, 로그아웃한 상태의 적용 방지를 구현한다.
- [x] 현재 접근성 이름으로 기존 로그아웃 테스트의 선택자 2곳을 수정한다.
- [x] 새 회귀 검사와 기존 전체 브라우저 검사를 실행한다.

## Task 2: 짧은 PDF 페이지

Files: lib/references/extract.ts, tests/references-extract.test.ts.

- [x] 짧은 텍스트 단독/여러 페이지 테스트를 작성하고 실패를 확인한다.
- [x] 이미지가 없는 페이지는 OCR 분기 대신 일반 텍스트 추출로 진행한다.
- [x] 기존 빈 페이지·스캔 OCR 검사와 전체 단위 검사를 실행한다.

## Task 3: 병합

- [x] lint, tsc, unit, build, 전체 E2E, 독립 리뷰를 통과한다.
- [x] 로컬 재현 화면과 Vercel 중지 상태를 캡처한다.
- [ ] 수정 커밋을 푸시하고 PR 본문에 검증 결과를 갱신한다.
- [ ] 검토한 head SHA를 지정해 PR #1을 main에 병합하고 결과를 확인한다.

## 검증 기록 (2026-11-11)

- 원본 결함: 계정 경계 브라우저 회귀 5개 및 짧은 PDF 단위 회귀 2개가 수정 전 실패하고 수정 후 통과했다.
- 독립 리뷰에서 발견한 로그아웃 실패 후 입력 잠김도 회귀 2개로 실패를 확인하고 보완했다.
- 전체 단위: 68개 중 66개 통과, 운영 DB를 요구하는 2개 건너뜀. 실제 모델 호출 없음.
- 전체 브라우저: API·로그아웃·모바일·계정 경계 19개 통과. 테스트 서버와 외부 응답은 로컬 합성 데이터만 사용했다.
- lint, tsc --noEmit, build 및 git diff --check 통과. 새 의존성·마이그레이션 변경 없음.
- 모바일 업로드 검사는 인증 상태가 확정된 뒤 파일을 선택하도록 대기한다.

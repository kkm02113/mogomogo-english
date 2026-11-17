# W7 UI 구조 분리 핸드오프

> 이후 검토·병합 완료: [PR #9 병합 핸드오프](2026-11-17-w7-pr9-merge.md). 아래는 PR 생성 시점의 기록이다.

## 현재 상태

사용자가 W7 진행, 최신 main 시작, Vercel 중지 유지, 테스트 후 PR 생성, 캡처와 핸드오프 갱신을 요청했다. `06-work-packages.md`와 `07-codex-prompts.md`의 분할 지시에 따라 **첫 구조 PR**을 만들었다. 디자인·내비게이션·새 화면까지 W7 전체를 완료한 상태는 아니다. 이 작업에서 main 병합은 요청받지 않았다.

- 기준 main: `94acc03013b8debef71546d4ca6adea82cf2bd80`.
- 브랜치: `codex/w7-ui-structure`.
- 작업 위치: `/Users/kkangmay/.codex/worktrees/w0-b-cleanup-ci/web`.
- 구현 커밋: `3713f7f7e3163c1047ced4a4c8cd8affd3bdc8df`.
- 검증·수정 근거: [W7 구조 보고서](../reports/w7-structure-2026-11-17.md).

[PR #9](https://github.com/kkm02113/mogomogo-english/pull/9)은 main을 대상으로 열려 있다. 검토에서 발견한 Important 2건(시험지 간 이동 시 편집 손실, 세션 조회 실패 시 초안 삭제)은 4개 실패 회귀로 재현해 수정했고 목록 재열기도 추가로 검증했다. 수정 커밋은 `2ae6a8ad9c0dc10621ab2761277c34b088c618da`다. 최종 원격 CI와 Vercel 상태는 [PR Checks](https://github.com/kkm02113/mogomogo-english/pull/9/checks)와 PR 본문의 확인 기록을 본다. 문서 커밋 뒤 CI가 새로 실행될 수 있다.

## 구현

1,215줄의 기존 page를 화면·훅·provider로 나눴다. 공유 layout 안에 AccountProvider와 WorkspaceProvider를 두고 작성 `/mock/new`, 목록 `/exams`, 검토 `/exams/[id]`, 출력 `/exams/[id]/print`, 자료함 `/references`, 안내 `/guide`로 이동한다. `/`는 후속 두 모드 홈 전까지 기존 작성 화면이다.

accountEpoch는 AccountProvider로 옮겼다. 로그아웃 성공 시 저장소와 하위 상태를 버리고 늦은 응답을 무시한다. 실패 시에도 옛 응답은 거부하고 생성 제어·목록을 재사용할 수 있다. 계정 소유자를 확인한 시험지별 탭 초안으로 새로고침·뒤/앞 이동·목록 재열기를 복원한다. 세션 조회 오류는 guest로 확정하지 않고 내용만 숨긴 채 저장소를 보존한다. 저장소 불가·손상은 안전하게 건너뛰며 guest의 명시적 로그인 초안은 유지한다. 미검토 print URL과 삭제한 시험지 초안의 재열기를 막았다.

API 응답·생성·조판·CSS·기존 화면 기본 문구·의존성은 바꾸지 않았다. 세션/목록 실패에는 오류 안내를 추가하고 목록 재시도를 제공한다. 새 마이그레이션은 없다.

## 검증과 캡처

로컬 Node 22.23.5에서 lint·type·unit·build·format·render-bundle 통과. 단위는 **284 통과·기존 DB 2 생략**, E2E는 **47 통과**다. 기존 mobile/logout/passage-account/render-preview/exam-v2 시나리오를 포함한다. 실제 모델 호출과 운영 DB 검사는 하지 않았다.

Chrome 실제 캡처 경로는 `/Users/kkangmay/.codex/visualizations/2026/11/11/01a1c8cf-9871-7113-ba64-c8efc60e16da/`다. `w7-before-structure-2026-11-17.jpg`, `w7-structure-desktop-2026-11-17.jpg`, `w7-structure-mobile-2026-11-17.jpg`를 저장했다. 모바일 제목 수정→새로고침 복원과 미검토 PDF 차단을 확인했다.

## 운영 제한

Vercel은 계속 일시 중지다. deploy/Resume/Redeploy 명령·운영 환경 변수 변경·운영 SQL·실제 모델 호출은 하지 않았다. 원격 PR에 Vercel 차단 검사가 표시되면 CI 실패와 구분한다.

## GitHub 자동 검토 보완

목록 조회 실패를 빈 목록·없는 시험지로 표시하는 P2도 수정했다. `/api/exams`의 HTTP/네트워크 실패를 별도로 표시하고 목록·직접 검토 URL에서 다시 시도할 수 있다. 신규 4개 실패 회귀를 추가해 최종 E2E는 47개다. 독립 검토 2건과 자동 검토 1건, 총 3건을 수정했다.

## 다음 단계

이 구조 PR 검토·병합 뒤 같은 W7의 다음 PR에서 두 모드 홈, 사이드바/하단 탭, 디자인 토큰과 접근성 검사를 진행한다. 그 뒤 새 모의고사 흐름·검토 화면·출력 화면을 별도 PR로 진행한다. 개인 참고 캡처가 없으므로 계획서 04 §4.2를 따르되 직접 대조하지 못한 점을 남긴다.

04 §8.2의 화면당 primary 하나·하단 위치/너비·44px 터치·상태 이름·URL 복원 전체, PC 2단 검토, 150문항 200ms 목표는 W7 전체의 남은 기준이다. W5/W6 API, W9 실제 모델 평가, 강사·실물 출력 검수도 그대로 남아 있다. 자동으로 다음 PR을 시작하지 않는다.

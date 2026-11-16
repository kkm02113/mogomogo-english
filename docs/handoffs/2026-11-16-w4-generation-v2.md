# W4 생성 파이프라인 v2 핸드오프

## 작업 위치와 범위

사용자가 2026-11-16 W4 구현·Mock 검증·구현 PR·캡처·핸드오프 갱신을 요청했다. 기준은 최신 remote main `fed8267fff0f9674390f45533a053e236f9c0892`, 브랜치는 `codex/w4-generation-v2`, 작업 폴더는 `/Users/kkangmay/.codex/worktrees/w0-b-cleanup-ci/web`다. 이번 단계에서 main 병합·다음 WP 구현은 하지 않는다.

공통 호출부, 생성 계약·청사진·Mock, 독립 풀이, 후처리, API 호환 어댑터를 구현한다. 제품 UI·조판·DB 마이그레이션은 바꾸지 않는다. 구현 결정을 자세히 볼 때는 [실행 계획](../plans/2026-10-31-academy-upgrade/11-w4-implementation.md), 결과는 [검증 기록](../reports/w4-generation-v2-2026-11-16.md)을 본다.

## 운영 제약과 검증 한계

Vercel 중지 상태를 유지하며 배포·Resume/Redeploy·운영 환경 변경·운영 SQL을 하지 않는다. 브라우저는 GitHub·Vercel에 로그인되어 있지 않아 현재 Vercel 대시보드를 새로 확인하지 못했다. 이전 중지 확인은 [W3 병합 기록](2026-11-13-w3-pr7-merge.md)에 있다. GitHub의 최신 정보는 연결 도구로 확인한다.

실제 키·비공개 자료 없이 Mock/가짜 전송부로 검증한다. 다만 초기 차단 RED 테스트에서 합성 문장·가짜 키로 HTTP 연결 1회를 잘못 시도했고 실패했다. 유효한 키나 모델 응답을 사용하지 않았으며, 해당 차단과 회귀 테스트를 수정했다. 작업 전체의 HTTP 시도가 0회였다고 기록하면 안 된다.

28문항 Mock은 지원 레지스트리 유형으로 구성한다. W2b 도표·안내문이 포함된 공식 구성의 완성 증거가 아니다. Mock은 구조·흐름·오류 처리 검증이며 실제 정답 정확도·교육적 난이도·모델 비용·지연을 측정하지 않는다. 실제 모델 평가는 W9에서 별도 승인을 받아야 한다.

## 결과와 이어받기

구현 코드 head는 `ac0e981`이다. 로컬 린트·타입·282개 단위(280 통과·DB 2 생략)·빌드·포맷·생산 E2E 27개·PDF 번들 검사를 통과했다. PDF 번들은 266파일·42,697,998바이트다. 로컬 Node 25.9.0과 GitHub CI의 Node 22는 구분한다. 기존 PDF 의도적 오류 로그 두 줄과 E2E 색상 환경 경고가 있으며 기능 검사는 실패하지 않았다.

정상 Mock은 지원 유형 20종으로 만든 28문항·2묶음, 생성 25+풀이 84+비평 28=137회, 사용량 이벤트 137개다. 정답 분포는 6/6/6/5/5, 사람 검토·경고 확인은 0, 출력은 차단됐다. 파싱 실패·부분/전체 실패·10회 호출 상한·취소·시간 상한을 함께 검사했고 전송 센티널 호출은 0이다. 숫자는 검증 기록의 JSON을 본다.

공개 구현 계약은 `lib/generation/pipeline.ts`의 `PipelineGenerator`, `MockGenerator`, `PipelineOptions`와 `lib/contracts/generation.ts`에 있다. 기본 동시성 6·한도 10×문항 수·시간 120초·재생성 1회(최대 2회)다. API는 기존 입력을 유지하고 `{schemaVersion:2,...GenerationRequest}`도 받는다. `partial/failedSlots`를 명시한다. LiveBackend는 명시적 허용이 필요하며 키가 있다고 API가 실제 모델로 바뀌지 않는다.

각 단위와 수정의 독립 검토를 마쳤다. 마지막 통합 수정은 짧은 묶음 재시도가 더 긴 기존 결과를 버리던 문제와 린트 18개다. 더 짧거나 실패한 재시도는 이전 묶음·경고·판정을 보존한다. 승인 자료 발췌는 최대 5×2,500자, 생성 참고에만 전달되며 trace/풀이/저장 메타데이터에 남지 않는다.

브랜치 전체 검토 후에는 괄호 풀이 101구간 때문에 다른 정상 문항까지 실패하는 경계를 고쳤다. 비정상 정규화 투표를 null-span review로 바꾸며 혼합 문항 회귀와 독립 재검토가 통과했다. QA의 취소·시간 상한·예외 발생 단언도 보강했다. 이 최종 수정 후 빌드를 다시 만들고 E2E 27개(30.2초)를 재확인했다.

캡처는 `/Users/kkangmay/.codex/visualizations/2026/11/11/01a1c8cf-9871-7113-ba64-c8efc60e16da/`의 `w4-progress-client-2026-11-16.jpg`, `w4-mock-integration-2026-11-16.jpg`에 있다. 제품 UI 대신 실제 실행 수치를 정리한 로컬 QA 화면이다. 재현 명령은 `node --experimental-strip-types scripts/generation-qa.mjs`, 산출물은 Git 제외 `outputs/w4-qa/`다.

기존 UI `aiReady`는 아직 이전 키/모델 설정을 확인하므로 키 없는 상태에서 Mock API 버튼을 숨길 수 있다. W7에서 준비 상태를 구분해야 하며 W4에서 UI를 바꿨다고 말하면 안 된다.

[PR #8](https://github.com/kkm02113/mogomogo-english/pull/8)을 main 대상으로 생성했다. main은 `fed8267` 그대로이며 병합하지 않았다. 최신 Node 22 결과는 [PR 검증](https://github.com/kkm02113/mogomogo-english/pull/8/checks)의 `Quality checks (Node 22)`를 본다. PR 생성 head `3e3c375`의 [Vercel 배포](https://vercel.com/kkm02113s-projects/mogomogo-english/GPp43GozXMmjjBivnQEHvZTP41Pv)는 GitHub 연결 도구에서 `Deployment was blocked`로 확인했다. Vercel의 차단 상태와 코드 CI를 구분한다. 이번 작업은 PR 생성까지만 승인됐고 main 병합은 별도다.

## 적용한 판단과 변경 시 영향

| 판단 | 다른 판단이 필요할 때의 영향 |
|---|---|
| 승인된 W4 명세로 추가 설계 승인 대기 없이 구현 | 오해가 있으면 PR 브랜치에서 되돌려 수정할 수 있음 |
| 구현은 순차 실행하고 각 단위 뒤 독립 검토 | 충돌 위험을 줄이는 대신 병렬 구현의 시간 절약을 사용하지 않음 |
| 장문 묶음은 한 생성 단위, 풀이는 문항마다 3회 | 정책 변경 시 묶음 재생성·보존 계약과 검사를 함께 수정 |
| 지원 20유형으로 28문항 Mock 검증, W2b는 별도 | 공식 구성 전체의 완료 증거는 W2b 후 확장해야 함 |
| 임시 8배 대신 10배 호출 한도 | 향후 허용된 실제 평가의 최대 호출 여지가 문항당 2회 늘어남; 지금 실제 실행을 허용하지는 않음 |

다음 WP는 PR 검토·병합 후 W7 UI 개편과 W10a 강사 검수다. W7 전에 사용자가 계획 §8.1의 참고 화면을 준비한다. W5 실행기·유료 운영 결정과 W9 실제 호출 승인은 별도 단계다. W2 SQL 적용·실물 출력 배율·강사 인쇄 검수는 여전히 사용자 작업이다.

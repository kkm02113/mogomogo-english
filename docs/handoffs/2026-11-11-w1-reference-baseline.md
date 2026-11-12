# W1 핸드오프 — 기준 측정·평가 기반

작성일: 2026-11-11. 검증·검토 갱신: 2026-11-12. W1만 수행했다. W2는 시작하지 않았다.

## 이어받을 위치

- 저장소: https://github.com/kkm02113/mogomogo-english
- 브랜치: `codex/w1-reference-baseline`, 기준 main: `aa9b1e8758d0138a53cb8ef9400656437970415e`.
- 작업 폴더: `/Users/kkangmay/.codex/worktrees/w0-b-cleanup-ci/web`. 폴더 이름에 W0-B가 남아 있지만 현재 브랜치는 W1이다.
- PR: [W1 PR #4](https://github.com/kkm02113/mogomogo-english/pull/4). 최종 병합 상태와 커밋별 검사 결과는 PR에서 확인한다.

## 생성한 결과

| 결과 | 위치·확인할 내용 |
| --- | --- |
| 양식 실측 | `docs/specs/mock-layout-measured.md`: 문서별 수치, 측정 정의, 미측정 사유, 입력 해시 |
| 난이도 범위 | `data/calibration/high2-reading.json`: 18~45번·유형별 p10/p90, 유효 표본 수, 고정 코드만 저장 |
| 순수 난이도 함수 | `lib/difficulty/metrics.ts`: 단어·문장·각주·접속 표지, 선택지 길이와 정답 두드러짐 |
| 재사용 PDF 측정 | `lib/format-import/{text-pdf,geometry,measure-text-pdf}.ts`: W11에서도 재사용 가능. 원문을 포함하는 중간 객체는 메모리 전용 |
| 집계·정답표 | `lib/calibration/{reading-items,answer-key,statistics,schema,build}.ts`: 원문·정답을 집계 경계에서 제거 |
| 어휘 후보 | `data/vocab/README.md`: 공식 출처·라이선스, 사용자 승인 후 도입. 현재 목록 없음 |
| 골든셋 형식 | `evals/golden/README.md`: 필드·교사 판정·권리·24개 중 hold-out 8개. 실제 문항 없음 |
| 검사 | `tests/difficulty-metrics.test.ts`, `tests/reference-measurement.test.ts`, `tests/calibration-build.test.ts`, `tests/reference-baseline-cli.test.ts`, `tests/reference-review.test.ts` |

## 입력과 실행법

현재 로컬 기준 자료는 `/Users/kkangmay/Project/mogomogo/web/private/reference-exams/`에 있다. 2026년 6월·9월·10월 문제지·정답 3쌍이다. 연결 작업 폴더에는 복사하지 않았다. Git 제외 상태를 유지하고 PDF는 읽기만 한다. 클라우드 작업에서는 이 파일이 자동으로 제공되지 않는다.

기본 입력은 실행 프로젝트의 `private/reference-exams/`다. 파일 쌍 이름은 `<식별자>-questions.pdf`, `<동일 식별자>-answers.pdf`이며 3쌍 이상이 필요하다. 출력 경로는 입력 폴더 바깥이어야 하고 확장자는 각각 `.md`, `.json`이다.

```sh
npm run measure:references -- --input-dir /Users/kkangmay/Project/mogomogo/web/private/reference-exams
npm run calibrate:reading -- --input-dir /Users/kkangmay/Project/mogomogo/web/private/reference-exams
```

회차별 읽기 28문항, 별도 5지 선택지 20문항, 정답표 45개를 읽었다. 세 PDF 모두 8쪽이며 좌표 크기는 296.686 × 419.806mm, 본문 추정 11.5pt, 2단이다. 실제 인쇄 용지·배율은 확인하지 않았다. 같은 입력으로 두 차례 실행해 산출물 동일성과 PDF 6개 불변을 확인했다.

## 해석·남은 확인 사항

- 번호별 표본은 3개다. 범위를 응시 정답률이나 확정 난이도로 해석하지 않는다. 절 수는 접속사·관계사 표지 수의 근사다. 줄 끝 하이픈·복잡한 약어·혼합 지시문 등 PDF 텍스트 추출에는 오차가 있을 수 있다.
- 기본 어휘 밖 비율은 목록 미승인으로 `null`이다. NGSL을 우선 후보로 제안했지만 도입하지 않았다. 승인 시 라이선스·정규화 정책을 고정한 뒤 다시 측정한다.
- 25번 도표의 텍스트 난이도는 미측정이다. 본문에 선택지가 내장된 유형은 선택지 분산·정답 두드러짐이 `null`이다. 이 값을 0으로 대체하지 않는다.
- 머리말·꼬리말은 좌표 밴드 추정치다. 일부 글꼴 높이는 명시적 fallback을 사용했다. 굵기 정보, 밑줄·빈칸 역할, 주어진 글·요약문 상자 역할, 배점 위치, 삽입 표시 치수, 문항의 단·쪽 흐름과 인쇄 배율은 수동 확인이 필요하다. W3 출력 비교 전에 해당 항목과 허용 오차를 정해야 한다.
- 기존 UI·생성 파이프라인·마이그레이션·CI 설정·의존성은 변경하지 않았다. 기존 devDependency인 Prettier로 JSON 출력을 정규화한다. 실제 계정 검사 2개는 자격 증명이 없어 기존처럼 건너뛴다.

## 검증 기록

| 명령 | 로컬 결과 |
| --- | --- |
| `npm run lint` | 통과 |
| `npx tsc --noEmit` | 통과 |
| `npm test` | 101개 중 99개 통과, 기존 실제 계정 검사 2개 건너뜀. 새 합성 검사 33개 통과 |
| `npm run build` | 통과 |
| `npm run format:check` | 통과 |
| `npm run test:e2e` | Chromium 19개 통과 |

로컬 Node는 v25.9.0이다. 원격 검증은 기존 Ubuntu/Node 22 CI를 사용하며 최신 커밋별 결과는 [PR #4 Checks](https://github.com/kkm02113/mogomogo-english/pull/4/checks)에 기록된다.

초기 [CI #3](https://github.com/kkm02113/mogomogo-english/actions/runs/43040111887)와 [CI #4](https://github.com/kkm02113/mogomogo-english/actions/runs/43042413763)의 첫 시도는 코드 검사 통과 후 Ubuntu 서버 DNS 오류로 Chromium 설치에 실패했다. 2026-11-12에 커밋 `8d3688f`의 CI #4를 재실행해 원격 E2E까지 모두 통과했다. 아래 추가 검토 수정이 반영된 최종 커밋과 병합 결과의 검사는 위 PR Checks·PR 본문에 기록한다. CI 설정이나 검사 강도는 바꾸지 않았다.

독립 리뷰의 중요 지적 2건을 합성 검사에서 수정 전 실패·수정 후 통과로 검증했다. 각주는 다중·다단어 항목을 각각 세고 선택지에서 제거한다. 글자 자체의 회전은 네 모서리 변환으로 경계를 계산하고 수평 역할 측정은 미측정 처리한다. 수평 이탤릭 기울기는 지원한다. 두 산출물은 수정 후 재생성했다.

2026-11-12 병합 전 독립 검토에서 일반 번호 범위 안내문이 이전 문항의 마지막 선택지에 붙는 중요 결함 1건을 추가로 찾았다. 모든 번호 범위 안내를 경계로 처리하고 공유 지문 수집은 41~42·43~45에만 적용했다. 합성 회귀 검사가 수정 전 실패·수정 후 통과했고, 기준 PDF 3쌍을 두 번 다시 측정했다. 37번 선택지 길이는 세 회차 모두 평균 3·표준편차 0·범위 0으로 교정됐다. 원문과 정답 번호는 저장하지 않았다.

추가로 CLI 출력 경로 검사를 디렉터리 경계 기준으로 보완했다. `..`로 시작하는 파일명도 입력 폴더 안이면 출력이 거절된다. 합성 입력의 `..forbidden.json` 경로는 수정 전 허용·수정 후 거절됨을 확인했다. 실제 기준 PDF는 변경하지 않았다.

검토 중 판단: 전체 시각 일치와 모든 지문의 의미 단위 추출 정확성은 W1에서 확정하지 않았다. 수치 기준으로만 사용하고 W3에서 사람이 비교한다. 이를 생략하면 자동 추출 오차가 조판 기준에 반영될 수 있다. 어휘 도입은 사용자 승인 전 null로 유지하며, 승인 전에는 해당 난이도 비교를 할 수 없다.

수정 후 최종 산출물 SHA-256: 양식 보고서 `bde792b1e07c893609c93c354cb1bb0af5a3ebbb4084664b895243b9744246b2`, 보정 JSON `157367df36d7e5b5d54e00a229d83226e3336b1ca8d49453112f1f38996b1775`. 두 차례 실행 결과가 같고 입력 PDF 6개는 불변이었다. 미뤄 둔 경미한 리뷰 지적은 없다.

## 배포·보안 제약

Vercel 대시보드에서 프로젝트 `Paused`와 `503 DEPLOYMENT_PAUSED`를 확인했다. 재개·배포·재시도·운영 환경 변수 변경은 하지 않았다. `.env*` 열람, 운영 SQL, 실제 모델 호출, PDF 업로드도 하지 않았다. 원문·선택지·정답·그림·원본 글꼴은 저장소에 넣지 않았다.

PR 코드 커밋 `80e350f`의 [Preview 기록](https://vercel.com/kkm02113s-projects/mogomogo-english/FZUMp4ZhLrTZAsZuYZz2A1pBAJN9)은 `Deployment Blocked`이며 사유는 프로젝트 중지다. 빌드는 시작되지 않았다. 대시보드 상태와 차단 화면을 캡처했으며 GitHub 브라우저 화면은 로그인 상태가 없어 커넥터 API로 PR·CI를 확인했다.

## 다음 작업

2026-11-12: W1은 PR #4로 main(`893f995`)에 병합됐다. 이어지는 W2 구현·검증·현재 제약은 [W2 핸드오프](2026-11-12-w2-exam-v2-registry.md)를 참고한다. 아래는 W1 당시의 시작 안내다.

W1 PR의 main 병합 상태와 미측정·승인 항목을 확인하고 W2 브랜치를 최신 main에서 만든다. 현재 계획의 `07-codex-prompts.md` W2 블록은 아래와 같다. 한 단계만 진행한다.

```text
작업: W2 문항 모델 v2, 유형 레지스트리
먼저 읽기: AGENTS.md, 02-mock-exam-spec.md(§2, §3), 06의 W2, lib/exam.ts, app/api/exams/route.ts, lib/sample.ts
범위: lib/question-types/**, lib/domain/**, lib/exam.ts(호환 래퍼), app/api/exams/route.ts, 새 마이그레이션 1개, tests/**
금지: 기존 마이그레이션 수정, UI 디자인 변경, 생성 프롬프트 변경(W4 범위)
할 일:
1. 02 §2에서 25·27·28을 뺀 유형을 lib/question-types/<typeId>.ts로 만든다(zod 스키마, 구조 검증, 지시문 템플릿, 기본 배점).
2. lib/domain/exam-v2.ts(schemaVersion 2), lib/domain/legacy.ts(v1→v2).
3. API zod를 레지스트리에서 만든다. 저장 왕복 시 키가 사라지지 않는지 테스트.
4. 새 마이그레이션: 시험지 상한 300, grade 고정 제거.
5. canExport 불변식 유지.
완료 정의: 06의 W2 수용 기준 전부 + lint/tsc/test/build 통과.
```

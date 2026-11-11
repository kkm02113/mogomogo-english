# W1 기준 측정·평가 기반 실행 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 비공개 기준 PDF 3회분에서 재실행 가능한 양식·난이도 수치만 산출하고 검증된 PR과 핸드오프를 남긴다.

**Architecture:** 기존 pdfjs로 읽은 텍스트·벡터는 메모리에서만 처리한다. 순수 측정 함수와 난이도 함수를 CLI에서 조합하고 엄격한 수치·코드 스키마를 통과한 결과만 저장한다. 승인된 어휘 목록이 없으면 해당 비율은 null로 표시한다.

**Tech Stack:** 기존 TypeScript, pdfjs-dist, pdf-lib(합성 테스트), zod, node:test. 새 의존성 없음.

**Spec:** academy-upgrade/02-mock-exam-spec.md §4·5, 06-work-packages.md W1, 07-codex-prompts.md W1, 08-format-import-spec.md §3.1, rev1 골든셋 형식.

## Global Constraints

- Vercel 중지 유지. 배포·운영 DB·실제 모델 호출 없음. `.env*`를 읽거나 출력하지 않는다.
- `private/reference-exams/`는 읽기 전용. 원문·선택지·정답·이미지·원본 글꼴을 복사하거나 로그에 남기지 않는다.
- 기준선과 기존 마이그레이션·UI·생성 동작은 변경하지 않는다.
- 어휘 목록은 후보와 라이선스만 기록하며 승인 전 파일을 포함하지 않는다.
- W1 하나의 브랜치와 PR만 만들고 W2를 진행하거나 PR을 병합하지 않는다.

## Review Focus

- 좌우 단, 41~42·43~45 공유 지문, 지시문·선택지·각주가 섞여도 단어 수가 오염되지 않는가.
- 불확실한 측정과 어휘 미승인을 0으로 위장하지 않고 null·고정 사유 코드로 구분하는가.
- 회전·변환 좌표, 빈/스캔 PDF, 짧은 줄, 여러 쪽의 양식 수치를 과장하지 않는가.
- 출력 스키마와 CLI의 오류·표준 출력에 원문이 유출되지 않는가.
- 정렬과 소수점·백분위 보간을 고정해 같은 입력의 결과가 바이트 단위로 같은가.

## Task 1: 난이도·수치 계약

Files: lib/difficulty/metrics.ts, lib/calibration/{schema,statistics}.ts, tests/difficulty-metrics.test.ts.
Interfaces: measureDifficulty({passage, choices, answer?, glossCount?, basicVocabulary?})는 수치·경고 코드만 반환한다. percentile(values, p)는 선형 보간한다.

- [x] 합성 문장의 단어·문장·접속 표지, 미승인 어휘, 선택지 이상치·동률·잘못된 정답, 빈 입력과 백분위의 실패 테스트를 먼저 실행한다.
- [x] 순수 함수와 엄격한 출력 계약을 구현하고 단위 검사를 통과한다.
- [x] 단위·타입·포맷 검사 후 별도 커밋한다.

## Task 2: PDF 양식·문항 측정

Files: lib/format-import/{text-pdf,geometry,measure-text-pdf}.ts, lib/calibration/{reading-items,answer-key}.ts, tests/reference-measurement.test.ts.
Interfaces: readTextPdf(bytes)는 원문을 메모리에서만 사용한다. measureTextPdf(bytes)는 저장 가능한 수치·고정 코드만 반환한다. readReadingItems/parseAnswerKey는 CLI의 메모리 경계 안에서만 사용한다.

- [x] 직접 만든 PDF로 용지·여백·2단·구분선·상자·글자 크기·회전·빈 PDF 검사를 먼저 실패시킨다.
- [x] 문항·선택지 경계, 공유 지문, 각주, 정답 표를 합성 자료로 검증한다.
- [x] 측정 불가 항목과 사유를 명시하고 원본 바이트 불변·출력 비유출을 검사한다.
- [x] 관련 단위와 전체 단위 검사 후 별도 커밋한다.

## Task 3: 결정적 CLI·실측 산출물

Files: scripts/{reference-baseline,measure-reference-layout,build-calibration}.mjs, lib/calibration/build.ts, docs/specs/mock-layout-measured.md, data/calibration/high2-reading.json, tests/reference-baseline-cli.test.ts.
Interfaces: 두 CLI는 --input-dir와 --output을 받는다. 기본 입력은 private/reference-exams이며 문제지와 정답을 쌍으로 읽는다. 출력은 엄격한 스키마를 통과한 수치·코드와 고정 설명뿐이다.

- [x] 3회 합성 입력으로 CLI 재실행 동일성, 원문·오류 비유출, 입력 파일 불변 검사를 먼저 실패시킨다.
- [x] CLI와 번호·유형별 p10~p90 집계를 구현한다. 공유 지문은 번호별에 공유하고 유형별에서는 중복 표본을 세지 않는다.
- [x] 실제 문제지·정답 3쌍을 읽어 양식 보고서와 보정 JSON을 만들고 두 번 실행해 바이트 동일성을 확인한다.
- [x] 범위·누락·사유를 보고하고 관련 검사 후 별도 커밋한다.

## Task 4: 문서·검증·핸드오프

Files: data/vocab/README.md, evals/golden/README.md, docs/handoffs/2026-11-11-w1-reference-baseline.md, package.json(명령만).

- [x] 어휘 후보 2개 이상과 공식 출처·라이선스·채택 전 조건을 기록한다. 목록 파일은 추가하지 않는다.
- [x] 골든셋 필드·교사 판정 4종·24개/hold-out 8개·이용 권한 조건만 문서화한다.
- [x] lint·tsc·unit·build·format·기존 E2E, 독립 리뷰, GitHub CI를 확인한다. 첫 원격 실행은 코드 검사 통과 후 Ubuntu 패키지 서버 DNS 오류로 브라우저 설치에 실패했으며, 기록과 최종 재실행 상태는 핸드오프·PR에 남긴다.
- [x] PR에 수용 기준·실측/미측정·검증·열린 질문을 적고, 핸드오프에 실행법·수정 파일·제약·다음 W2 지시를 남긴다.

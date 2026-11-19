# W11 텍스트 PDF 양식 가져오기 핸드오프

기준 `main`은 `8a2610b`이고 작업 브랜치는 `codex/w11-text-layout-import`다. Vercel 일시 중지와 운영 설정을 유지했다. 검증에는 합성 문항과 기존의 읽기 전용 기준 PDF를 사용했다.

## 공유 아키텍처 대비 진행 상태

| 영역 | 현재 상태 |
| --- | --- |
| W0–W4 CI·기준·문항 모델·PDF·Mock 생성 | `main`에 반영 |
| W7 홈·탐색·만들기·검토·출력 | `main`에 반영. [휴대폰 표시 순서 PR #14](https://github.com/kkm02113/mogomogo-english/pull/14)는 별도 검토 |
| W10a 강사 관찰 | PR #13으로 준비 완료. 지원되는 25문항으로 자동 리허설 완료. 실제 강사 관찰·실물 인쇄, W2b의 남은 3문항 지원 대기 |
| W11 양식 가져오기 | 텍스트 PDF 측정기, 로컬 명령, Typst 재출력 검증을 PR #15로 `main`에 반영 |
| W5·W6 내신 작업 큐 및 대량 생성 | W5 실행 방식 선택 후 이어서 진행 |
| W8·W9·W12 DOCX, 모델 실측, 채팅 도우미 | 후속 계획 |

[공유 아키텍처](https://chatgpt.com/s/cx_6afdc24762e08191be975f0efaa6225c)와 [양식 가져오기 계획](../plans/2026-10-31-academy-upgrade/08-format-import-spec.md)을 대조했다.

## 구현과 검증

- `importTextPdfLayout`은 PDF.js로 텍스트층과 벡터를 읽고, 페이지 크기·여백·단·폰트 계열·문항 표기 등을 W3의 `LayoutProfile`로 반환한다. 추출 범위는 12MiB·20쪽이며 페이지별 텍스트 항목과 그리기 명령 수에도 상한을 뒀다.
- 원본 문자열·파일명·원본 글꼴명 대신 허용된 수치·형식·자리표시자와 번호별 문항 유형 초안을 반환한다. 프로필은 출력 스키마가 검증한다. 0.7 미만의 필드는 기본값과 확인 항목으로 반환한다.
- [수치 보고서](../reports/format-import-2026-11-19.md)에 Typst 합성 20개 왕복, 기준 PDF 3개, 8쪽 처리 시간, 여백 측정 정의를 기록했다. 합성 재출력의 첫 쪽 캡처는 로컬 작업 증거 폴더의 `w11-text-layout/typst-rebuilt.png`에 있다.
- 오프라인 실행은 Node 22에서 `node --experimental-strip-types scripts/import-text-layout.mjs <pdf>`를 사용한다. 경로와 PDF 내용은 명령 결과에 포함되지 않는다.

Node 22.23.5에서 린트, 타입, 포맷, 빌드와 PDF 번들을 검사했다. 단위 322개 중 320개 통과, 별도 DB 연동 2개 생략이다. Mock 기반 Playwright E2E 131개가 통과했다.

## 후속 범위

W11에서 스캔·사진의 결정적 픽셀 측정 및 회귀 픽스처, 비교 화면의 겹쳐 보기·필드 보정, 계정별 RLS 저장과 출력 양식 선택이 남았다. 실제 강사 테스트에서는 첫 PDF까지의 시간·막힌 화면·실물 출력 상태를 기록한다. W7의 휴대폰 변경 검토는 PR #14에서 이어간다.

## PR #15 병합 검토

[PR #15](https://github.com/kkm02113/mogomogo-english/pull/15)의 최초 커밋 `24ee89c`에서 [CI를 다시 실행해 성공](https://github.com/kkm02113/mogomogo-english/actions/runs/44337258827/attempts/2)했다. 독립 코드 검토에서 재현한 다음 두 가지를 수정했다.

- 좌우 여백이 다른 2단 양식에서 실제 본문 두 단을 나누는 위치를 사용한다. 머리말 가로선의 중점과 구분선에서 근거를 얻는다. 합성 PDF에서 오른쪽 선택지 표기와 28문항의 유형 초안을 확인한다.
- 페이지 대부분을 차지하는 이미지에 머리말이나 쪽 번호만 선택되는 경우 본문 텍스트층을 기준으로 판단한다. 스캔과 혼합 문서는 각각 `NO_TEXT_LAYER`, `MIXED_TEXT_LAYER`로 표시한다.

기준 PDF 3개의 용지 크기·단 수·본문 크기·줄 간격 및 유형 추정 수가 수정 전과 같은지 재확인했다. 가이드 선이 없는 상하 여백은 확인 표시를 남긴다. 수정 커밋 `5bfd074`에서 [전체 CI](https://github.com/kkm02113/mogomogo-english/actions/runs/44393077082)가 통과했다. Ubuntu·Node 22에서 단위 324개 중 322개 통과, 기존 실DB 검사 2개 생략, Playwright E2E 131개 통과다. 빌드, PDF 번들, 린트, 타입, 포맷도 통과했다.

2026-11-19 05:55 KST에 `main`에 병합했다. 병합 커밋은 `b228718cc1416c1bbe546140ebbf6b29241a591d`이고 트리는 CI에서 검증한 `5bfd074`와 일치했다. [병합 결과의 main CI](https://github.com/kkm02113/mogomogo-english/actions/runs/44396039611)에서 병합 이후 실행을 확인할 수 있다.

병합 전후 Vercel 대시보드에서 프로젝트 일시 중지를 확인했다. [병합 커밋 배포는 차단](https://vercel.com/kkm02113s-projects/mogomogo-english/8QCmEn28Z4S9qXv8tfBNwiRFPwV3)됐다. 캡처는 로컬 작업 증거 폴더의 `w11-text-layout/`에 보관했다. `pr15-ci-rerun-success.jpg`, `pr15-final-ci-success.jpg`, `pr15-merged.jpg`, `pr15-vercel-paused-after.jpg`에서 순서대로 볼 수 있다.

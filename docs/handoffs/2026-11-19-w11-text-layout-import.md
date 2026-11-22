# W11 PDF·사진 양식 가져오기 핸드오프

기준 `main`은 `8a2610b`이고 작업 브랜치는 `codex/w11-text-layout-import`다. Vercel 일시 중지와 운영 설정을 유지했다. 검증에는 합성 문항과 기존의 읽기 전용 기준 PDF를 사용했다.

## 공유 아키텍처 대비 진행 상태

| 영역 | 현재 상태 |
| --- | --- |
| W0–W4 CI·기준·문항 모델·PDF·Mock 생성 | `main`에 반영 |
| W7 홈·탐색·만들기·검토·출력 | [휴대폰 표시 순서 PR #14](https://github.com/kkm02113/mogomogo-english/pull/14)까지 `main`에 반영 |
| W10a 강사 관찰 | 도표·안내문이 포함된 28문항 자동 리허설 완료. [실제 강사 관찰·실물 인쇄](2026-11-19-w10a-28question-session.md) 대기 |
| W11 양식 가져오기 | 텍스트 PDF(PR #15), 스캔 PDF·사진 측정(PR #16)을 `main`에 반영. 비교·보정·저장·출력 선택 대기 |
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

W11 2단계 스캔·사진 측정은 아래에 기록했다. 3단계에서는 비교 화면의 겹쳐 보기·필드 보정, 계정별 RLS 저장과 출력 양식 선택이 남았다. 실제 강사 테스트에서는 첫 PDF까지의 시간·막힌 화면·실물 출력 상태를 기록한다.

## PR #15 병합 검토

[PR #15](https://github.com/kkm02113/mogomogo-english/pull/15)의 최초 커밋 `24ee89c`에서 [CI를 다시 실행해 성공](https://github.com/kkm02113/mogomogo-english/actions/runs/44337258827/attempts/2)했다. 독립 코드 검토에서 재현한 다음 두 가지를 수정했다.

- 좌우 여백이 다른 2단 양식에서 실제 본문 두 단을 나누는 위치를 사용한다. 머리말 가로선의 중점과 구분선에서 근거를 얻는다. 합성 PDF에서 오른쪽 선택지 표기와 28문항의 유형 초안을 확인한다.
- 페이지 대부분을 차지하는 이미지에 머리말이나 쪽 번호만 선택되는 경우 본문 텍스트층을 기준으로 판단한다. 스캔과 혼합 문서는 각각 `NO_TEXT_LAYER`, `MIXED_TEXT_LAYER`로 표시한다.

기준 PDF 3개의 용지 크기·단 수·본문 크기·줄 간격 및 유형 추정 수가 수정 전과 같은지 재확인했다. 가이드 선이 없는 상하 여백은 확인 표시를 남긴다. 수정 커밋 `5bfd074`에서 [전체 CI](https://github.com/kkm02113/mogomogo-english/actions/runs/44393077082)가 통과했다. Ubuntu·Node 22에서 단위 324개 중 322개 통과, 기존 실DB 검사 2개 생략, Playwright E2E 131개 통과다. 빌드, PDF 번들, 린트, 타입, 포맷도 통과했다.

2026-11-19 05:55 KST에 `main`에 병합했다. 병합 커밋은 `b228718cc1416c1bbe546140ebbf6b29241a591d`이고 트리는 CI에서 검증한 `5bfd074`와 일치했다. [병합 결과의 main CI](https://github.com/kkm02113/mogomogo-english/actions/runs/44396039611)에서 병합 이후 실행을 확인할 수 있다.

병합 전후 Vercel 대시보드에서 프로젝트 일시 중지를 확인했다. [병합 커밋 배포는 차단](https://vercel.com/kkm02113s-projects/mogomogo-english/8QCmEn28Z4S9qXv8tfBNwiRFPwV3)됐다. 캡처는 로컬 작업 증거 폴더의 `w11-text-layout/`에 보관했다. `pr15-ci-rerun-success.jpg`, `pr15-final-ci-success.jpg`, `pr15-merged.jpg`, `pr15-vercel-paused-after.jpg`에서 순서대로 볼 수 있다.

## W11 2단계 스캔 PDF·사진

`main`의 `da9d161` 기준으로 `codex/w11-scan-layout-import`에서 진행했다. `importScanLayout`은 150dpi PDF 래스터 또는 PNG·JPEG·WebP를 받아 기울기를 보정하고 여백·단 수·단 간격·구분선을 측정한다. 용지 크기는 PDF 메타데이터 또는 사진의 A4·B4 선택에 근거한다.

결과는 `measurements`(검토할 측정 후보), `profile`(렌더러에서 읽는 양식 초안), `structure`(선택적 Mock 구조 힌트), `reviewFields`(확인 항목)다. 비교 화면에서 후보 값을 보여주고 강사가 수정·확정할 수 있도록 연결한다. 구분선이나 뚜렷한 꼬리말이 없으면 아래 여백은 미측정이다. 사진의 실제 배율과 모든 양식 필드는 확인 대상이다.

[스캔 양식 검증 보고서](../reports/format-import-scan-2026-11-19.md)에 150dpi, ±1° 기울기와 잡음을 적용한 합성 20개 결과와 로컬 재현 명령을 적었다. 단 수와 구분선 20/20, 직접 측정한 여백 73개에서 최대 오차 0.71mm다. 아래 여백 기본값을 사용한 7개는 직접 측정 기준에서 제외했다. 기출이나 실물 촬영 파일은 이 단계의 검증 입력에 사용하지 않았다.

합성 측정 캡처는 로컬 작업 증거 폴더의 `w11-scan-layout/scan-measurement.png`에 있다. Vercel은 일시 중지 상태에서 진행했다. 다음 단계는 원본 이미지를 일시적으로 보여주는 비교 화면, 필드 수정, 계정 범위 저장과 출력 양식 선택이다.

## PR #16 병합 전 재검토

2026-11-22에 최신 `main` `a8f2ef7`을 반영했다. 독립 검토에서 합성 CCITT 흑백 스캔이 빈 페이지로 처리되는 문제와 지원하지 않는 가로 용지를 래스터화한 뒤에야 거부하는 문제를 재현했다. PDF.js의 기존 번들에서 로컬 WASM 디코더를 찾게 했고, PDF의 용지 크기와 혼합 용지를 래스터화 전에 검사한다. 생성할 캔버스는 정수 크기로 환산한 뒤에도 픽셀 상한을 지킨다. 수정 전 실패한 합성 회귀 검사 두 개가 수정 후 통과했다.

합성 스캔 20개의 단 수는 20/20 일치했다. 직접 측정한 여백 73개는 ±3mm 이내이고, 아래 여백 미측정 7개에 사용하는 기본값도 합성 기준의 ±3mm 이내임을 검사한다. 미측정 값과 강사 확인 표시는 유지한다. JBIG2·JPEG 2000은 같은 로컬 디코더 경로를 사용하며, 이번 회귀 재현은 CCITT로 했다.

## PR #16 병합 결과

[PR #16](https://github.com/kkm02113/mogomogo-english/pull/16)을 `b6c5cfc`로 `main`에 병합했다. 병합 트리는 검사한 PR 커밋 `a2d9d8c`와 같았다. [최종 GitHub CI](https://github.com/kkm02113/mogomogo-english/actions/runs/44995744810)에서 단위 336개와 Playwright 136개가 통과했다. 린트, 타입, 빌드, PDF 번들, 포맷도 통과했다. 실DB 연동 2개는 생략했다. 로컬 가져오기 명령으로도 합성 CCITT PDF의 두 단과 구분선을 확인했다.

Vercel은 일시 중지 상태이며 [병합 커밋의 배포](https://vercel.com/kkm02113s-projects/mogomogo-english/4wRbN36w3JgfpsuWtmA3RGYDTJsh)는 차단됐다. 로컬 작업 증거 폴더 `pr16-merge/`에 CI 진행과 통과, PR 병합, Vercel 중지 화면을 보관한다.

다음 W11 범위는 비교·겹쳐 보기와 필드 보정, 계정별 양식 저장, 출력 시 선택이다. 실물 촬영·스캔 표본과 인쇄 배율 검증은 남아 있다.

# W3 핸드오프 — 조판 엔진 비교 이력

**현재 상태:** 사용자가 D(Typst WASM)와 ±1pt를 승인했고 PR #6은 CI 통과 후 main `d30bc70`으로 병합했다. 구현은 [새 핸드오프](2026-11-12-w3-typst-renderer.md)를 따른다. 아래는 선택 전 스파이크를 마쳤을 때의 기록이다. 선택 대기·미병합 문구는 당시 상태이며 현재 지시가 아니다.

작성일 2026-11-12. 최신 main `f27cd7fd46c0241519e1407605841542e6615f7f`에서 `codex/w3-render-engine-spike`를 만들었다. 기존 연결 작업 폴더 `/Users/kkangmay/.codex/worktrees/w0-b-cleanup-ci/web`를 재사용했다. W3 1단계 비교만 수행하며 엔진 선택 전 제품 구현은 시작하지 않는다.

## 먼저 볼 것

- `docs/decisions/render-engine.md`: 4후보 비교표·실측·추천·미측정 항목과 선택할 일.
- `docs/reports/w3-render-engine-metrics-2026-11-12.json`: 숫자와 입력/폰트 해시, PDF 구조/좌표 검사.
- `scripts/spikes/w3-render-engine/README.md`: 도구 버전과 재현 방법.
- Git 제외 `outputs/w3-render-engine/`: PDF 9개, 모든 쪽 PNG, 컨택트 시트, HTML 갤러리. 로컬 `http://127.0.0.1:3003`으로 확인했다.

추천은 **D. Typst WASM 서버 컴파일 + 생성 PDF 자체를 pdfjs로 미리보기**다. B. HTML/CSS + 헤드리스 Chromium은 CSS 유지보수를 더 중시할 때의 대안이다. **추천은 채택이 아니다. 사용자 선택을 기다린다.**

## 확인한 것과 남은 것

같은 합성 자료와 공통 프로필로 A/B/D PDF를 각 3회 생성했다. 셋 다 5문항 1쪽·28문항 7쪽·내신형 2쪽이다. 문항 앵커 누락·중복, 바깥 경계/중앙 간격 침범 0, 모의고사 원문자는 각 33개로 보존, 두 장문 묶음은 각각 같은 쪽에 유지됐다. 모든 쪽을 이미지로 확인했다. 브라우저 C는 실제 인쇄 PDF 미리보기에서 1/7/2쪽을 확인했지만 이 환경의 저장 대화상자 저장 버튼이 비활성이어서 저장 파일 크기·시간·정밀 검사는 미측정이다. 다른 엔진 파일로 대체하지 않았다.

기존 Nanum 글꼴에 원문자 glyph가 없는 것을 확인했다. Google Fonts Noto Sans Symbols(OFL) fallback을 임시 폴더에만 넣어 같은 조건으로 비교했다. 제품 글꼴/의존성/앱/API/기존 PDF·마이그레이션·생성 코드는 바꾸지 않았다. 임시 npm 도구는 프로젝트 밖이며 실제 모델·운영 DB는 호출하지 않았다.

비교 프로필은 A4 2단·9.5pt·13.5pt다. W1 기준은 다른 큰 PDF의 11.5pt와 배율 미확정이므로 최종 양식 일치나 ±1pt 수용 기준 통과가 아니다. 원본 기출은 읽거나 복사하지 않았다. 28문항의 도표·안내문 자리는 topic 길이 대체이므로 해당 유형 조판의 증거가 아니다.

실제 Linux 함수 번들, Vercel cold start, 모바일, 실물 인쇄·최종 세리프 글꼴, 모든 입력의 충돌/분할/안전성은 미검증이다. 기본 Vercel 250MB 외 5GB beta가 현재 존재하지만 이 프로젝트의 등록 여부를 확인하거나 바꾸지 않았다. 화면 일반 HTML을 PDF와 같다고 간주하지 않고 최종 생성 PDF를 미리보기로 쓰는 방향을 추천했다.

A의 내신형 5번은 발문이 앞 단 끝에 혼자 남는 시각 문제가 있다. D는 같은 긴 지문을 다음 쪽에 이어 출력하지만 이어짐 표시는 없다. 선택 후 발문+첫 줄 유지와 장문 분할 정책을 수용 기준으로 추가한다.

## 승인 뒤 이어갈 일

사용자가 A/B/C/D를 선택하기 전 멈춘다. 새 의존성·폰트 도입은 구현 PR의 사유와 사용자 승인 범위에 명시한다. D 선택 시 typst.ts/web-compiler 버전 고정·가상 JSON 전달·리소스 해제·동시성·Linux/Node22 번들 검증을 먼저 설계한다. B 선택 시 서버리스 Chromium 패키징·버전·메모리를 먼저 검증한다. 코드/스타일에 사용자 입력을 직접 끼우지 않는다.

그다음 별도 W3 구현 PR에서 `08-format-import-spec.md` §2의 LayoutProfile 전체 계약과 세 템플릿(학생용·정답표·해설), PDF 미리보기, font 라이선스, 유형별 스냅샷, 좌표 검사와 W1 미측정/허용 오차를 확정한다. W4/W7은 이번 작업에 포함하지 않았다.

## 검증·PR·배포

최종 로컬 검증(macOS arm64, Node 25.9.0):

| 명령 | 결과 |
| --- | --- |
| `npm run lint` | 통과 |
| `npx --no-install tsc --noEmit` | 통과 |
| `npm test` | 167 통과, 기존 운영 DB 검사 2개 건너뜀 |
| `npm run build` | 통과 |
| `npm run format:check` | 통과 |
| `npm run test:e2e` | 20 통과 |
| 비교 출력 + PDF signature/페이지 수/텍스트·좌표 검사 | 9개 생성·검사, 시각 검토. C 저장물 검사는 미완 |

**[스파이크 PR #6](https://github.com/kkm02113/mogomogo-english/pull/6)**를 열었다. 엔진 선택 대기이며 병합하지 않았다. GitHub Node 22 검증의 최신 결과는 [PR Checks](https://github.com/kkm02113/mogomogo-english/pull/6/checks)와 PR 본문에 기록한다. 로컬/CI 회귀 검사 결과가 Linux 함수 번들 검증을 대신하지 않는다. 별도 읽기 전용 검토에서도 Critical/Important 지적은 없었다. 폰트 해시가 다른 다운로드를 거절하는 검사도 통과했다.

Vercel 대시보드의 `This project is paused`를 다시 확인하고 캡처했다. PR #6의 자동 미리보기도 [프로젝트 중지 때문에 Blocked](https://vercel.com/kkm02113s-projects/mogomogo-english/DohmtVkpJk9ZznUbnxnsNpN1qATp)임을 확인했다. 해당 상태는 코드 빌드 실패와 구분한다. 배포·운영 환경 변수 변경·SQL 적용 없음. W2 SQL도 미적용이다.

캡처는 현재 세션의 `/Users/kkangmay/.codex/visualizations/2026/11/11/01a1c8cf-9871-7113-ba64-c8efc60e16da/`에 `w3-engine-comparison-2026-11-12.jpg`, `w3-vercel-paused-2026-11-12.jpg`, `w3-vercel-preview-blocked-2026-11-12.jpg`로 남겼다. 저장소에는 포함하지 않는다.

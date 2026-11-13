# W3 핸드오프 — Typst WASM 구현 이력

**최신 상태(2026-11-13):** 사용자가 PR #7의 재검토·CI 재실행·문제없으면 병합을 승인했다. 현재 상태와 다음 작업은 [병합 핸드오프](2026-11-13-w3-pr7-merge.md)를 따른다. 아래는 구현 종료 당시 기록이며 미병합/승인 범위 문구는 당시 상태다.

2026-11-12. 사용자가 D 선택·PR #6 검토 후 병합·W3 구현 PR 작성을 승인했고, 양식 크기·간격 허용 오차 ±1pt도 승인했다. PR #6은 exact-head 검토와 CI #13 통과 후 main `d30bc70b7e2c2c334bb2bfb51fdc2705a7c7a489`으로 병합했다. main CI #14도 통과했다. 그 main에서 `codex/w3-typst-renderer`를 시작했다. 기존 연결 작업 폴더를 재사용했다.

## 현재 작업

학생용·빠른 정답표·교사용 해설을 `LayoutProfile`로 출력하며, 같은 PDF 바이트를 미리보기와 다운로드에 사용한다. 구현과 로컬 검증·독립 재검토를 마쳤다. 구현 PR 병합과 W4 시작은 이번 승인 범위에 없다. 최신 PR 링크와 GitHub CI 결과는 아래 PR 항목에 갱신한다.

- `lib/render/{profile,defaults,types,segments,document}.ts`: 08 §2 계약과 기본값, 순수 문서 투영. 학생용에 정답·해설·근거를 싣지 않는다.
- `lib/render/{handler,server}.ts`, `typst-worker.mjs`, `templates/main.typ`, `app/api/render/route.ts`: 검증과 출력 게이트, 요청별 WASM. 동시2개·대기큐 없음·20초·PDF10MB 제한. 취소/실패/성공 때 종료를 기다려 슬롯을 반환한다. 사용자 문장은 가상 JSON 문자열이며 코드로 실행하거나 로그/파일/외부로 보내지 않는다.
- `components/{print-preview-dialog,pdf-pages,print-options}.tsx`, `lib/render/client.ts`: 세 출력 탭·로컬 인쇄 설정·PDF.js canvas. 늦은 응답/그리기와 URL을 정리하며, 설정 변경/닫기/로그아웃 후 이전 결과를 폐기한다. 다운로드는 표시한 응답 바이트다.
- `scripts/render-qa.mjs`, `render-qa-metrics.mjs`, `inspect-render-pdf.py`, `verify-render-bundle.mjs`: 합성 PDF·좌표/텍스트·W1 비교·Next 추적 검사. 출력물은 Git 제외 `outputs/w3-implementation/`에만 둔다.
- `tests/render-*.test.ts`, `render-preview.spec.ts`, `snapshots/render-types.json`: 실제 WASM·26유형·경계/흐름·실제 PDF UI 회귀 검사.

새 직접 의존성은 D에 필요한 `@myriaddreamin/typst.ts@0.7.0`, `@myriaddreamin/typst-ts-web-compiler@0.7.0` 두 개(Apache-2.0)다. D 선택 승인 범위로 추가했으며 PR에 사유를 명시한다. 기존 pdfjs-dist를 재사용한다. NanumMyeongjo/NanumGothic Bold/Noto Sans Symbols는 OFL·출처 커밋·해시를 동봉했다. 원본 기출 폰트/문장/이미지는 복사하지 않았다.

## 검증

로컬 macOS arm64·Node25.9.0에서 확인했다. CI는 Ubuntu·Node22다.

| 명령 | 로컬 결과 |
| --- | --- |
| `npm run lint` | 통과, 경고 없음 |
| `npx --no-install tsc --noEmit` | 통과 |
| `npm test` | 총207: 205통과·실패0·기존 운영DB검사2건너뜀 |
| `npm run build` | 통과 |
| `npm run format:check` | 통과 |
| `npm run test:e2e` | 생산 서버에서27통과 |
| `npm run verify:render-bundle` | 266파일·42,697,251바이트, 필수자산 포함, <250,000,000 |
| `node --experimental-strip-types scripts/render-qa.mjs` | 대표7PDF·21쪽, 경계/중앙간격초과0·정답유출/브랜드0 |
| PDF 도구 런타임에서 `scripts/inspect-render-pdf.py` | 유형26개 포함33PDF·47쪽, 종이경계초과glyph0·컨택트시트3개 |

생산 E2E의 공개 Supabase 값은 localhost 합성 값이며 모델 설정은 빈 값이다. 기존 Origin 검사는 그대로이고 테스트 주소/합성 쿠키를 localhost로 통일했다. 운영 환경 변수·계정·DB에 연결한 검사가 아니다. 로컬 재현은 CI의 build와 Playwright 환경을 함께 따른다.

실제 PDF 26유형 스냅샷은 숫자/텍스트/도형을 비교한다. W1 직접 비교8항목은±1pt 이내, 구조코드5항목은 일치한다. 다른 용지/내용의 여백·빈도와 기준 역할 미측정은 비교 불가·미측정으로 보존했다. 자세한40항목 표와 숫자는 [검증 보고서](../reports/w3-render-implementation-2026-11-12.md)와 같은 이름의 JSON을 본다. A4기본·JIS B4선택이며 기준 PDF의 실물 배율을 안다고 주장하지 않는다.

## PR·배포·다음 작업

구현 PR: [#7](https://github.com/kkm02113/mogomogo-english/pull/7), 열림·미병합. GitHub CI는 [PR Checks](https://github.com/kkm02113/mogomogo-english/pull/7/checks)에서 최신 커밋을 확인한다. 최초 실행은 #15이며 실행 결과는 PR 본문에도 갱신한다. 독립 최종 검토: 중요3건을 실제PDF 재현으로 수정했고 재검토에서 추가 차단 결함 없음. 제목/부제0.60pt간격, 개행 정규화, 넓은 답의3·5·10열 검사도 확인했다. 학생 정보란·구분선 추가 수정도 재검토15/15통과, 차단 결함 없음.

Vercel 대시보드에서 `This project is paused`를 확인했고, PR #7의 자동 미리보기도 [프로젝트 중지로 Blocked](https://vercel.com/kkm02113s-projects/mogomogo-english/7dvfAZFsDzGxERMgRfX9fszFSPYt)임을 확인·캡처했다. 배포/Resume/Redeploy 명령, 운영 환경 변수 변경, 운영 SQL, 실제 모델 호출은 하지 않았다. W2 SQL도 여전히 미적용이다. 로컬 함수 추적은 실제 Vercel cold start·메모리·배포 성공을 증명하지 않는다.

캡처 위치: `/Users/kkangmay/.codex/visualizations/2026/11/11/01a1c8cf-9871-7113-ba64-c8efc60e16da/`. `w3-student-pdf-preview-2026-11-12.jpg`, `w3-answer-key-preview-2026-11-12.jpg`, `w3-teacher-preview-2026-11-12.jpg`, `w3-implementation-vercel-paused-2026-11-12.jpg`, `w3-implementation-pr7-vercel-blocked-2026-11-12.jpg`와 `w3-e2e/`의390px캡처를 남겼다. 캡처/PDF는 저장소에 넣지 않는다.

다음은 구현 PR의 코드·CI·합성 학생용6쪽/정답표1쪽/해설9쪽을 검토하는 일이다. 실물 프린터 배율·강사 인쇄 검수·미측정 역할 확인이 남아 있다. 이후 사용자가 병합을 지시하면 main 반영 후 다음 WP를 시작한다. W4/W7/W11 구현은 포함하지 않았다.

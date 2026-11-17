# W7 1단계: UI 구조 분리 검증

## 범위

최신 main `94acc03013b8debef71546d4ca6adea82cf2bd80`에서 `codex/w7-ui-structure`를 시작했다. `06-work-packages.md` W7과 `07-codex-prompts.md` W7에 따라 **구조 분해, 디자인 변경, 새 화면을 별도 PR**로 진행한다. 이번은 첫 구조 PR이다. W7 전체 완료 보고서가 아니다.

- 기존 `app/page.tsx` 1,215줄을 App Router 공유 layout과 `components/workspace/`의 단일 책임 파일로 분리했다. 신규 컴포넌트·훅 파일은 모두 250줄 미만이다.
- `/`, `/mock/new`, `/exams`, `/exams/[id]`, `/exams/[id]/print`, `/references`, `/guide`를 제공한다. `/`는 이번 구조 PR에서 기존 작성 화면을 유지한다.
- AccountProvider가 세션과 accountEpoch를 소유한다. 성공한 로그아웃은 epoch를 무효화하고 하위 작업 공간을 새로 만들어 입력·목록·검토·미리보기를 제거한다. 실패한 로그아웃은 과거 응답을 거부하면서 생성 제어와 목록 조회를 복구한다.
- 탭의 sessionStorage에 초안을 저장한다. 세션 확인 전에는 복원하지 않고 소유 계정이 다르면 버린다. 손상·사용 불가 저장소는 편집을 막지 않는다. 명시적으로 로그인하러 간 guest의 초안은 기존 로그인 핸드오프를 유지한다.
- 검토와 경고 확인 없이 print URL을 직접 입력해도 PDF를 요청하지 않는다. 현재 시험지를 삭제하면 해당 초안도 비운다.
- 기존 JSX·CSS·문구, API 응답, 생성·조판 로직, 의존성을 유지했다. ESLint는 생성된 Playwright 보고서·출력·비공개 자료를 검사 대상에서 제외해 E2E 뒤에도 재실행할 수 있다.

## 검증

Node **22.23.5**, macOS에서 생산 빌드와 가짜 Supabase 설정을 사용했다. 실제 모델 호출, 운영 SQL, Vercel 배포·운영 환경 변수 변경은 하지 않았다.

| 명령 | 결과 |
| --- | --- |
| `npm run lint` | 통과 |
| `npx tsc --noEmit` | 통과 |
| `npm test` | 총 286개, 284 통과, 기존 DB 연동 2 생략, 실패·취소 0 |
| `npm run build` | 통과, 신규 경로 생성 확인 |
| `npm run format:check` | 통과 |
| `npm run verify:render-bundle` | 266파일, 42,697,998바이트, worker/글꼴 확인, 250MB 미만 |
| `npx playwright test` | **43개 통과**: 기존 27개 + 신규 16개 |

시스템 기본 Node 25 대신 일시적인 Node 22 실행 경로로 같은 명령을 실행했다. 예: `npx --yes --package=node@22 -c 'npm test'`. 중첩 npx는 npm 옵션 충돌이 있어 tsc/Playwright는 같은 Node 22 아래의 `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/@playwright/test/cli.js test`로 실행했다.

신규 E2E는 실제 클라이언트 UI와 라우팅을 실행하고 외부 세션·데이터 API만 가짜 응답으로 대체한다. 작성 초안·검토 표시 복원, 뒤로 이동, print URL, 계정 변경, 로그아웃 뒤 늦은 목록, 알 수 없는 ID, 저장소 실패·손상, 로그아웃 실패 후 생성/목록 복구, 현재 시험지 삭제, 로그인 핸드오프를 검사한다. 기존 모바일·로그아웃·사진·PDF 동일 바이트·v2 저장 시나리오도 모두 통과했다.

URL/복원 테스트의 기존 main 실패를 먼저 확인했다. 로그아웃 실패 후 제어/목록 복구, 삭제 후 초안 무효화, 로그인 후 복원도 실패를 재현한 뒤 수정했다. 생성물 재검사에서 발생한 ESLint 보고서 파일 오류와 옛 `.next/dev/types`의 삭제된 page 경로는 소스 회귀와 구분했다.

로컬 상세 로그는 Git 제외 `outputs/w7-ui-structure/`의 `baseline-unit.log`, `routing-red.log`, `account-red.log`, `deletion-red.log`, `login-deletion-red.log`, `checks-final.log`, `build.log`, `e2e-final.log`에 있다. 독립 검토 회귀의 실패는 `review-red.log`, 목록 재열기의 실패는 `reopen-red.log`에 별도로 남겼다. 의도적인 PDF 실패/취소 경로 로그와 Playwright 색상 환경 경고는 테스트 실패가 아니다.

## 화면 확인

Chrome에서 1366×768 작성 화면과 390×844 검토 화면을 확인했다. 검토 제목을 수정하고 같은 URL을 새로고침했을 때 제목이 복원되고 미검토 PDF 버튼이 비활성임을 확인했다. 기존 모바일 검사에서는 360·390·430px에서 가로 넘침이 없다.

실제 캡처는 Git 제외 경로 `/Users/kkangmay/.codex/visualizations/2026/11/11/01a1c8cf-9871-7113-ba64-c8efc60e16da/`에 있다.

- `w7-before-structure-2026-11-17.jpg`
- `w7-structure-desktop-2026-11-17.jpg`
- `w7-structure-mobile-2026-11-17.jpg`

## 후속 PR에 남긴 W7 기준

두 모드 홈과 마지막 모드 순서, PC/하단 5탭, 디자인 토큰·글자/터치 영역·data-primary 규칙, 새 모의고사 구성표·학교/작업 화면, PC 2단·휴대폰 한 문항 검토·필터/키보드/150문항 성능, 출력 화면 개편은 아직 구현하지 않았다. 04 §8.2 전체와 §9 전체를 이번 PR 완료 기준으로 표시하지 않는다. aiReady의 키 중심 안내도 후속 UI 단계에 남아 있다.

`private/ui-reference/`의 개인 캡처는 현재 작업 폴더와 원본 main 폴더에서 찾지 못했다. 참고 앱 위치·버전의 대조는 미실행이며 후속 디자인에는 06 W7의 명시적 대안인 04 §4.2를 따른다. 앱 색·아이콘·일러스트·문구를 복제하지 않는다. W5/W6가 필요한 학교·작업 기능을 작동하는 것처럼 표시하지 않는다.

## 독립 검토

원본 main부터 구현 커밋 `3713f7f`까지 독립 검토에서 Important 2건을 확인했다. 이후 각 동작을 실패하는 브라우저 회귀로 먼저 재현해 수정했다.

1. 시험지 A→B→브라우저 뒤/앞 이동에서 A의 편집을 서버 저장본으로 덮거나 미저장 생성본을 잃는 문제. 계정별 초안을 시험지 ID마다 보존하고 라우트 복원 때 우선 사용한다. 삭제는 해당 ID의 초안도 제거한다. 저장 시험지와 미저장 생성 시험지, 새로고침과 목록 재열기를 확인한다.
2. HTTP/네트워크 세션 조회 실패를 guest로 취급해 이전 계정 초안을 지우는 문제. 계정이 확인되지 않으면 내용은 숨기고 저장소를 읽거나 덮어쓰지 않는다. 재연결 후 새로고침으로 같은 계정 초안을 복구한다.

검토 범위 결정: 후속 W7 디자인·새 화면은 명시적 PR 분할을 따른다(이번 PR만으로 W7 전체 수용 기준을 충족하지 않음). 인쇄 옵션은 기존 테스트가 요구하는 닫기/재열기 시 초기화를 유지한다(옵션 지속 보관은 제공하지 않음). 탭 사이 인증 동기화는 신규 회귀가 확인되지 않은 기존 동작으로 이번 변경 범위에 추가하지 않았다(검증 범위는 현재 탭의 계정 경계). 저장소 사용 불가 시 편집을 허용하고 새로고침 보관은 보장하지 않는다(기기 저장소의 실제 제약). 이번 검토에서 별도 Minor 항목은 없었다.

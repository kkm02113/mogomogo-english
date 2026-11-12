# W2 핸드오프 — 문항 모델 v2와 유형 레지스트리

작성일: 2026-11-12. W2만 수행한다. Vercel 중지 유지, 운영 SQL·환경 변수 변경·실제 모델 호출 없음.

## 이어받을 위치

- 저장소: https://github.com/kkm02113/mogomogo-english
- 브랜치: `codex/w2-exam-v2-registry`, 시작 main: `893f99502be233a9b269048297dba8f2fa4eac68` (W1 PR #4 병합).
- 작업 폴더: `/Users/kkangmay/.codex/worktrees/w0-b-cleanup-ci/web`. 폴더 이름과 현재 WP는 다르다.
- PR: [W2 PR #5](https://github.com/kkm02113/mogomogo-english/pull/5). 최초 작업은 PR 생성까지였다. 이후 사용자 요청으로 PR #5를 다시 검토하고 CI를 재실행해 문제가 없으면 main에 병합한다. 최종 병합 상태·커밋과 main CI는 PR 본문을 정본으로 확인한다. 원격 CI의 커밋별 최종 결과는 [PR #5 Checks](https://github.com/kkm02113/mogomogo-english/pull/5/checks)와 PR 본문에 기록한다.

## 구조와 진입점

| 영역 | 진입점 | 계약 |
| --- | --- | --- |
| 유형 레지스트리 | `lib/question-types/index.ts` | 새 읽기 유형 20종. 각 파일의 schema·label·stemTemplate·defaultPoints·promptFragment |
| 구조 문항 | `lib/domain/annotations.ts`, `lib/domain/metadata.ts` | 지문 text와 mark/style 분리, 근거 위치, 난이도·독립검증·출처·성취기준 |
| 시험지 v2 | `lib/domain/exam-v2.ts`, `exam-validation.ts` | settings·여러 passages·groups·최대 60문항, ID·번호·참조·근거 범위 검사 |
| 구버전 호환 | `lib/domain/legacy.ts`, `exam-view.ts`, `question-view.ts` | v1 읽기 변환, 기존 편집용 뷰, 저장 시 canonical v2 복원 |
| 기존 코드의 진입점 | `lib/exam.ts` | 기존 생성 파서·유형 선택 목록 유지, canExport·뷰 어댑터 제공 |
| API·저장 | `lib/domain/exams-handler.ts`, `lib/exam-store.ts`, `app/api/exams/route.ts` | 인증 → readBody(2MB·Origin) → strict schema → canonical v2 RPC. 목록 300개 |
| 추가 SQL | `supabase/migrations/20261112_01_exam_v2.sql` | 소유자별 300개 한도, 잠금·권한 유지, 자료 승인 시 기존 grade 보존 |

새 native typeId: `purpose`, `mood_change`, `claim`, `implied_meaning`, `gist`, `topic`, `title`, `content_mismatch`, `grammar`, `vocab_context`, `blank`, `irrelevant`, `order`, `insertion`, `summary`, `long_title`, `long_vocab`, `long_order`, `reference`, `long_content_mismatch`.

선택지는 5개, 정답은 1~5 정수, 배점은 2 또는 3이다. 유형별 밑줄·빈칸·원문자·삽입 위치·순서 부분·요약 구조를 검사한다. 선언하지 않은 키를 조용히 지우지 않고 입력 오류로 거절한다. legacy는 별도 명시 유형이고 기존 6유형과 문자열 답안을 보존한다.

## 적용 전 확인

새 SQL은 **아직 적용하지 않았다**. 사용자가 스테이징에서 적용·검증한 뒤 운영에 적용한다. DB의 기존 8개 마이그레이션과 데이터는 변경하지 않았다. 자료 승인은 기존 grade를 유지하며, 과거에 이미 2로 덮인 학년을 추정해 복구하지 않는다.

DB 검증 시 두 계정으로 목록·삭제·ID 충돌, 300번째 새 저장과 301번째 거절, 한도에 도달한 기존 시험지 수정, 동시 저장, grade 1·3 자료 승인 유지, 승인/삭제 경쟁을 확인한다. 새 SQL이 적용되기 전에는 기존 DB 한도 30개가 계속 적용된다. API는 v1/v2를 받지만 저장 RPC는 canonical v2만 쓴다.

실제 운영 DB를 호출하는 기존 검사 2개는 수행하지 않는다. 새 API 왕복 검사는 실제 핸들러와 저장 모듈을 호출하되 DB는 호출자별 합성 저장소다. SQL 검사는 정적 계약과 이전 파일 해시 검사이며 실제 PostgreSQL 실행을 대체하지 않는다.

## 현재 호환 범위

- 구버전 예시 6문항은 표시 내용·답안·검토 상태를 유지한다. 새 기본 번호는 18, legacy 변환은 1부터다.
- 화면 디자인과 생성 프롬프트는 유지했다. API 응답은 편집용 뷰로 바꾸고 저장 전에 canonical로 변환한다. sourceV2는 클라이언트 전용이며 저장 JSON에는 없다.
- native의 given·parts·summary·marks·메타데이터는 보기·수정·재저장 왕복에서 보존된다. 현재 평면 편집기로 구조를 복구할 수 없는 native 본문 수정은 거절한다. 문항의 일반 발문·정답·해설 등은 수정할 수 있다.
- 현재 미리보기/PDF는 기존 렌더러다. native 구조의 실제 밑줄·상자·그룹 안내·배점 조판 완성은 W3 범위이며 W2의 스키마 검증 통과가 출력 양식 완성을 의미하지 않는다.
- 모든 문항 검토와 경고 확인 전 출력 잠금은 유지된다. 수정하면 관련 검토/경고 확인이 해제된다. 로그아웃 시 비공개 데이터와 늦은 응답 복원 방어도 유지한다.

## 구현 중 판단

1. 25개 읽기 문항 위치는 중복 유형을 합치면 20 typeId다. 명세의 25·27·28번은 제외한다. 위치 수를 유형 수로 해석하면 중복 ID를 새로 만들게 된다.
2. 기존 6유형은 native 구조로 의미를 추정하지 않고 legacy로 보존한다. native로 자동 승격하는 작업은 남는다.
3. 현재 화면의 API·저장 어댑터만 최소 변경했다. 구조 본문 편집 지원은 후속 편집기에서 해결해야 한다.
4. 시험지 최대 60문항, JSON 2MB, 사용자당 저장 300개로 제한했다. 더 큰 문서나 이후 150문항은 한도 변경이 필요하다.
5. 미완성 초안은 저장 스키마와 별도로 읽는다. 빈 필드를 복원하되 고치기 전에는 저장·출력이 허용되지 않는다.
6. legacy의 독립 60개 문항 지문과 선택적인 원본을 보존하려고 passages는 61개를 허용한다. 기존 UI/PDF에 유효 문항 번호를 연결했으며 native 실제 조판은 W3에서 해야 한다.

## 검증 기록

구현 중 정상·비정상 유형별 픽스처, 60문항 API 왕복, 미완성 초안, 구버전 예시와 native 필드 보존 검사를 실패 재현 후 통과시켰다. 최초 PR 생성 시 로컬 검증: lint, tsc, 단위, build, format, E2E 모두 통과했다. 단위 167개 중 165개 통과·운영 DB 검사 2개 건너뜀, Chromium E2E 20개 통과. 로컬 Node는 v25.9.0이며 원격은 Ubuntu/Node 22 CI다. 모바일 경고 번호가 시작 번호 18을 따르지 않는 결함을 브라우저에서 실패 재현한 뒤 수정했다. 독립 리뷰의 중요 지적 4건은 아래와 같이 수정했다. 원격 Ubuntu/Node 22의 커밋별 결과와 Vercel 중지에 따른 배포 차단은 위 PR Checks·PR 본문을 정본으로 확인한다.

합성 v2 모바일 검토 화면과 Vercel 중지 배너를 캡처했다. 캡처는 로컬 시각 자료 폴더에 보관하고 저장소에는 넣지 않는다.

## 독립 리뷰 후 수정

새 컨텍스트의 읽기 전용 리뷰에서 중요 4건을 확인했다. `tests/exam-review-regressions.test.ts`의 5개 검사가 수정 전 모두 실패·수정 후 모두 통과했고, 전체 단위 165개 통과·기존 운영 검사 2개 건너뜀을 확인했다. 남긴 사소한 지적은 없다.

- 공유 passages에만 밑줄·빈칸·표식이 있는 문항을 참조만으로 저장할 수 있도록 전체 시험지에서 구조를 해석한다. malformed 공유 구조는 저장·출력을 거절한다. 레지스트리의 문항 단독 검사는 passageId의 외부 본문까지 검증하지 않으므로 저장 시 반드시 examV2Schema를 사용한다.
- 현재 평면 편집기가 공유 지문에서 상속한 구조를 무시하고 무표식 본문으로 덮지 못하도록 거절한다.
- 근거 위치는 화면과 같은 유효 본문을 사용한다. `lib/domain/question-body.ts`가 단일 기준이다. 일반 문항은 local segments 우선, 없으면 공유 passage다. 위치는 표식을 제외한 text의 UTF-16 기준이다. 순서 문항은 given과 A~D 부분의 본문을 두 줄바꿈으로 연결하고 라벨을 제외한다. 삽입은 given 뒤 두 줄바꿈과 본문이며, 요약은 원 지문만 근거 본문이다. W4의 근거 계산도 이 함수를 사용해야 한다. 다른 기준을 쓰면 위치가 어긋난다.
- 요약문은 정확히 두 개의 (A)/(B) 빈칸 표식만 허용한다. 빈칸 외 중복·추가 표식도 거절한다.

리뷰 경계에 대한 판단: native 실제 PDF 품질은 W3, 생성 연결·모델 품질은 W4 이후, legacy 자동 승격은 별도 작업이다. 현재 한도는 유지한다. 운영 접근 없이 실제 PostgreSQL·RLS·동시성 통과를 주장하지 않으며 스테이징에서 사용자가 확인한다. 새 의존성이 없어 적합성 승인은 필요하지 않다. 이 경계를 생략하면 native 출력·생성 완성 또는 운영 DB 검증까지 끝났다고 오해할 수 있다.

## 병합 전 재검토 — 2026-11-12

사용자가 PR #5 검토·CI 재실행·조건부 main 병합과 핸드오프 갱신을 요청했다. 기존 커밋 `cbbc0cb`의 CI #9 Quality checks 작업을 명시적으로 재실행했다. 미해결 GitHub 리뷰 스레드는 없었다. 새 읽기 전용 검토에서 중요 2건을 추가로 확인하고 수정했다.

- 공백뿐인 native 본문·근거가 검토·저장·출력 검사를 통과했다. 본문 전체의 유효 텍스트와 근거 인용을 검사하고, 의미 있는 Segment 사이의 공백 구분자는 유지했다. 공유 본문도 같은 검사를 거친다. 순서 문항의 본문은 segments 대신 given/parts를 사용하므로 해당 구조 규칙은 유지한다.
- v1에서 저장할 수 있던 보기의 내부 공백 차이를 새 native 규칙으로 중복 처리해, 그 행 하나 때문에 목록 전체가 400이 됐다. legacy에는 기존 trim·소문자 비교만 적용하고 native에는 내부 공백 정규화를 계속 적용한다. 기존 보기 내용은 변경하지 않는다.

두 회귀 검사는 수정 전 각각 검토/출력 허용과 목록 HTTP 400을 재현했고 수정 후 통과했다. 실제 API GET에 일반 행과 해당 구버전 행을 함께 넣고 둘 다 반환되는지, legacy POST 재저장, native 중복 거절을 확인했다. 브라우저 검사에도 공백 본문·근거의 검토 거절과 PDF 잠금을 추가했다. 코드 수정 후 로컬 lint·tsc·unit·build·format·E2E를 모두 다시 통과했다. 단위 169개 중 167개 통과·기존 운영 DB 검사 2개 건너뜀, Chromium E2E 20개 통과다. 원격 CI와 병합 결과는 위 PR Checks·PR 본문에 기록한다. Vercel 중지와 SQL 미적용은 유지한다.

## 다음 단계

W2는 PR #5로 main `f27cd7f`에 병합됐고 main CI #11도 통과했다. 이어지는 W3 비교·선택 대기 상태는 [W3 핸드오프](2026-11-12-w3-render-engine-spike.md)를 본다. 아래는 W2 종료 시 안내다.

PR #5의 최종 병합 상태와 main CI를 위 링크에서 확인한다. 다음 WP는 W3이며 바로 구현하지 않는다. `07-codex-prompts.md`의 W3 블록부터 진행한다. 렌더 엔진 후보 비교표를 만든 뒤 사용자 선택을 기다려야 한다. W1의 미측정 양식 항목·허용 오차와 어휘 목록 미승인(null)은 그대로 남아 있다.

# W2 문항 모델 v2·유형 레지스트리 실행 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 구조 문항 레지스트리와 v2 시험지 저장 경로를 만들고 기존 예시 호환·60문항 왕복·출력 잠금을 검증한 PR과 핸드오프를 남긴다.

**Architecture:** 승인된 academy W2 명세를 구현한다. 새 모의고사는 유형별 엄격한 스키마를 사용하고 저장의 단일 형식은 ExamV2다. 기존 6유형은 추측해 재분류하지 않고 명시적 legacy 문항으로 변환한다. 기존 화면에는 클라이언트 전용 호환 뷰를 제공하고 저장 전에 canonical v2로 복원해 구조·메타데이터를 보존한다.

**Tech Stack:** 기존 TypeScript, zod, node:test, Supabase RPC, Playwright. 새 의존성 없음.

**Spec:** AGENTS.md, docs/plans/2026-10-31-academy-upgrade/{00-README,02-mock-exam-spec(§2·3),06-work-packages(W2),07-codex-prompts(W2)}. rev1의 선택 verification/provenance/standardCodes 저장 호환도 보존한다.

## Global Constraints

- 최신 main `893f99502be233a9b269048297dba8f2fa4eac68`에서 `codex/w2-exam-v2-registry` 시작. W2 PR만 만들고 병합하지 않는다.
- Vercel 중지 유지. 배포·운영 환경 변수 변경·운영 SQL·실제 모델 호출 없음. `.env*` 읽기·출력 금지.
- 마이그레이션은 새 파일 1개만 추가한다. 기존 SQL·생성 프롬프트·화면 디자인은 변경하지 않는다.
- 25·27·28번을 제외한 25문항 위치는 중복을 합치면 20 typeId다. 별도 legacy 호환 스키마는 청사진의 새 유형으로 세지 않는다.
- 문항은 60개까지, 저장 시험지 목록은 300개까지. API 본문은 readBody의 Origin·크기 검사(2MB)를 거친다.
- 모든 문항 검토와 모든 경고 확인 전 출력 금지를 유지한다. 원문 기출·새 어휘 파일·새 의존성을 추가하지 않는다.

## Review Focus

- 표시·배열·요약 구조가 잘못된 문항, 중복/누락된 mark index와 선택지를 저장하지 않는가.
- 구버전과 새 구조를 왕복할 때 type별 필드·검증/출처/성취기준이 사라지거나 문자열 표시로 퇴행하지 않는가.
- 공유 지문·그룹·문항 ID와 번호가 충돌하거나 고아 참조가 생겨도 저장/출력을 허용하지 않는가.
- 호환 화면의 수정이 구조 메타데이터를 조용히 지우지 않고, 지원하지 않는 구조 본문 수정은 실패로 드러나는가.
- 인증·Origin·본문 크기·다른 계정 ID·로그아웃 지연 응답 방어와 경고 확인 상태가 유지되는가.

## Task 1: 공통 계약과 유형 레지스트리

Files: lib/domain/{annotations,metadata}.ts, lib/question-types/{common,validators,index,legacy,<20 typeId>}.ts, tests/{fixtures/question-v2,question-types.test}.ts.
Interfaces: questionSchema는 typeId에 따른 strict union, registry는 schema·지시문 템플릿·기본 배점·유형명·promptFragment를 제공한다. Segment는 text·구조 mark·style을 분리한다.

- [x] 20개 유형마다 정상 2개·비정상 2개 이상의 합성 픽스처 검사와 중복 mark/보기·빈칸·배열·요약 경계 실패 검사를 먼저 작성한다.
- [x] `node --experimental-strip-types --test tests/question-types.test.ts`가 모듈 부재/잘못된 구조에서 실패함을 확인한다.
- [x] 5지 객관식 공통 계약, 유형별 구조 규칙, 별도 legacy 스키마를 구현한다. metadata는 명시한 키만 보존하고 미지의 키는 거절한다.
- [x] 관련 검사·타입·린트 통과 후 커밋한다. Expected: 유형별 정상 통과/비정상 거절, 전체 단위 실패 0.

## Task 2: ExamV2 그래프와 출력 잠금

Files: lib/domain/{exam-v2,exam-validation}.ts, tests/exam-v2.test.ts.
Interfaces: ExamV2는 schemaVersion 2, settings, passages, groups, questions, 기존 시험지 메타데이터를 가진다. canExportV2(unknown):boolean은 스키마·그래프·검토·경고를 모두 검사한다.

- [x] 여러 지문·공유 그룹·60문항/61문항, 고아 참조·중복 ID/번호·경고·evidence 범위 실패를 먼저 검사한다.
- [x] 엄격한 스키마와 그래프 검사를 구현한다. 기본 설정은 학년 2·A4·2단·18번 시작·배점 표시다.
- [x] 검토 false/미확인 경고/구조 오류는 출력 불가, 모두 확인하면 출력 가능함을 검증한다.
- [x] 관련 검사와 전체 단위 통과 후 커밋한다. Expected: 60문항 허용, 61문항/잘못된 참조 거절.

## Task 3: v1 변환과 기존 화면 호환

Files: lib/domain/{exam-v1,legacy,legacy-segments,exam-view}.ts, lib/exam.ts, app/page.tsx(데이터 입출력 연결만), tests/legacy-exam.test.ts.
Interfaces: toExamV2(input)는 v1/v2/호환 뷰를 canonical v2로 만든다. toExamView(input)는 기존 편집 필드와 클라이언트 전용 sourceV2를 제공한다. lib/exam.ts는 기존 생성 parser·유형 선택 목록을 유지한다.

- [x] 기존 sample 6유형의 표시·답안·검토·경고, 문항 수정·재저장·구조 필드 보존 검사를 먼저 작성한다.
- [x] 읽기 변환은 결정적 ID를 사용한다. v1 표시 기호는 Segment mark로 분리하며 원래 표시를 재구성할 수 있게 한다.
- [x] native의 given/parts/summary/marks는 뷰를 거쳐도 보존한다. 평면 편집기로 복원할 수 없는 구조 본문 변경은 거절하고 canExport를 false로 만든다.
- [x] API 응답 뷰 연결과 저장 직전 v2 변환만 app/page에 연결한다. 레이아웃·문구·생성 프롬프트는 유지한다.
- [x] 기존 시험지·생성·PDF 검사와 전체 단위 통과 후 커밋한다. Expected: v1 예시가 열리고 저장 페이로드는 v2, 필드 손실 0.

## Task 4: API·저장소·추가 전용 마이그레이션

Files: lib/domain/exams-handler.ts, lib/exam-store.ts, app/api/exams/route.ts, supabase/migrations/20261112_01_exam_v2.sql, tests/{exam-store,exam-v2-api,exam-v2-migration}.test.ts.
Interfaces: createExamHandlers(dependencies)는 인증·readBody·failure를 유지한다. listExams는 v1을 읽어 v2로 반환하고 saveExam은 v2만 RPC에 전달한다. JSON API는 native v2와 기존 v1 입력을 받아 v2로 정규화한다.

- [x] 실제 handler→store→호출자별 합성 저장소→GET 경로로 60문항/여러 지문과 모든 type별 metadata 왕복 검사를 먼저 실패시킨다.
- [x] 미지의 키·미지원 유형·Origin·2MB 상한·인증 실패에서 쓰기 0회, quota 오류 문구 300을 검사한다.
- [x] 단일 새 SQL 파일에서 save_exam의 300개 상한·소유자 잠금·security definer/search_path/권한을 보존하고, 승인 RPC는 기존 grade를 유지한다.
- [x] 새 SQL의 보안·쿼터·grade 계약과 이전 마이그레이션 불변을 확인한다. 운영 DB 적용은 하지 않는다.
- [x] 관련 검사와 전체 단위 통과 후 커밋한다. Expected: canonical 60문항 저장/읽기 내용 일치, 실패 입력 저장 0회.

## Task 5: 회귀 검증·PR·핸드오프

Files: tests/exam-v2.spec.ts, docs/handoffs/2026-11-12-w2-exam-v2-registry.md, 기존 W1 핸드오프의 다음 단계 링크.

- [x] 합성 v2 저장 시험지 재열기·기본 수정·v2 재저장·출력 잠금과 로그아웃을 브라우저에서 검사한다. 화면은 390px에서도 기존 동작을 유지한다.
- [x] lint → tsc → unit → build → format → E2E를 검증한다. build와 tsc/E2E는 `.next` 충돌을 피하도록 순차 실행한다.
- [x] 브랜치 전체를 독립 리뷰하고 중요 지적은 실패 재현→수정→전체 단위 검증한다. Vercel 중지·로컬 합성 화면을 캡처한다.
- [x] PR #5에 수용 기준·검증·legacy/뷰 제약·마이그레이션 수동 적용·열린 질문과 핸드오프 링크를 적었다. 원격 검증의 커밋별 결과는 PR Checks에 연결하고 최종 상태는 PR 본문에 기록한다.

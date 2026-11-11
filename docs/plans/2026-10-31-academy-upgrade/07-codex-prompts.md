# 07. Codex 작업 지시문 (그대로 붙여 넣기)

사용법: 한 번에 한 블록만 붙여 넣는다. 앞 WP의 PR이 병합된 뒤 다음 블록을 쓴다. 모든 블록은 `AGENTS.md`를 전제로 한다.

---

## W0-A 검토 재현

```
작업: W0-A 검토 재현 (코드 변경 금지)
먼저 읽기: AGENTS.md, docs/plans/2026-10-31-academy-upgrade/00-README.md, 01-review.md
할 일:
1. npm ci, npm run lint, npx tsc --noEmit, npm test, npm run build 를 실행하고 결과를 그대로 기록한다.
2. 01-review.md의 R1~R17을 하나씩 코드에서 확인한다. 각 항목에 "확인 / 다름 / 확인 불가"와 근거(파일:줄)를 적는다.
3. 01에 없는 결함을 찾으면 같은 형식으로 추가한다. 추측은 "추측"이라고 표시한다.
산출물: docs/reports/baseline-2026-10-31.md 하나만 추가한다.
완료 정의: 위 파일에 명령별 결과와 R1~R17 판정이 모두 있다. 다른 파일은 바뀌지 않았다.
막히면: 실행할 수 없는 명령은 이유와 함께 "미실행"으로 적고 계속한다.
```

## W0-B 정리·CI

```
작업: W0-B 레거시 정리와 CI
먼저 읽기: AGENTS.md, 06-work-packages.md의 W0-B, docs/reports/baseline-2026-10-31.md
범위: package.json, .gitignore, app/layout.tsx, 레거시 파일 삭제, .github/workflows/ci.yml, playwright.config.ts, 포맷 설정
금지: supabase/migrations/** 수정, 기능 동작 변경, 화면 문구 변경
순서(각각 별도 커밋):
1. .gitignore에 /private/ 추가.
2. 레거시 후보마다 git grep으로 참조 0건을 확인한 뒤 삭제. 확인 결과를 PR 본문 표로 남긴다.
3. package.json name → mogomogo-web, 쓰지 않는 의존성 제거, tsconfig types 정리, layout.tsx의 codex-preview 메타데이터 삭제.
4. prettier 추가 후 포맷 전용 커밋(로직 변경 0).
5. CI: ubuntu, Node 22.13+, npm ci → lint → tsc → test → build.
6. playwright.config.ts 추가, 로그인 없이 도는 spec 연결.
완료 정의: CI 통과, W0-A와 같은 테스트 결과, git grep -iE "vinext|wrangler|drizzle|cloudflare" 코드 참조 0건.
```

## W1 기준 측정·평가 기반

```
작업: W1 기준 측정과 난이도 지표
먼저 읽기: AGENTS.md, 02-mock-exam-spec.md(§4, §5), 06의 W1, docs/plans/2026-10-13-ai-pipeline-design-rev1.md(골든셋 형식)
입력: private/reference-exams/ 의 기출 PDF (읽기 전용. 원문을 어디에도 복사하지 않는다)
할 일:
1. scripts/measure-reference-layout.mjs: 02 §4.1 체크리스트 항목을 측정해 docs/specs/mock-layout-measured.md에 수치만 쓴다. 측정 못 한 항목은 "미측정"과 이유.
2. lib/difficulty/metrics.ts: 02 §5.1 지표(순수 함수) + 단위 테스트.
3. scripts/build-calibration.mjs: 번호(유형)별 지표의 10~90 백분위를 data/calibration/high2-reading.json에 저장.
4. 어휘 목록 후보와 라이선스를 data/vocab/README.md에 조사해 적는다. 목록 파일은 사용자 승인 전에 넣지 않는다.
5. evals/golden/README.md에 골든셋 형식을 옮긴다.
완료 정의: 산출물에 원문 문장이 없음을 테스트로 확인(출력 스키마가 숫자·코드만 허용). 같은 입력의 재실행 결과가 같다.
막히면: private/ 폴더가 비어 있으면 측정 스크립트와 테스트만 만들고 "입력 대기"로 PR을 연다.
```

## W2 문항 모델 v2와 유형 레지스트리

```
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

## W3 조판 엔진

```
작업: W3 조판 엔진 (먼저 스파이크 PR, 그다음 구현 PR)
먼저 읽기: AGENTS.md, 02-mock-exam-spec.md(§4), docs/specs/mock-layout-measured.md, 06의 W3, lib/pdf.ts, QA.md
1단계 스파이크: 후보 (a) pdf-lib 확장 (b) HTML/CSS + 헤드리스 Chromium (c) 브라우저 인쇄 (d) Typst wasm 을 픽스처 3종으로 출력해 docs/decisions/render-engine.md에 비교표와 추천을 쓴다. 이 PR에서 멈추고 사용자 결정을 기다린다.
2단계 구현(결정 후): lib/render/ 에 학생용·정답표·해설 템플릿, settings 기반 머리말, 재배포 가능 글꼴과 라이선스 파일, 미리보기=출력. 렌더러는 08-format-import-spec.md §2의 LayoutProfile을 입력으로 받고, 기본 양식도 LayoutProfile 기본값으로 표현한다(레이아웃 수치 하드코딩 금지).
금지: 기관 명칭·로고 사용, 기출 원문 사용, 생성 로직 변경.
완료 정의: 06의 W3 수용 기준 전부.
```

## W4 생성 파이프라인 v2

```
작업: W4 생성 파이프라인 v2
먼저 읽기: AGENTS.md, 05-openrouter-agent.md(§2, §5), 02(§2, §5), 06의 W4, docs/plans/2026-10-13-ai-pipeline-design-rev1.md(검증 설계), lib/generation/**
범위: lib/llm/**, lib/contracts/**, lib/generation/**, lib/references/ocr.ts(클라이언트 교체만), tests/**
금지: 실제 모델 호출(Mock만), UI 변경, 조판 변경
할 일:
1. lib/llm/client.ts: json_schema strict + provider { data_collection: 'deny', require_parameters: true, max_price } + usage·실제 모델 반환 + 오류 분류. provider.ts, ocr.ts가 이 클라이언트를 쓰게 바꾼다.
2. lib/contracts/generation.ts, MockGenerator(지연·부분 실패·전체 실패·취소).
3. 청사진 기반 문항 단위 생성, 유형별 프롬프트는 레지스트리에서.
4. rev1의 독립 풀이 검증. 검증 실패가 요청 전체를 실패시키지 않는다.
5. 정답 번호 분포 조정, 근거 구간 겹침 검사, 난이도 지표·범위 경고.
6. 역할별 모델 환경 변수(05 §5 표). OPENROUTER_MODEL은 기본값으로만.
완료 정의: 06의 W4 수용 기준 전부. git grep "openrouter.ai/api" 결과가 lib/llm/client.ts 하나뿐.
```

## W5 작업 큐·한도

```
작업: W5 작업 큐와 강사별 한도 (먼저 스파이크 PR)
먼저 읽기: AGENTS.md, 03-naesin-bulk-spec.md(§4), 06의 W5, supabase/migrations/20261001_03_generation.sql
1단계: docs/decisions/job-runner.md 에 03 §4.3 후보 비교(공식 문서 링크와 확인 날짜 포함, 확인 못 한 항목은 "미확인"). 사용자 결정을 기다린다.
2단계: generation_jobs, generation_tasks, usage_ledger, 강사별 한도 마이그레이션(RLS + security definer RPC + anon revoke), POST /api/jobs(202, 멱등 키), GET /api/jobs/[id], 취소, 실패 단위 재시도, 환불.
금지: 운영 DB 실행, 기존 마이그레이션 수정
완료 정의: 03 §5의 작업 관련 항목 + Mock 150문항 작업 완주 + 취소 후 호출 0건 + 계정 간 격리 테스트.
```

## W6 내신 자료·대량 생성

```
작업: W6 내신 자료 업로드와 대량 생성
먼저 읽기: AGENTS.md, 03-naesin-bulk-spec.md 전체, 06의 W6, lib/references/**
할 일: 2단 읽기 순서 보정(좌표 기반), 한국어 포함 OCR 프롬프트, 지문 분리(규칙 → 모델은 오프셋만), 학교 프로젝트, 학교 프로필(구조만 저장, 원문 삭제 기본), 출제 매트릭스(프리셋 포함), 실행 전 비용·시간 예상, 세트 구성과 중복 경고.
픽스처: 권리가 확인된 자료 또는 직접 만든 2단 PDF만 tests/fixtures에 넣는다.
완료 정의: 03 §5 전체.
```

## W7 UI 개편

```
작업: W7 UI 개편 (구조 분해 PR과 디자인 PR을 나눈다)
먼저 읽기: AGENTS.md, 04-ui-spec.md 전체, 06의 W7, app/page.tsx, app/globals.css
참고: private/ui-reference/ 에 참고 앱 캡처가 있으면 04 §4.1 표와 대조해 다른 점을 PR 본문에 적는다. 캡처는 저장소에 복사하지 않는다. 참고 앱의 디자인(색, 아이콘, 일러스트, 문구)을 복제하지 않는다.
1단계 구조: URL 라우팅, page.tsx 분해(파일당 250줄 이하 지향), AccountProvider로 accountEpoch 보장 이전. 화면 모양·문구는 그대로.
2단계 내비게이션: 04 §2·§3의 두 모드 구조와 홈(시작 버튼 2개, 이어서 하기), PC 사이드바, 휴대폰 하단 탭 5개. 로그인 후 모드 선택 화면은 만들지 않는다. 상단 막대에 도우미 버튼 자리(W12 전까지 숨김).
3단계 디자인: 04 §6 표와 §7 기준. 장식 제거, 글자 크기, 색 체계, 상태 문구, 주 버튼 규칙(data-primary).
4단계 화면: 04 §5의 모의고사 만들기, 학교 프로젝트, 진행, 검토(PC 2단 + 휴대폰 한 문항씩), 출력.
5단계 검사: 04 §8.2 자동 검사를 Playwright로 추가(390×844, 1366×768).
금지: API 응답 형식 변경, 생성·조판 로직 변경, 게임 요소(연속 학습일·포인트·마스코트·축하 화면·효과음)
완료 정의: 04 §9 전체 + mobile.spec.ts·logout.spec.ts 통과.
```

## W8 DOCX 내보내기

```
작업: W8 DOCX 내보내기
먼저 읽기: AGENTS.md, 06의 W8, 02(§4.3), scripts/build-photo-demo.py(레이아웃 참고만)
할 일: 학생용·교사용 DOCX(원문자 유지, 스타일 정의, 표 최소화), 검토 게이트 적용, CI 스모크(soffice --headless --convert-to pdf).
의존성: docx 패키지 추가는 PR 본문에 사유를 적고 사용자 승인을 받는다.
```

## W11 양식 가져오기

```
작업: W11 양식 가져오기 (단계마다 PR을 나눈다)
먼저 읽기: AGENTS.md, 08-format-import-spec.md 전체, 06의 W11, lib/render/**(W3 결과), lib/references/extract.ts, components/passage-upload.tsx
전제: W3 렌더러가 LayoutProfile을 입력으로 받는다. 아니라면 작업을 멈추고 PR 본문 "열린 질문"에 보고한다.
1단계(텍스트 PDF): lib/format-import/ 에 08 §3.1 측정(W1의 measure-text-pdf.ts 재사용), 필드별 신뢰도, 머리말 기관 명칭 → 자리표시 치환. scripts/make-layout-fixtures.mjs로 설정을 바꾼 PDF 20개를 만들고 왕복 테스트(08 §7 허용 오차).
2단계(스캔·사진): 이미지 투영으로 여백·단·구분선 측정, 기울기 보정, 비전 모델 구조 질의는 lib/llm/client.ts 경유(테스트는 Mock, 수치는 모델에게 묻지 않음). 1단계 픽스처를 150dpi 이미지 + 1° 기울기 + 잡음으로 바꿔 근사 테스트.
3단계(저장·화면): layout_profiles 마이그레이션(추가 전용, RLS, security definer RPC, anon revoke, 계정당 20개), 비교 화면(원본 이미지는 메모리에만, 우리 출력, 겹쳐 보기, 필드 수정, 신뢰도 낮음 표시), 시험지 settings.layoutProfileId, 출력 시 양식 선택.
금지: 원본 텍스트·쪽 이미지·썸네일 저장, 원본 글꼴·로고 복사, 실제 모델 호출(사용자 승인 전), 기존 마이그레이션 수정.
완료 정의: 08 §7 전체 + lint/tsc/test/build 통과. 기출 3회분 실측 비교는 private/ 입력이 있을 때 docs/reports/format-import-<날짜>.md에 수치만 기록.
```

## W12 채팅 도우미

```
작업: W12 채팅 도우미 (단계마다 PR을 나눈다)
먼저 읽기: AGENTS.md, 09-assistant-spec.md 전체, 04-ui-spec.md §3, 05-openrouter-agent.md §3·§5, 06의 W12
전제: W4의 lib/llm/client.ts, W7의 화면 구조, W9의 평가 도구가 있다. 없으면 멈추고 "열린 질문"에 보고한다.
1단계: lib/assistant/(동작 스키마 zod discriminated union, 서버측 맥락 구성, 동작 검증), POST /api/assistant(readBody, 세션 사용자 기준 맥락, 다른 시험지 ID는 403, 빈도 제한), PC 오른쪽 패널·휴대폰 하단 시트, 변경 미리보기 카드(적용은 기존 API 경유), 화면별 추천 문구 칩, ASSISTANT_ENABLED 플래그. 모델 응답은 Mock.
2단계: evals/assistant/utterances.jsonl(60개 이상, 같은 뜻 다른 표현·줄임말·오타 포함)과 평가 스크립트, 보고서 템플릿.
금지: 도우미 전용 쓰기 경로, 정답 변경·검토 완료·경고 확인·출력·삭제 대행, 대화 서버 저장, 메시지 본문 로그, 떠 있는 버튼(FAB), 승인 없는 실제 모델 호출.
완료 정의: 09 §7 전체 + lint/tsc/test/build 통과.
```

## W9 에이전트 실측

```
작업: W9 모델·에이전트 실측
먼저 읽기: AGENTS.md, 05-openrouter-agent.md 전체, 06의 W9, docs/evaluation-rubric.md
1단계(실제 호출 없음): scripts/agent-probe.mjs, 픽스처 형식, 보고서 템플릿. Mock으로 돌아가는지 확인.
2단계(사용자가 실행 승인한 뒤에만): 실제 모델로 05 §6 지표를 재고 docs/reports/agent-probe-<날짜>.md 작성.
금지: 승인 없는 실제 호출, 키 출력, 자료 본문 로그.
```

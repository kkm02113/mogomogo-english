# 모고모고 · 내일 체험용 프로토타입

실행 및 배포 프로젝트는 `web/`입니다. 시장조사와 RGB 기획은 `docs/2026-09-30-high2-english-rgb-plan.md`에 있습니다.

## 이번 버전

- 고2 영어 6가지 문항 유형 선택
- 미리 작성한 예시 6문항 체험 (AI 생성 결과와 명확하게 구분)
- 문제·보기·정답·해설·근거 직접 수정, 검토 표시
- 학생용 A4 PDF와 교사용 정답·해설 PDF 다운로드
- D1 서버 저장, 익명 브라우저 쿠키로 자료 소유권 분리 (최대 30개)
- OpenRouter 서버 호출 준비, 운영자 키 + 체험 코드, 한국 시간 기준 전체 일일 시도 한도

## 내일 사용 흐름

공유 링크 → 예시 시험지 둘러보기 → 문항 수정 → 검토 완료 → PDF 미리보기 → 다운로드.
키 연결 전에는 새 지문에서 AI 문항을 생성하지 않습니다. 예시 편집 기능은 사용 가능합니다.

## 개발

```sh
cd web
npm ci
npm run dev
```

로컬 D1에는 `web/drizzle/*.sql`의 생성된 스키마를 적용해야 합니다. 배포 시 Sites가 마이그레이션을 적용합니다.
검사: `npm test`, `npx tsc --noEmit`, 실행 중인 로컬 서버 대상 `node --experimental-strip-types tests/api.integration.ts`.

## 키를 나중에 연결할 때

`web/.env`의 OPENROUTER_API_KEY는 로컬 개발에만 사용됩니다. 배포 서버에는 Sites 환경 변수 관리로 같은 이름의 secret을 등록하고 새 배포를 적용해야 합니다. API 키를 채팅·소스·브라우저 설정에 넣지 않습니다.

운영 환경 변수:
- OPENROUTER_API_KEY: secret, 현재 미연결
- ACCESS_CODE: secret, 선생님에게 배포할 체험 코드
- OPENROUTER_MODEL: google/gemini-3.1-flash-lite
- DAILY_GENERATION_LIMIT: 30 (전체 이용자 합계, 실패를 포함한 생성 시도, 한국 시간 자정 초기화)

## 범위와 제한

React + Cloudflare Workers/D1로 바로 공유할 수 있게 제작했습니다. 원안의 FastAPI/Supabase는 정식 제품 단계에서 다시 검토합니다.
로그인·기기 간 동기화·교재 RAG·교육과정 성취기준 자동 검증·문항별 AI 재생성은 미구현입니다. 쿠키를 지우면 저장한 자료를 찾을 수 없으므로 PDF도 별도로 보관합니다.
AI 내용의 정확성은 형식 검사로 보장되지 않습니다. 교사가 내용과 정답을 검토해야 합니다. 실 AI 호출은 키 연결 후 추가 검증이 필요합니다.

# 휴대폰 Mock Preview 핸드오프

`main`의 `4dfd225`에서 시작했다. 기존 운영 프로젝트와 별도의 Vercel 프로젝트에 Preview를 올리고, 같은 Vercel 계정으로 휴대폰에서 열어 보는 작업이다.

## 테스트 흐름

1. Vercel에 로그인하고 Preview에서 로그인 → Mock 테스트 시작을 누른다.
2. 모의고사 만들기에서 예시 지문을 선택한다. 독해 전체 28문항을 생성한 뒤 문항과 경고를 검토한다.
3. 학생용 PDF를 미리 보고 다운로드한다. 시험지에 저장한 뒤 내 시험지에서 다시 연다.
4. 설정의 시험지 양식 가져오기에서 합성 PDF 또는 사진을 분석한다. 원본 첫 쪽과 비교한 뒤 양식을 저장하고 시험지 출력에서 선택한다.

## 실행 조건

- 별도 `mogomogo-english-pilot`의 Vercel Authentication이 모든 배포 주소에 적용된다. 앱 코드는 Preview를 지정해 배포한다.
- Vercel이 설정한 `VERCEL_ENV=preview`와 Preview 전용 변수 `MOGOMOGO_MOCK_PREVIEW=1`이 함께 있어야 Mock 세션이 열린다. 운영 배포에서 이 모드는 열리지 않는다.
- Preview는 기존 MockGenerator와 Typst를 사용한다. 시험지와 양식은 브라우저 탭의 세션 저장소에 둔다. 앱 로그아웃을 다른 열린 탭에 전달하고 이전 세션의 초안과 저장 목록도 복원 전에 정리한다.
- 자료함 업로드나 실제 모델이 필요한 사진 지문 추출을 체험할 때는 W6·W9의 별도 검증이 필요하다. 양식 가져오기는 지문의 받아쓰기와 별개로 조판 치수를 측정한다.
- 손에 든 휴대폰과 실물 인쇄 검증은 W10a 관찰에 기록한다. 백그라운드 작업 큐, 내신 대량 생성, DOCX, 실제 모델 평가, 채팅 도우미는 작업 계획에 남아 있다.

## 로컬 검증

Node 22에서 `npm run build` 뒤 `npx playwright test --config playwright.preview.config.ts`를 실행한다. 테스트 서버는 localhost의 3012 포트에서 Mock 전용 플래그를 켜고, 기존 강사 관찰용 로컬 서버와 별도로 실행한다.

실제 Next 빌드의 분석 API에 합성 CCITT 스캔 PDF를 보내며, PDF.js가 파일 경로에서 작업자를 불러오도록 수정했다. 배포 파일에 PDF.js 본체와 작업자, 로컬 디코더가 포함된다.

Node 22에서 린트·타입·빌드·PDF 번들·포맷을 확인했다. 단위 339개가 통과했고 기존 실DB 두 개는 생략했다. 390px Chromium에서 Mock 생성·검토·출력·시험지 저장·다른 탭의 로그아웃과 스캔 양식 분석·저장·삭제 두 시나리오를 확인했다.

## Vercel 구성 기록

기존 운영 프로젝트는 중지를 유지했다. 별도 프로젝트를 초기화하는 과정에서 Vercel이 첫 배포를 Production으로 분류했다. 첫 테스트 프로젝트는 공개 주소가 잠시 열린 뒤 중지했다. 휴대폰 테스트에 사용할 프로젝트는 초기 안내 페이지만 생성했고 모든 주소에 Vercel 인증을 적용했다. 운영 계정 데이터와 실제 모델 키는 테스트 프로젝트에 연결하지 않았다.

최신 `main` 원본 배포는 [기준 Preview](https://mogomogo-english-pilot-h15vlv6pq-kkm02113s-projects.vercel.app/)에서 확인한다. 앱 홈과 API는 비로그인 요청을 Vercel 인증으로 안내한다.

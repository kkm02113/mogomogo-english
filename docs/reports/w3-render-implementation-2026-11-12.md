# W3 Typst WASM 구현 검증

2026-11-12 구현, 2026-11-13 PR 검토 후 갱신. 사용자가 D를 선택하고 크기·간격 허용 오차 **±1pt**를 승인했다. PR #6은 재검토·CI #13 통과 후 main `d30bc70`으로 병합했으며 main CI #14도 통과했다. 구현은 그 main의 `codex/w3-typst-renderer`에서 진행했다.

## 구현

`POST /api/render`는 Origin·JSON·2MB·zod·검토/경고 확인을 검사한다. 비공개 시험지는 인증을 요구하고 예시만 게스트 출력이 된다. 호출자가 보낸 문서를 조판하며 DB 읽기/쓰기를 하지 않는다. 학생용 문서 투영에는 정답·해설·근거가 없다.

요청별 Node worker에서 고정 Typst 템플릿과 가상 JSON만 사용한다. 사용자 텍스트를 코드로 보간·평가하지 않는다. 로컬 WASM/글꼴만 읽고 외부 fetch/기본 폰트 다운로드를 막는다. 동시2개·대기큐 없음·20초·출력10MB 제한이며 성공/오류/취소 후 종료를 기다려 슬롯을 돌려준다. 본문/진단 내용을 로그·파일·외부에 남기지 않는다.

LayoutProfile(08 §2)의 모든 필드와 기본값을 지원한다. 기본은 A4 210×297mm, JIS B4 257×364mm 선택, 여백28/18/15/15mm, 2단·8mm 간격·0.36pt 구분선이다. 본문 serif11.5pt/기준선17.16pt, 번호14pt, 발문11.5pt, 각주10pt다. 인쇄 치수는 프로필에 모으며 번호 크기·선/상자/빈칸·정답표 열 수·머리말 줄 높이 비율는 기본값이 있는 확장 필드다. `type.body.leading`은 절대 기준선 간격(pt)이다.

학생용·빠른 정답표·교사용 해설은 같은 렌더러다. PDF.js는 반환 바이트의 복사본을 표시하고 다운로드는 원본 바이트를 쓴다. 탭/양식 변경은 이전 결과를 즉시 무효화한다. 닫기/로그아웃 뒤 응답과 canvas 콜백을 버리고 요청·PDF 문서·그리기·URL을 정리한다. 가까운 페이지부터 최대2개씩 그리며 첫 쪽 표시 뒤 다운로드가 가능하다. 이후 표시 오류도 다운로드를 잠근다. 390px에서 문서 가로 넘침 없이 패널 내부 확대를 제공한다.

## 실제 산출물

직접 쓴 합성 문항만 사용했다. 기출/교과서 원문·기준 PDF 이미지·모델 호출은 없다. native20종+기존6종은 실제 PDF 텍스트·좌표·선의 스냅샷을 고정했다. 대표7종+유형26종의 총33PDF·48쪽을 검사했다. PNG/컨택트 시트와 대표 쪽 원래 해상도로 시각 검토했다.

| 합성 산출물 | 쪽 | kB | 바깥/단 간격 초과 run |
| --- | ---: | ---: | ---: |
| mock28-student.pdf | 6 | 111.9 | 0 / 0 |
| mock28-answer-key.pdf | 1 | 23.4 | 0 / 0 |
| mock28-teacher.pdf | 10 | 132.6 | 0 / 0 |
| shared5-student.pdf | 1 | 54.3 | 0 / 0 |
| worksheet-student.pdf | 2 | 60.5 | 0 / 0 |
| sixty-answer-key.pdf | 1 | 32.3 | 0 / 0 |
| custom-b4-one-column.pdf | 1 | 45.0 | 0 / 0 |

60문항 객관식 빠른 정답표는 한 쪽이다. 긴 서술형 답안은 이어 출력하며 끝 문장을 보존한다. 긴 한글/URL은 글자 폭으로 줄을 나누어 원문 문자와 여백을 보존한다. 일반 문항·묶음 유지, 장문 이어짐, 첫 줄 들여쓰기, 머리말/선과 꼬리말의 겹침을 회귀 검사했다. 학생용 교사용 데이터 유출과 기관 브랜드 표시는0이었다. 헤더는 settings/허용 자리표시에서만 만들며 줄바꿈을 공백으로 정규화하고 긴 제목은 가로 폭을 맞춘다. 머리말은 기본 글자 크기×1.2의 줄 높이를 예약한다. 정답표는 문자 수와 실제 셀 폭을 모두 만족하는 답만 그리드에 두고 넓은 답은 전체 폭으로 출력한다. 독립 검토가 발견한 머리말 겹침·개행·짧고 넓은 답 3건을 실제 PDF RED→GREEN으로 수정하고 재검토에서 차단 결함이 없음을 확인했다. 마지막 학생 정보란과 구분선 사이에도 하강 획 공간을 예약하고 모든 머리말 run으로 회귀 검사를 확장했다.

## W1 전체 항목 대조

다른 용지/내용의 여백·빈도와 역할 미확정 항목은 일치했다고 주장하지 않는다. W1의296.686×419.806mm PDF와 실제 인쇄 배율을 A4/B4에 직접 등치하지 않는다. 직접 비교8항목은 모두±1pt, 구조 코드5항목은 일치했다. 미측정을0으로 채우지 않았다. 차이는 pt이며 들여쓰기mm만 pt로 환산했다.

| 항목 | 기준 r01/r02/r03 | 우리 측정 | 차이(pt) | 판정 |
| --- | --- | --- | --- | --- |
| pageWidthMm | 296.686 / 296.686 / 296.686 | 210 | — | 직접 비교하지 않음 |
| pageHeightMm | 419.806 / 419.806 / 419.806 | 297 | — | 직접 비교하지 않음 |
| pageSizeVariants | 1 / 1 / 1 | 1 | — | 정확히 일치 |
| marginTopMm | 43.299 / 40.145 / 43.278 | 4.614 | — | 직접 비교하지 않음 |
| marginBottomMm | 27.961 / 30.84 / 31.348 | 10.824 | — | 직접 비교하지 않음 |
| marginLeftMm | 30.988 / 30.988 / 29.781 | 15 | — | 직접 비교하지 않음 |
| marginRightMm | 30.6925 / 30.315 / 29.6585 | 15 | — | 직접 비교하지 않음 |
| columnCount | 2 / 2 / 2 | 2 | — | 정확히 일치 |
| columnGapMm | 9.536 / 10.53 / 10.837 | 8.978 | — | 직접 비교하지 않음 |
| dividerWidthPt | 0.36 / 0.36 / 0.24 | 0.36 | 0 / 0 / 0.12 | ±1pt 이내 |
| headerTopMm | 34.367 / 38.346 / 35.555 | 4.614 | — | 직접 비교하지 않음 |
| headerSizePt | 32 / 20 / 30 | 11.5 | — | 직접 비교하지 않음 |
| headerLineCount | 3.75 / 3 / 1.875 | 6.667 | — | 직접 비교하지 않음 |
| footerBottomMm | 미측정 / 미측정 / 미측정 | 11.46 | — | 기준 미측정 |
| footerSizePt | 미측정 / 미측정 / 미측정 | 9 | — | 기준 미측정 |
| bodySizePt | 11.5 / 11.5 / 11.5 | 11.5 | 0 / 0 / 0 | ±1pt 이내 |
| bodyLeadingPt | 16.68 / 17.16 / 17.16 | 17.16 | 0.48 / 0 / 0 | ±1pt 이내 |
| bodyIndentMm | 3.528 / 3.803 / 3.817 | 3.792 | 0.75 / 0.03 / 0.07 | ±1pt 이내 |
| bodyFamilyCode | 1 / 1 / 1 | 1 | — | 정확히 일치 |
| stemSizePt | 11.5 / 11.5 / 11.5 | 11.5 | 0 / 0 / 0 | ±1pt 이내 |
| stemBoldCode | 미측정 / 미측정 / 미측정 | 미측정 | — | 기준 미측정 |
| numberSizePt | 14 / 14 / 14 | 14 | 0 / 0 / 0 | ±1pt 이내 |
| numberFormatCode | 1 / 1 / 1 | 1 | — | 정확히 일치 |
| pointsMarkCount | 10 / 10 / 10 | 18 | — | 직접 비교하지 않음 |
| pointsAfterStemRate | 미측정 / 미측정 / 미측정 | 미측정 | — | 기준 미측정 |
| choiceMarkerCode | 1 / 1 / 1 | 1 | — | 정확히 일치 |
| choiceInlineRate | 0.097436 / 0.100529 / 0.111702 | 0.090909 | — | 직접 비교하지 않음 |
| groupBoxCount | 0 / 0 / 0 | 0 | — | 직접 비교하지 않음 |
| givenBoxCount | 미측정 / 미측정 / 미측정 | 미측정 | — | 기준 미측정 |
| summaryBoxCount | 미측정 / 미측정 / 미측정 | 미측정 | — | 기준 미측정 |
| boxCount | 6 / 6 / 8 | 6 | — | 직접 비교하지 않음 |
| horizontalRuleWidthPt | 0.36 / 0.479 / 0.36 | 0.36 | 0 / 0.12 / 0 | ±1pt 이내 |
| underlineWidthPt | 미측정 / 미측정 / 미측정 | 미측정 | — | 기준 미측정 |
| underlineLengthMm | 미측정 / 미측정 / 미측정 | 미측정 | — | 기준 미측정 |
| blankWidthPt | 미측정 / 미측정 / 미측정 | 미측정 | — | 기준 미측정 |
| blankLengthMm | 미측정 / 미측정 / 미측정 | 미측정 | — | 기준 미측정 |
| glossSizePt | 10 / 10 / 10 | 10 | 0 / 0 / 0 | ±1pt 이내 |
| glossRightAlignedRate | 1 / 0.9375 / 0.882353 | 1 | — | 직접 비교하지 않음 |
| questionSplitCount | 미측정 / 미측정 / 미측정 | 미측정 | — | 기준 미측정 |
| groupsKeptOnPageRate | 0.666667 / 0.666667 / 0.666667 | 1 | — | 직접 비교하지 않음 |

## 검증·의존성·운영

로컬 Node25.9.0/macOS arm64에서 lint·tsc·단위·빌드·포맷·생산 서버 E2E와 실제 WASM 출력을 검사했다. 최종 개수와 GitHub Node22/Linux 결과는 구현 PR과 핸드오프에 적는다. CI도 실제 WASM/유형별 PDF 스냅샷과 생산 서버 E2E를 실행한다. CI 빌드는 합성 Supabase 공개 값과 빈 모델 설정만 사용한다. 실제 계정·모델을 호출하지 않으며 Origin 검사는 변경하지 않았다.

새 직접 의존성은 D 선택에 필요한 `@myriaddreamin/typst.ts@0.7.0`, `@myriaddreamin/typst-ts-web-compiler@0.7.0` 두 개다(Apache-2.0). 추가 글꼴은 OFL이며 출처 커밋/해시/라이선스를 public/fonts에 동봉했다. NanumMyeongjo serif, NanumGothic sans/Bold, Noto Sans Symbols 기호 fallback이다. 기존 pdfjs-dist를 재사용하고 CDN은 쓰지 않는다.

Next 렌더 API 추적 266개, 비압축 42,697,892바이트이며 worker·템플릿·WASM·폰트가 포함됐다. 기본250,000,000바이트 미만 검사다. 로컬 추적 번들이며 실제 Vercel 배포 성공/cold start/운영 메모리 실측을 뜻하지 않는다. 근거: [Next 출력 추적](https://nextjs.org/docs/app/api-reference/config/next-config-js/output), [Typst 측정 폭](https://typst.app/docs/reference/layout/measure/), [Typst SDK](https://myriad-dreamin.github.io/typst.ts/cookery/guide/compiler/bindings.html).

Vercel 중지를 캡처로 확인했고 배포·운영 환경 변수·운영 SQL은 변경하지 않았다. W2 SQL도 미적용이다. 실물 프린터 배율, 기관 기준의 미측정 역할, 강사 인쇄 검수는 남아 있다. W4/W7/W11은 이번 범위가 아니다.

재현: `node --experimental-strip-types scripts/render-qa.mjs` (합성 PDF/PNG/숫자를 Git 제외 outputs에만 저장), 빌드 뒤 `npm run verify:render-bundle`. PDF 출력물은 Git에 넣지 않는다.

2026-11-13 병합 검토: [추가 검토 기록](pr7-review-2026-11-13.md)의 묶음 페이지 유지와 스타일 경계 URL 두 건을 수정했다. 학생용6쪽·정답표1쪽은 그대로이고, 해설은 한 단보다 긴 묶음을 새 페이지에서 시작하므로10쪽이다. 유형26종 스냅샷은 변경 없이 통과했다.

# 고2 읽기 기준 PDF 양식 실측

수치 기준 버전: 1. 기준 문서의 원문·정답·그림·글꼴 파일은 포함하지 않는다. 문서 코드는 파일명 정렬 순서이며 해시로 입력을 식별한다.

## 입력·포괄 범위

| 코드 | 문제 쪽 | 정답 쪽 | 읽기 문항 | 완전한 별도 선택지 | 정답표 인식 수 | 텍스트 쪽 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| r01 | 8 | 5 | 28 | 20 | 45 | 8 |
| r02 | 8 | 5 | 28 | 20 | 45 | 8 |
| r03 | 8 | 5 | 28 | 20 | 45 | 8 |

## PDF 좌표 실측

| 항목 | r01 | r02 | r03 |
| --- | ---: | ---: | ---: |
| PDF 너비(mm) (pageWidthMm) | 296.686 | 296.686 | 296.686 |
| PDF 높이(mm) (pageHeightMm) | 419.806 | 419.806 | 419.806 |
| 쪽 크기 종류 수 (pageSizeVariants) | 1 | 1 | 1 |
| 상단 텍스트 여백(mm) (marginTopMm) | 43.299 | 40.145 | 43.278 |
| 하단 텍스트 여백(mm) (marginBottomMm) | 27.961 | 30.84 | 31.348 |
| 좌측 텍스트 여백(mm) (marginLeftMm) | 30.988 | 30.988 | 29.781 |
| 우측 텍스트 여백(mm) (marginRightMm) | 30.6925 | 30.315 | 29.6585 |
| 단 수 (columnCount) | 2 | 2 | 2 |
| 본문 경계 사이 간격(mm) (columnGapMm) | 9.536 | 10.53 | 10.837 |
| 중앙 구분선 두께(pt) (dividerWidthPt) | 0.36 | 0.36 | 0.24 |
| 상단 영역 시작(mm) (headerTopMm) | 34.367 | 38.346 | 35.555 |
| 상단 영역 글자 크기(pt) (headerSizePt) | 32 | 20 | 30 |
| 상단 영역 평균 줄 수 (headerLineCount) | 3.75 | 3 | 1.875 |
| 하단 영역 기준선 여백(mm) (footerBottomMm) | 미측정 | 미측정 | 미측정 |
| 하단 영역 글자 크기(pt) (footerSizePt) | 미측정 | 미측정 | 미측정 |
| 영문 본문 글자 크기(pt) (bodySizePt) | 11.5 | 11.5 | 11.5 |
| 영문 본문 기준선 간격(pt) (bodyLeadingPt) | 16.68 | 17.16 | 17.16 |
| 첫 본문 줄 들여쓰기(mm) (bodyIndentMm) | 3.528 | 3.803 | 3.817 |
| 본문 글꼴 계열 코드 (bodyFamilyCode) | 1 | 1 | 1 |
| 발문 최대 글자 크기(pt) (stemSizePt) | 11.5 | 11.5 | 11.5 |
| 발문 굵기 코드 (stemBoldCode) | 미측정 | 미측정 | 미측정 |
| 문항 번호 크기(pt) (numberSizePt) | 14 | 14 | 14 |
| 문항 번호 형식 코드 (numberFormatCode) | 1 | 1 | 1 |
| 배점 표기 수 (pointsMarkCount) | 10 | 10 | 10 |
| 배점 발문 뒤 배치 비율 (pointsAfterStemRate) | 미측정 | 미측정 | 미측정 |
| 선택지 표기 코드 (choiceMarkerCode) | 1 | 1 | 1 |
| 선택지 다중 표기 줄 비율 (choiceInlineRate) | 0.097436 | 0.100529 | 0.111702 |
| 묶음 안내를 감싼 벡터 상자 수 (groupBoxCount) | 0 | 0 | 0 |
| 주어진 글 상자 수 (givenBoxCount) | 미측정 | 미측정 | 미측정 |
| 요약문 상자 수 (summaryBoxCount) | 미측정 | 미측정 | 미측정 |
| 전체 벡터 상자 수 (boxCount) | 6 | 6 | 8 |
| 가로 실선 두께(pt) (horizontalRuleWidthPt) | 0.36 | 0.479 | 0.36 |
| 밑줄 두께(pt) (underlineWidthPt) | 미측정 | 미측정 | 미측정 |
| 밑줄 길이(mm) (underlineLengthMm) | 미측정 | 미측정 | 미측정 |
| 빈칸 선 두께(pt) (blankWidthPt) | 미측정 | 미측정 | 미측정 |
| 빈칸 길이(mm) (blankLengthMm) | 미측정 | 미측정 | 미측정 |
| 각주 글자 크기(pt) (glossSizePt) | 10 | 10 | 10 |
| 각주 우측 정렬 추정 비율 (glossRightAlignedRate) | 1 | 0.9375 | 0.882353 |
| 문항 쪽 분리 수 (questionSplitCount) | 미측정 | 미측정 | 미측정 |
| 번호 범위가 같은 쪽에 있는 비율 (groupsKeptOnPageRate) | 0.666667 | 0.666667 | 0.666667 |

## 측정 정의·한계

- PDF 좌표는 72pt/inch, 25.4mm/inch로 환산한다. 실제 인쇄 용지·배율은 미측정이다. 이 PDF 크기를 앱의 A4 출력 크기로 그대로 쓰지 않는다.
- 크기·여백·간격은 쪽별 값의 중앙값이다. 텍스트 여백은 글자 경계 기준이며 프린터 여백이나 편집 프로그램의 여백 설정이 아니다. 쪽 또는 글자 기준선이 회전하면 본문 역할 측정은 중단한다. 글자 경계는 텍스트 변환의 네 모서리로 계산하며 수평 기준선을 유지하는 이탤릭 기울기는 지원한다.
- 상단 영역은 쪽 높이 14% 이내, 하단 영역은 95% 이후인 좌표 밴드다. 실제 머리말·꼬리말의 의미를 확정한 값이 아니다. 일부 글꼴 높이 메타데이터가 없으면 ascent=0.8, descent=-0.2로 경계를 추정한다(FONT_METRICS_FALLBACK).
- 본문은 한글·각주·발문·선택지 시작 줄을 제외한 영문 줄의 추정치다. 본문 크기와 계열은 최빈값, 행간은 인접 기준선 간격의 중앙값이다. 선택지 연속 줄 등 역할 분류에는 오차가 있을 수 있다.
- 들여쓰기는 문항 번호 다음 첫 영문 줄과 같은 단의 최빈 왼쪽 경계 차이다. 단 간격은 영문 줄 경계 사이의 간격으로 템플릿 설정값과 다를 수 있다.
- bodyFamilyCode: 0=미상, 1=serif, 2=sans. 원본 글꼴명은 저장하지 않는다. stemBoldCode는 PDF가 굵기 정보를 제공하지 않으면 미측정이다. numberFormatCode=1은 숫자 뒤 마침표, choiceMarkerCode=1은 원문자 5지 표기다.
- 선택지 다중 표기 줄 비율은 여러 원문자가 같은 줄에 있는 비율이다. 본문에 삽입된 원문자도 포함될 수 있어 문항별 선택지 배치 비율과 다르다.
- 벡터 상자는 실제 칠하거나 그린 직사각형만 센다. 클리핑 경계는 제외한다. 주어진 글·요약문 상자 역할은 미분류다(BOX_ROLE_REVIEW). 묶음 상자 0은 감싼 벡터 상자를 찾지 못했다는 뜻이다.
- 가로 실선은 장식·밑줄·빈칸의 의미를 구분하지 않는다. 밑줄/빈칸의 굵기·길이는 역할 확인 전까지 미측정이다(LINE_ROLE_REVIEW). 배점 뒤 배치도 미확정이다(POINTS_POSITION_REVIEW).
- 괄호 원문자 삽입 표시의 모양·치수는 미측정이다. 고정 코드로 정의하기 전에 별도 육안 확인이 필요하다.
- 번호 범위 동일 쪽 비율은 모든 대괄호 번호 범위를 대상으로 한다. 빈칸 유형의 범위도 포함하므로 공유 지문의 조판 유지율로 해석하지 않는다. 문항·단·쪽 넘김의 의미 규칙은 좌표만으로 확정하지 않는다(CROSS_PAGE_FLOW_REVIEW).
- 각주 우측 정렬은 단 오른쪽 경계와 10pt 이내인지 계산한 추정치다. 미측정은 0으로 채우지 않는다.

## 입력 식별 코드

| 코드 | 문제 SHA-256 | 정답 SHA-256 |
| --- | --- | --- |
| r01 | 6b7c9ce3e30f21e405301cb31d14699850f0ad870a487d1a200f8d1ee4bf69fd | c567b7e969833200397af8e8b5620aa6ab14961f81a0ed68f381720401108e15 |
| r02 | 2ee038c2a788ecd7637bd240837822c88658c8a9f9bf85c757143ee499897e96 | 314fbf76b0867d3d49e40887d2817e7ed4ce74371ca1196763e746ea786f2a14 |
| r03 | 3558dfd5caf7735089f88a2dfc080794261f14316e4841f490ff2739cd746aa6 | da965232523e491f7d51d699a8ff497d07019c254fb041a3fbbaebaab662328f |

## 미측정·보완 코드

- r01: PHYSICAL_PRINT_SCALE, LINE_ROLE_REVIEW, CROSS_PAGE_FLOW_REVIEW, POINTS_POSITION_REVIEW, BOX_ROLE_REVIEW, FONT_METRICS_FALLBACK
- r02: PHYSICAL_PRINT_SCALE, LINE_ROLE_REVIEW, CROSS_PAGE_FLOW_REVIEW, POINTS_POSITION_REVIEW, BOX_ROLE_REVIEW
- r03: PHYSICAL_PRINT_SCALE, LINE_ROLE_REVIEW, CROSS_PAGE_FLOW_REVIEW, POINTS_POSITION_REVIEW, BOX_ROLE_REVIEW

## 난이도 기준 사용

data/calibration/high2-reading.json에 번호·유형별 p10/p90과 유효 표본 수만 저장한다. 선형 보간이며 표본 3개인 번호별 범위는 잠정 기준이다. 기본 어휘 목록은 승인 전이므로 비율은 null이다. 도표 문항은 텍스트 난이도를 계산하지 않는다. 선택지가 본문에 삽입된 유형의 선택지·정답 두드러짐 지표도 null이다. 공유 지문은 유형 집계에서 동일 문서·공유 키 중복을 제외한다.
각주 수는 물리적인 줄 수가 아니라 별표로 구분된 용어 항목 수다. 여러 단어로 된 용어와 한 줄의 여러 항목을 각각 센다.

재실행: npm run measure:references -- --input-dir <비공개 기준 폴더>, npm run calibrate:reading -- --input-dir <같은 폴더>. PDF 3쌍 이상이 필요하며 원본을 수정하지 않는다.

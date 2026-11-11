# 고2 영어 학력평가 지문 방향과 생성 모델 조사

기준일: 2026-09-30. 고2 전국연합학력평가의 영어 독해 부분을 대상으로 한다. 고3 평가원 모의평가와 혼합하지 않는다.

## 확인한 문제지와 관찰

| 공식 자료 | 확인한 독해 예시 | 설계에 반영할 점 |
| --- | --- | --- |
| [2024년 6월 고2 영어 문제지](https://wdown.ebsi.co.kr/W61001/01exam/20240604/go2/eng_mun_K2745X79.pdf) | 유아의 웃음과 사회적 피드백 29번, 빛의 이동 시간 33번, 투자와 소비 37번, 무료 소프트웨어의 사업 모델 35번 | 심리·과학·경제를 가로지르는 설명형 지문, 사례에서 원리로 넘어가는 전개 |
| [2025년 9월 고2 영어 문제지](https://wdown.ebsi.co.kr/W61001/01exam/20250903/go2/eng_1_mun_97CFC6XF_1.pdf) | 달력과 환경 29번, 공감의 한계 30번, 언어 의미 변화 33번, 종이의 물성 39번, 못과 마찰 37번 | 반례·대조·조건을 이용해 주장을 세우고, 문장 간 논리 연결을 묻는 전개 |
| [2026년 3월 고2 영어 정답·해설](https://wdown.ebsi.co.kr/W61001/01exam/20260324/go2/eng_main_hsj_44678G6H.pdf) | 피아노 공장의 발전 29번, 상상과 두려움 31번, 농업 생산과 토지 36번, 과학적 자기실험 40번 | 지문 주제보다 개념 간 인과·대조·순서를 읽어야 풀리는 문항 |

위 표는 전체 연도·전체 문항의 빈도 분석이 아니라 세 회차에서 직접 확인한 예시다. 확인한 자료의 영어 지문을 제품의 공용 원문 저장소로 복제하지 않는다. 2026년 3월 EBSi 해설에는 문제지의 무단 전재·재배포 금지가 명시돼 있다.

2026-10-01에 [EBSi 고2 기출 검색](https://cloud.ebsi.co.kr/ebs/xip/xipc/previousPaperList.ebs?targetCd=D200)과 [2025년 6월 고2 영어 정답·해설](https://wdown.ebsi.co.kr/W61001/01exam/20250604/go2/eng_main_hsj_4A53HZ97_1.pdf)을 추가 확인했다. 검색 화면은 연도·월·영어 과목 조건을 제공한다. 2025년 6월 해설에는 요지·주제·제목, 내용 일치·불일치, 어법, 빈칸 추론 등의 출제 의도가 보인다. 소재는 꽃의 냄새 신호, 시간에 따른 선택, 태아의 손 사용, 아날로그 사무실과 컴퓨터의 유사성처럼 생물·심리·기술을 오간다. 이는 출제 소재와 논리 전개의 예시이며 전체 기출의 빈도 추정은 아니다.

앱의 웹 조사 기능은 [OpenRouter 웹 검색 서버 도구](https://openrouter.ai/docs/guides/features/server-tools/web-search)를 사용해 `ebsi.co.kr` 결과만 받고, 실제 응답에 포함된 공식 URL 주석을 확인한 뒤 새 지문을 작성한다. 검색 발췌문은 요청 중에만 참고하고 저장하지 않는다. 교사가 업로드·붙여넣기 후 승인한 자료는 검색 문맥으로 쓰며, 모델 가중치를 다시 학습시키지는 않는다. 공식 기출의 장문 문구와 생성 지문이 12단어 이상 연속으로 겹치면 결과를 반환하지 않는다. 이 검사는 자동 복제 위험을 줄이는 장치이며 출처·정답의 교사 검토를 대체하지 않는다.

## 원출처를 다루는 방법

공식 문제지에는 영어 지문의 원서·논문 출처가 문항별로 표시되지 않는다. 문구 대조로 2024년 6월의 일부 지문에 대해 Bruce Hood의 *The Self Illusion*, Carl Sagan의 *Pale Blue Dot*, Charles Wheelan의 *Naked Economics* 같은 원저서 후보를 찾았으나, 교육청이 사용한 판본·편집 범위까지 확인한 것은 아니다. 이 후보를 확정 출처나 재사용 허가로 취급하지 않는다. 저작물의 문장 자체는 생성 프롬프트나 공유 자료함에 자동 수집하지 않는다.

새 지문을 만들 때는 교사가 사용 권한을 가진 자작 지문, 공개 사용 조건을 확인한 자료, 정부·학술기관의 1차 자료에 있는 **사실과 논리 구조**를 우선한다. 자료의 문장을 길게 베끼지 않고 새 영어 지문을 작성한 뒤 출처 URL과 작성자, 참고 범위를 남긴다. 이번 시범 문항의 사실 확인용 자료는 [미국 EPA 나무와 식생 보고서](https://www.epa.gov/sites/default/files/2017-05/documents/reducing_urban_heat_islands_ch_2.pdf), [NASA의 빛 이동 설명](https://science.nasa.gov/mission/webb/science-overview/science-explainers/how-does-webb-see-back-in-time/), [NOAA의 산호 백화 설명](https://www.fisheries.noaa.gov/pacific-islands/ecosystems/coral-health-and-threats-pacific-islands), [W3C 접근성 개요](https://www.w3.org/WAI/fundamentals/accessibility-intro/), [간격 학습 실험 초록](https://pubmed.ncbi.nlm.nih.gov/27805865/), [OECD의 인적 자본 분석](https://www.oecd.org/en/publications/2022/11/value-for-money-in-school-education_baf1876f/full-report/component-5.html)이다.

## 지문 채택 규칙

1. 한 지문에 하나의 중심 주장과 이를 지지하거나 제한하는 구체 사례를 둔다. 한 문장만 읽고도 답을 맞히는 지문은 피한다.
2. 빈칸·순서·삽입 유형에는 지시어, 대조, 예시, 인과 관계 같은 유일한 연결 근거가 있어야 한다.
3. 과학·사회과학의 사실을 단순화할 때 조건을 삭제하지 않는다. 예를 들어 산호 백화는 즉시 사망과 같지 않다.
4. 원문이 얕거나, 출처·전송 권한이 불명확하거나, OCR 순서가 흐트러진 자료는 생성 근거로 쓰지 않는다.
5. 문제와 해설에는 지문 안의 근거 위치를 기록하고, 다른 선택지 네 개가 왜 정답이 아닌지 교사가 확인할 수 있게 한다.

## OpenRouter 모델 후보

| 역할 | 모델 | 2026-09-30 표시 가격 입력/출력 100만 토큰당 | 판단 |
| --- | --- | --- | --- |
| 품질 우선 첫 후보 | [Claude Sonnet 5](https://openrouter.ai/anthropic/claude-sonnet-5) | $2 / $10 | 구조화 출력 지원. 고2 문항의 정답 유일성은 별도 검증 필요 |
| 대조 후보 | [GPT-6 Sol](https://openrouter.ai/openai/gpt-6-sol) | $2 / $10 | 구조화 출력 지원. 같은 지문·조건으로 블라인드 비교 |
| 비용 기준선 | [Gemini 3.1 Flash Lite](https://openrouter.ai/google/gemini-3.1-flash-lite) | $0.25 / $1.50 | GA 모델 ID로 업데이트해 품질 기준선으로 유지 |

모델 소개 페이지의 일반 벤치마크는 한국 고2 모의고사 문항 품질을 증명하지 않는다. 운영 기본값은 최소 20개 지문과 주요 유형으로 세 모델을 블라인드 비교하고, 정답 오류·복수 정답·교사 수정 시간·문항 채택률을 기록한 뒤 결정한다. 출력 토큰 6,000개 기준 표시 가격만 적용하면 Sonnet 5와 GPT-6 Sol의 출력 비용은 약 $0.06, Flash Lite는 약 $0.009다. 실제 청구액은 입력·추론·캐시·공급자 설정에 따라 달라진다.

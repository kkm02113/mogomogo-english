# 고2 영어 학력평가 지문 방향과 생성 모델 조사

기준일: 2026-09-30. 고2 전국연합학력평가의 영어 독해 부분을 대상으로 한다. 고3 평가원 모의평가와 혼합하지 않는다.

## 확인한 문제지와 관찰

| 공식 자료 | 확인한 독해 예시 | 설계에 반영할 점 |
| --- | --- | --- |
| [2024년 6월 고2 영어 문제지](https://wdown.ebsi.co.kr/W61001/01exam/20240604/go2/eng_mun_K2745X79.pdf) | 유아의 웃음과 사회적 피드백 29번, 빛의 이동 시간 33번, 투자와 소비 37번, 무료 소프트웨어의 사업 모델 35번 | 심리·과학·경제를 가로지르는 설명형 지문, 사례에서 원리로 넘어가는 전개 |
| [2025년 9월 고2 영어 문제지](https://wdown.ebsi.co.kr/W61001/01exam/20250903/go2/eng_1_mun_97CFC6XF_1.pdf) | 달력과 환경 29번, 공감의 한계 30번, 언어 의미 변화 33번, 종이의 물성 39번, 못과 마찰 37번 | 반례·대조·조건을 이용해 주장을 세우고, 문장 간 논리 연결을 묻는 전개 |
| [2026년 3월 고2 영어 정답·해설](https://wdown.ebsi.co.kr/W61001/01exam/20260324/go2/eng_main_hsj_44678G6H.pdf) | 피아노 공장의 발전 29번, 상상과 두려움 31번, 농업 생산과 토지 36번, 과학적 자기실험 40번 | 지문 주제보다 개념 간 인과·대조·순서를 읽어야 풀리는 문항 |

위 표는 전체 연도·전체 문항의 빈도 분석이 아니라 세 회차에서 직접 확인한 예시다. 확인한 자료의 영어 지문을 제품의 공용 원문 저장소로 복제하지 않는다. 2026년 3월 EBSi 해설에는 문제지의 무단 전재·재배포 금지가 명시돼 있다.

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
| 비용 기준선 | [Gemini 3.1 Flash Lite Preview](https://openrouter.ai/google/gemini-3.1-flash-lite-preview) | $0.25 / $1.50 | 현재 프로토타입의 저비용 계열. 품질 기준선으로 유지 |

모델 소개 페이지의 일반 벤치마크는 한국 고2 모의고사 문항 품질을 증명하지 않는다. 운영 기본값은 최소 20개 지문과 주요 유형으로 세 모델을 블라인드 비교하고, 정답 오류·복수 정답·교사 수정 시간·문항 채택률을 기록한 뒤 결정한다. 출력 토큰 6,000개 기준 표시 가격만 적용하면 Sonnet 5와 GPT-6 Sol의 출력 비용은 약 $0.06, Flash Lite는 약 $0.009다. 실제 청구액은 입력·추론·캐시·공급자 설정에 따라 달라진다.

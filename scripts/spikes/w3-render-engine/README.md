# W3 비교 실험 (선택 전, 제품 코드 아님)

이 폴더는 W3 스파이크 전용이다. 앱·API·생성 파이프라인에서 import하지 않는다. 엔진을 선택해도 이 코드를 그대로 제품에 붙이지 않는다. 설명과 추천은 `docs/decisions/render-engine.md`다.

## 입력과 결과

- `fixtures.mjs`: 직접 쓴 5문항 공유 지문 / W2 고유 20유형 포함 28문항 / 서술형 포함 6문항. W2 zod를 통과시킨다. 도표·안내문 자리는 topic 길이 대체이며 해당 유형 구현이 아니다.
- `document.mjs`: 후보에 공통인 비교 표현. 최종 renderer contract나 완성된 LayoutProfile이 아니다.
- `pdf-lib.mjs`, `html.mjs`, `typst.mjs`: 실험용 어댑터. 현재 앱의 PDF는 건드리지 않는다.
- `run.mjs`: 각 문서 3회 출력. 실제 PDF signature와 페이지 수를 검사한다. 엔진 초기화 시간을 별도로 기록한다.
- `inspect-pdfs.py`, `render-pages.py`: 자체 합성 PDF만 검사·렌더한다. 사설 시험지 입력 도구가 아니다.
- `gallery.mjs`, `serve.mjs`: 결과 폴더만 loopback으로 표시한다. `.env`·private·프로젝트 루트는 제공하지 않는다.

## 임시 도구 (프로젝트 의존성 변경 없음)

Typst 도구는 `/tmp/mogomogo-w3-tools`에만 두었다. 저장소 package.json/lockfile에 추가하지 않는다. 표준 npm 배포 0.7.0의 JS/WASM과 idb 7.1.1만 사용했다. 실제 배포에 도입하려면 사용자 선택과 구현 PR이 필요하다.

재현할 때 프로젝트 밖 경로를 사용한다.

```sh
npm install --prefix /tmp/mogomogo-w3-tools --ignore-scripts --no-save --package-lock=false @myriaddreamin/typst.ts@0.7.0 @myriaddreamin/typst-ts-web-compiler@0.7.0 idb@7.1.1
curl -fL 'https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssymbols/NotoSansSymbols%5Bwght%5D.ttf' -o /tmp/mogomogo-w3-tools/NotoSansSymbols.ttf
curl -fL https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssymbols/OFL.txt -o /tmp/mogomogo-w3-tools/NotoSansSymbols-OFL.txt
node --experimental-strip-types scripts/spikes/w3-render-engine/run.mjs --typst-root /tmp/mogomogo-w3-tools
python3 -B scripts/spikes/w3-render-engine/inspect-pdfs.py
python3 -B scripts/spikes/w3-render-engine/render-pages.py
node scripts/spikes/w3-render-engine/gallery.mjs
node scripts/spikes/w3-render-engine/serve.mjs
```

Python은 pdfplumber·Pillow, 렌더는 pdftoppm을 사용한다. 이번 세션은 Codex bundled Python 3.12 / Poppler를 사용했다. 재현 환경에 없으면 별도 도구 준비가 필요하다. 브라우저 인쇄는 갤러리의 HTML → 인쇄 버튼에서 수동 확인하며 별도 관찰 JSON을 남겼다. 런너가 브라우저 저장물을 생성한 것으로 간주하지 않는다.

## 글꼴과 한계

본문은 기존 `public/fonts/NanumGothic-Regular.ttf` 및 OFL.txt를 사용한다. 이 파일에는 U+2460~2464가 없다. 명시적 fallback은 Google Fonts의 Noto Sans Symbols(OFL)이며 **임시 비교 도구 폴더에만** 다운로드했다. 원문자 코드포인트의 실제 glyph ID가 0이 아님을 확인했다. 폰트 SHA-256은 결과 JSON에 기록했으며 런너가 기록된 해시와 다른 글꼴이면 출력 전에 중단한다. 다운로드 링크가 바뀌어도 다른 입력으로 측정값을 조용히 덮어쓰지 않는다. SDK도 외부 기본 폰트 로드를 끄고 두 글꼴의 바이트만 넣는다.

시간은 macOS 로컬 n=3, 동일 문서 캐시가 있는 반복값이다. 서버 cold start·휴대폰·Vercel 실제 함수 번들·실물 프린터는 미측정이다. RSS는 순차 실행 누적값이라 메모리 순위에 쓰지 않는다. 모든 엔진의 문단/보기 간격까지 동일하다는 뜻은 아니며, 본문 실제 줄 간격만 좌표로 맞췄다. Typst의 top-edge/leading 변환은 이 비교 글꼴용이고 범용 구현이 아니다. 완성된 W3 수용 기준 검사가 아니다.

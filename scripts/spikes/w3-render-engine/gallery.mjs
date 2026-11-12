import { readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const out = resolve(process.argv[2] || 'outputs/w3-render-engine');
const metrics = JSON.parse(await readFile(join(out, 'metrics.json'), 'utf8'));
const names = {
  'pdf-lib': 'A · pdf-lib 확장',
  chromium: 'B · HTML + Chromium',
  'typst-wasm': 'D · Typst WASM',
};
const cards = Object.entries(names).map(([engine, name]) => {
  const row = metrics.rows.find((r) => r.engine === engine && r.fixture === 'mock-28');
  return `<article><h2>${name}</h2><p>${row.pages}쪽 · ${(row.bytes / 1000).toFixed(1)} kB · 문서 첫 출력 ${row.firstMs}ms</p><a href="/${engine}-mock-28.pdf"><img alt="${name} PDF 첫 쪽" src="/${engine}-mock-28-1.png"></a><p><a href="/${engine}-shared-5.pdf">5문항</a> · <a href="/${engine}-mock-28.pdf">28문항 PDF</a> · <a href="/${engine}-worksheet.pdf">내신형</a> · <a href="/${engine}-mock-28-contact.png">전체 쪽</a></p></article>`;
});
await writeFile(
  join(out, 'index.html'),
  `<!doctype html><html lang="ko"><meta charset="utf-8"><title>W3 조판 엔진 비교</title><style>
body{font:16px system-ui,sans-serif;background:#edf1ee;color:#20362c;margin:0}main{max-width:1360px;margin:auto;padding:26px}h1{margin:8px 0;font-size:28px}h2{font-size:19px;margin:0}p{line-height:1.6}.badge{display:inline-block;padding:6px 12px;background:#d4e7d8;border-radius:20px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}article{background:white;border:1px solid #c9d5cd;border-radius:12px;padding:16px}article img{width:100%;border:1px solid #ddd}a{color:#235c46}.note{padding:16px;background:white;border-left:4px solid #6d8f7a;margin:20px 0}small{color:#52695b}@media(max-width:850px){.grid{grid-template-columns:1fr}}</style>
<main><span class="badge">스파이크 · 엔진 선택 대기</span><h1>같은 문항을 세 엔진으로 출력했습니다</h1><p>합성 자료 · A4 / 2단 · 9.5pt / 실제 본문 줄 간격 13.5pt · NanumGothic + Noto Sans Symbols<br><small>실험 전용입니다. 운영 앱·Vercel·DB는 변경하지 않았습니다. 로컬 macOS 측정이며 서버 성능 보장이 아닙니다.</small></p>
<div class="grid">${cards.join('')}</div><div class="note"><strong>C · 같은 HTML의 브라우저 인쇄</strong><p>Chrome 인쇄 미리보기에서 1 / 7 / 2쪽을 확인했습니다. 이 환경의 저장 대화상자는 저장 버튼이 비활성이어서 파일 크기·저장 시간은 미측정입니다. 위 B 이미지가 C의 저장 결과라는 뜻은 아닙니다.</p><a href="/shared-5.html">5문항 인쇄용 HTML</a> · <a href="/mock-28.html">28문항 인쇄용 HTML</a> · <a href="/worksheet.html">내신형 인쇄용 HTML</a></div>
<div class="note"><strong>추천안: D · Typst WASM을 서버에서 실행하고, 생성된 PDF 자체를 미리보기</strong><p>조판 전용 엔진이며 전체 Chromium 실행 파일을 추가하지 않아도 됩니다. 신규 패키지·폰트 승인과 실제 Linux 함수 번들 검증은 선택 후 별도 구현 단계입니다. 자동 결정하거나 제품에 연결하지 않습니다.</p></div></main></html>`,
);
console.log(join(out, 'index.html'));

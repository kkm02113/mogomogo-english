const escape = (text) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export function renderHtml(document, profile) {
  const { page, columns } = profile;
  const text = (p) =>
    p.runs.map((r) => (r.underline ? `<u>${escape(r.text)}</u>` : escape(r.text))).join('');
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><title>${escape(document.title)}</title>
<style>
@font-face{font-family:Spike;src:url('/font.ttf')}@font-face{font-family:Symbols;src:url('/symbols.ttf')}*{box-sizing:border-box}body{font-family:Spike,Symbols,sans-serif;color:#161c18;margin:0;font-size:${profile.bodyPt}pt;line-height:${profile.leadingPt}pt}
@page{size:${page.widthMm}mm ${page.heightMm}mm;margin:${page.margin.top}mm ${page.margin.right}mm ${page.margin.bottom}mm ${page.margin.left}mm;@top-center{content:${JSON.stringify(document.header)};font-family:Spike;font-size:9pt}@bottom-center{content:counter(page) " / " counter(pages);font-family:Spike;font-size:8pt}}
main{column-count:${columns.count};column-gap:${columns.gapMm}mm;column-rule:${columns.dividerPt}pt solid #666;column-fill:auto}
.block{break-inside:avoid; margin:0 0 ${profile.questionGapPt}pt}p{margin:0 0 5pt;orphans:2;widows:2;white-space:pre-wrap;overflow-wrap:anywhere}
.stem{font-size:${profile.stemPt}pt;break-after:avoid}.gloss{font-size:8pt;text-align:right}.choice{margin-bottom:2pt}.box{border:.5pt solid #333;padding:5pt}.answer{line-height:20pt}u{text-underline-offset:2pt;text-decoration-thickness:.5pt}
.toolbar{font:14px sans-serif;padding:16px;background:#edf3ef;display:flex;justify-content:space-between}.toolbar button{font:inherit;padding:8px 16px}
@media screen{body{background:#ddd}.paper{width:210mm;min-height:297mm;margin:16px auto;padding:22mm 16mm 18mm;background:white}main{column-fill:balance}}
@media print{.toolbar{display:none}.paper{padding:0}}
</style><div class="toolbar"><span>W3 비교용 · 제품 렌더러 아님 · ${escape(document.title)}</span><button onclick="window.print()">브라우저 인쇄</button></div>
<div class="paper"><main>${document.blocks.map((b) => `<section class="block" data-id="${escape(b.id)}">${b.paragraphs.map((p) => `<p class="${p.role || ''} ${p.box ? 'box' : ''}">${text(p)}</p>`).join('')}</section>`).join('')}</main></div></html>`;
}

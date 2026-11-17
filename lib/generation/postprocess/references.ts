const circled = '①②③④⑤';
const explicit = /[①-⑤]|\b[1-5]\s*번|\boption\s*[1-5]\b/gi;
const numberBeforeKoreanLabel =
  /(?<![\d.])[1-5](?:\s*(?:[,/·]|와|과|및|또는)\s*[1-5])*\s*(?:이|가|은|는)?\s*(?:정답|오답|맞|틀|옳|근거)/;
const numberBeforeEnglishLabel =
  /(?<![\d.])[1-5](?:\s*(?:,|and|or)\s*[1-5])*\s+(?:is|are|was|were)\s+(?:the\s+)?(?:answer|correct|incorrect|right|wrong)\b/i;
export function hasAmbiguousReference(text: string): boolean {
  const remaining = text.replace(explicit, '');
  return (
    /(?:정답|선택지|보기|answer|choice)\s*(?:은|는|이|가|is|:)?\s*[1-5](?!\d)/i.test(remaining) ||
    numberBeforeKoreanLabel.test(remaining) ||
    numberBeforeEnglishLabel.test(remaining)
  );
}
export function remapReferences(text: string, map: (index: number) => number): string {
  return text.replace(explicit, (match) => {
    const c = circled.indexOf(match);
    if (c >= 0) return circled[map(c + 1) - 1];
    return match.replace(/[1-5]/, (digit) => String(map(Number(digit))));
  });
}

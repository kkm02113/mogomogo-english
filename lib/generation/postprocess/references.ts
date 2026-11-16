const circled = '①②③④⑤';
const explicit = /[①-⑤]|\b[1-5]\s*번|\boption\s*[1-5]\b/gi;
export function hasAmbiguousReference(text: string): boolean {
  const remaining = text.replace(explicit, '');
  return /(?:정답|선택지|보기|answer|choice)\s*(?:은|는|이|가|은\s*|is|:)\s*[1-5](?!\d)/i.test(
    remaining,
  );
}
export function remapReferences(text: string, map: (index: number) => number): string {
  return text.replace(explicit, (match) => {
    const c = circled.indexOf(match);
    if (c >= 0) return circled[map(c + 1) - 1];
    return match.replace(/[1-5]/, (digit) => String(map(Number(digit))));
  });
}

export function makeTextReferenceFile(title: string, text: string): File {
  const content = text.trim();
  if (content.length < 10) throw new Error('등록할 텍스트를 10자 이상 입력해 주세요.');
  if (content.length > 200_000) throw new Error('텍스트는 20만 자 이하로 입력해 주세요.');
  const name =
    (title.trim() || '붙여넣은 자료')
      .replace(/[\\/\x00-\x1f]/g, '_')
      .slice(0, 170)
      .trim() || '붙여넣은 자료';
  return new File([content], `${name}.txt`, { type: 'text/plain' });
}

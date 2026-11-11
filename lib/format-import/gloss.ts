/** Count asterisk-delimited glossary entries, including phrases and multiple entries per line. */
export function countGlossEntries(text: string): number {
  if (!/^\s*\*/.test(text)) return 0;
  return (text.match(/\*+\s*[A-Za-z][^*:\n]*[:：]/g) || []).length;
}

import { XMLParser } from 'fast-xml-parser';
import { ApiError } from '../http.ts';
import { boundedZip, decodeUtf8 } from './format.ts';
import type { ReferenceFormat } from './store';
import type { ReferenceParagraph } from './types';

export { detectReferenceFormat } from './format.ts';
export type ExtractedReference = { paragraphs: ReferenceParagraph[]; warnings: string[] };
const MAX_TEXT = 200_000;

function paragraphsFromText(text: string, page: number | null): ReferenceParagraph[] {
  return text.replace(/\r\n?/g, '\n').split(/\n\s*\n+/).flatMap(block => {
    const clean = block.replace(/[ \t]+/g, ' ').trim();
    if (!clean) return [];
    const chunks: ReferenceParagraph[] = [];
    for (let start = 0; start < clean.length; start += 8000) chunks.push({ ordinal: 0, page, text: clean.slice(start, start + 8000) });
    return chunks;
  });
}

type XmlNode = Record<string, unknown>;
function extractHwpxParagraphs(xml: string): string[] {
  const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: true, processEntities: false });
  const root = parser.parse(xml) as XmlNode[];
  const out: string[] = [];
  const textInside = (nodes: unknown): string => {
    if (!Array.isArray(nodes)) return '';
    return nodes.map(node => {
      if (!node || typeof node !== 'object') return '';
      return Object.entries(node as XmlNode).map(([key, value]) => {
        if (key === '#text') return String(value);
        return textInside(value);
      }).join('');
    }).join('');
  };
  const walk = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      for (const [key, value] of Object.entries(node as XmlNode)) {
        if (key === 'hp:p' || key === 'p') { const text = textInside(value).trim(); if (text) out.push(text); }
        else walk(value);
      }
    }
  };
  walk(root);
  return out;
}

export async function extractReference(bytes: Uint8Array, format: ReferenceFormat): Promise<ExtractedReference> {
  let paragraphs: ReferenceParagraph[] = [];
  const warnings: string[] = [];
  if (format === 'txt') {
    paragraphs = paragraphsFromText(decodeUtf8(bytes), null);
  } else if (format === 'docx') {
    boundedZip(bytes);
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    paragraphs = paragraphsFromText(result.value, null);
    if (result.messages.length) warnings.push('문서 서식을 모두 보존하지 못했을 수 있습니다.');
  } else if (format === 'hwpx') {
    const entries = boundedZip(bytes);
    const sections = Object.keys(entries).filter(name => /^Contents\/section\d+\.xml$/.test(name)).sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
    for (const section of sections) for (const text of extractHwpxParagraphs(decodeUtf8(entries[section]))) paragraphs.push(...paragraphsFromText(text, null));
  } else if (format === 'pdf') {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: Uint8Array.from(bytes), useSystemFonts: true, disableFontFace: true });
    const pdf = await task.promise;
    try {
      if (pdf.numPages > 100) throw new ApiError('PDF는 100쪽 이하만 추출할 수 있습니다.');
      for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
        const page = await pdf.getPage(pageNo);
        const content = await page.getTextContent();
        const items = content.items.filter((item): item is typeof item & { str: string; transform: number[] } => 'str' in item && !!item.str.trim());
        const positions = items.map(item => ({ x: item.transform[4], y: item.transform[5], text: item.str }));
        const width = page.getViewport({ scale: 1 }).width;
        const left = positions.filter(item => item.x < width * .44);
        const right = positions.filter(item => item.x > width * .56);
        if (left.length >= 5 && right.length >= 5 && left.some(a => right.some(b => Math.abs(a.y - b.y) < 10))) warnings.push(`${pageNo}쪽은 다단 편집일 수 있어 읽는 순서를 확인해 주세요.`);
        const lines: string[] = [];
        let lastY: number | null = null;
        for (const item of positions) {
          if (lastY === null || Math.abs(item.y - lastY) > 4) lines.push(item.text);
          else lines[lines.length - 1] += ` ${item.text}`;
          lastY = item.y;
        }
        // PDF text items expose lines, not paragraph boundaries. Keep a page's
        // reading order together and let paragraphsFromText make bounded chunks.
        paragraphs.push(...paragraphsFromText(lines.join(' '), pageNo));
      }
    } finally { await task.destroy(); }
  }
  const total = paragraphs.reduce((sum, item) => sum + item.text.length, 0);
  if (total > MAX_TEXT) throw new ApiError('추출 텍스트는 200,000자를 넘을 수 없습니다.');
  if (!paragraphs.length || total < 10) throw new ApiError('텍스트를 찾지 못했습니다. 스캔 PDF라면 텍스트가 있는 원본을 사용해 주세요.');
  paragraphs = paragraphs.map((item, ordinal) => ({ ...item, ordinal }));
  return { paragraphs, warnings };
}

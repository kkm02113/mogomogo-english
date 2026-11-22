import { readExamDraft, toExamV2, type Exam } from '../exam';
import {
  layoutQuota,
  savedLayoutSchema,
  saveLayoutSchema,
  type SavedLayout,
  type SaveLayout,
} from '../format-import/layout-workspace';

const exams = 'mogo_mock_exams';
const layouts = 'mogo_mock_layouts';

function readEntries<T>(key: string, parse: (entry: unknown) => T): T[] {
  const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
  if (!Array.isArray(value)) throw new Error('브라우저 저장 내용을 확인할 수 없습니다.');
  return value.map(parse);
}

function writeEntries<T>(key: string, entries: T[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(entries));
  } catch {
    throw new Error('이 브라우저에 저장하지 못했습니다. 저장 공간을 확인해 주세요.');
  }
}

export function listPreviewExams() {
  return readEntries(exams, readExamDraft);
}

export function savePreviewExam(exam: Exam) {
  const other = listPreviewExams().filter((item) => item.id !== exam.id);
  writeEntries(exams, [exam, ...other].map(toExamV2));
}

export function deletePreviewExam(id: string) {
  writeEntries(
    exams,
    listPreviewExams()
      .filter((item) => item.id !== id)
      .map(toExamV2),
  );
}

export function listPreviewLayouts(): SavedLayout[] {
  return readEntries(layouts, (entry) => savedLayoutSchema.parse(entry));
}

export function savePreviewLayout(value: SaveLayout) {
  const entry = savedLayoutSchema.parse(saveLayoutSchema.parse(value));
  const other = listPreviewLayouts().filter((item) => item.id !== entry.id);
  if (other.length >= layoutQuota) throw new Error('양식은 20개까지 저장할 수 있습니다.');
  writeEntries(layouts, [entry, ...other]);
}

export function deletePreviewLayout(id: string) {
  writeEntries(
    layouts,
    listPreviewLayouts().filter((entry) => entry.id !== id),
  );
}

export function clearPreviewData() {
  for (const key of [exams, layouts]) {
    try {
      sessionStorage.removeItem(key);
    } catch {}
  }
}

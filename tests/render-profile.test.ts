import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultExamSettings } from '../lib/domain/exam-v2.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { layoutProfileSchema } from '../lib/render/profile.ts';

test('defaults preserve paper, columns and worksheet family with absolute measured typography', () => {
  const a4 = defaultLayoutProfile(defaultExamSettings);
  assert.deepEqual([a4.page.widthMm, a4.page.heightMm], [210, 297]);
  assert.deepEqual(a4.type.body, { family: 'serif', sizePt: 11.5, leading: 17.16 });
  assert.equal(a4.type.stem.sizePt, 11.5);
  assert.equal(a4.type.number.sizePt, 14);
  const b4 = defaultLayoutProfile({ ...defaultExamSettings, paper: 'B4', columns: 1 }, 'worksheet');
  assert.deepEqual([b4.page.widthMm, b4.page.heightMm, b4.columns.count], [257, 364, 1]);
  assert.equal(b4.family, 'worksheet');
  assert.equal(
    defaultLayoutProfile({ ...defaultExamSettings, showPoints: false }).points.format,
    'none',
  );
  assert.deepEqual(a4.confidence, {});
  assert.equal(a4.source.pages, 0);
});

test('all section08 fields and defaulted metrics survive validation and changes', () => {
  const profile = defaultLayoutProfile(defaultExamSettings);
  const changed = {
    ...profile,
    family: 'worksheet',
    page: { widthMm: 257, heightMm: 364, margin: { top: 21, bottom: 22, left: 23, right: 24 } },
    columns: { count: 1, gapMm: 9, divider: { show: true, widthPt: 0.5 } },
    header: {
      lines: [
        { align: 'right', template: '{학원명} {학년} {과목} {회차} {쪽} {제목}', sizePt: 15 },
      ],
      rule: false,
    },
    footer: { pageNumber: '- n -', align: 'left', sizePt: 10 },
    studentBox: { show: true, fields: ['class', 'number', 'name'] },
    type: {
      body: { family: 'sans', sizePt: 12, leading: 19 },
      stem: { sizePt: 13, bold: false },
      number: { format: '[n]', bold: false, sizePt: 15 },
    },
    question: { gapMm: 7, keepGroupOnPage: false },
    choices: { marker: 'alpha', inlineMaxChars: 24 },
    points: { format: '(n점)', position: 'stem-end' },
    groupHeader: { boxed: true },
    gloss: { align: 'left', sizePt: 11 },
    boxes: { givenSentence: false, summary: false },
    metrics: Object.fromEntries(
      Object.entries(profile.metrics).map(([key, value]) => [
        key,
        key === 'answerKeyColumns' ? 3 : value + 0.1,
      ]),
    ),
    confidence: { 'page.widthMm': 0.9, 'type.body.leading': 0.7 },
    source: { kind: 'photo', pages: 2, analyzedAt: '2026-11-12T00:00:00.000Z' },
  };
  assert.deepEqual(layoutProfileSchema.parse(changed), changed);
  const base: Record<string, unknown> = { ...profile };
  delete base.metrics;
  assert.deepEqual(layoutProfileSchema.parse(base).metrics, profile.metrics);
});

test('rejects invalid geometry, invalid fields, unknown placeholders and official branding', () => {
  const base = defaultLayoutProfile(defaultExamSettings);
  const invalid = [
    { ...base, page: { ...base.page, widthMm: 0 } },
    { ...base, page: { ...base.page, margin: { ...base.page.margin, left: 220 } } },
    { ...base, columns: { ...base.columns, gapMm: 220 } },
    { ...base, type: { ...base.type, body: { ...base.type.body, leading: 0 } } },
    { ...base, type: { ...base.type, body: { ...base.type.body, sizePt: Infinity } } },
    { ...base, confidence: { body: 1.1 } },
    { ...base, source: { ...base.source, pages: -1 } },
    { ...base, source: { ...base.source, analyzedAt: 'unknown' } },
    { ...base, studentBox: { ...base.studentBox, fields: ['name', 'name'] } },
    { ...base, metrics: { ...base.metrics, blankLengthMm: -1 } },
    { ...base, unknown: true },
    ...['{비밀}', '{학원명', '교육청 공식 시험', '한국교육과정평가원', '전국연합학력평가'].map(
      (template) => ({
        ...base,
        header: { ...base.header, lines: [{ align: 'left', template, sizePt: 12 }] },
      }),
    ),
  ];
  for (const profile of invalid)
    assert.equal(layoutProfileSchema.safeParse(profile).success, false);
});

test('reserves header, footer and student fields in margins and rejects unusable columns', () => {
  const base = defaultLayoutProfile(defaultExamSettings);
  for (const candidate of [
    {
      ...base,
      header: { ...base.header, lines: [{ align: 'center', template: '{제목}', sizePt: 80 }] },
    },
    { ...base, footer: { ...base.footer, sizePt: 60 } },
    {
      ...base,
      page: { ...base.page, heightMm: 90, margin: { ...base.page.margin, top: 28, bottom: 18 } },
    },
    { ...base, columns: { ...base.columns, gapMm: 130 } },
    { ...base, metrics: { ...base.metrics, bodyIndentMm: 100 } },
    { ...base, metrics: { ...base.metrics, boxInsetMm: 50 } },
    { ...base, metrics: { ...base.metrics, studentBoxHeightMm: 30 } },
  ])
    assert.equal(layoutProfileSchema.safeParse(candidate).success, false);
});

import { defaultExamSettings } from '../domain/exam-v2.ts';
import { defaultLayoutProfile } from '../render/defaults.ts';
import { layoutProfileSchema, type LayoutProfile } from '../render/profile.ts';
import { importMedian } from './layout-page-evidence.ts';
import { measureScanRaster } from './scan-geometry.ts';
import { isScanPdf, readScanRasters, ScanLayoutError, type ScanPaper } from './scan-raster.ts';
import {
  scanStructureSchema,
  type ScanStructure,
  type ScanStructureReader,
} from './scan-structure.ts';

type PageMeasure = NonNullable<ReturnType<typeof measureScanRaster>>;
type Notice =
  | 'SCAN_REVIEW_REQUIRED'
  | 'PHOTO_PAPER_ASSUMED'
  | 'SCAN_PAGE_SKIPPED'
  | 'SCAN_COLUMNS_UNCERTAIN'
  | 'SCAN_DESKEW_LIMIT'
  | 'SCAN_STRUCTURE_UNAVAILABLE'
  | 'SCAN_STRUCTURE_DISAGREES';

const marginFields = ['left', 'right', 'top', 'bottom'] as const;

function aggregateMeasurements(pages: PageMeasure[]) {
  const two = pages.filter((page) => page.columns === 2);
  const one = pages.length - two.length;
  const columns = two.length === one ? null : two.length > one ? (2 as const) : (1 as const);
  const supported = columns === 2 ? two : pages.filter((page) => page.columns === 1);
  const median = (values: (number | null)[]) =>
    importMedian(values.filter((value): value is number => value !== null));
  return {
    columns,
    divider: columns === 2 ? two.some((page) => page.divider) : columns === 1 ? false : null,
    headerRule: pages.some((page) => page.headerRule),
    gapMm: median(supported.map((page) => page.gapMm)),
    marginMm: {
      left: median(pages.map((page) => page.marginMm.left)),
      right: median(pages.map((page) => page.marginMm.right)),
      top: median(pages.map((page) => page.marginMm.top)),
      bottom: median(pages.map((page) => page.marginMm.bottom)),
    },
    skewDegrees: pages.map((page) => page.angle),
  };
}

function draftProfile(
  source: LayoutProfile['source'],
  size: { widthMm: number; heightMm: number },
  measurements: ReturnType<typeof aggregateMeasurements>,
  structure: ScanStructure | null,
) {
  const columns = measurements.columns ?? 2;
  const paper = Math.abs(size.widthMm - 257) < 2 && Math.abs(size.heightMm - 364) < 2 ? 'B4' : 'A4';
  const fallback = defaultLayoutProfile(
    { ...defaultExamSettings, columns, paper },
    columns === 1 ? 'worksheet' : 'mock',
  );
  const confidence: LayoutProfile['confidence'] = {
    'page.widthMm': source.kind === 'scan-pdf' ? 0.65 : 0.5,
    'page.heightMm': source.kind === 'scan-pdf' ? 0.65 : 0.5,
    'columns.count': measurements.columns === null ? 0 : 0.65,
    'columns.gapMm': measurements.gapMm === null ? 0 : 0.58,
    'columns.divider.show': measurements.divider === null ? 0 : 0.6,
    'columns.divider.widthPt': 0,
    'header.lines': structure?.headerAlignments ? 0.35 : 0,
    'header.rule': measurements.headerRule ? 0.6 : 0,
    footer: 0,
    studentBox: 0,
    'type.body.family': 0,
    'type.body.sizePt': 0,
    'type.body.leading': 0,
    'type.stem.sizePt': 0,
    'type.stem.bold': 0,
    'type.number.format': structure && structure.number !== 'unknown' ? 0.35 : 0,
    'type.number.bold': 0,
    'type.number.sizePt': 0,
    'question.gapMm': 0,
    'question.keepGroupOnPage': 0,
    'choices.marker': structure && structure.choices !== 'unknown' ? 0.35 : 0,
    'choices.inlineMaxChars': 0,
    'points.format': structure && structure.points !== 'unknown' ? 0.35 : 0,
    'groupHeader.boxed': structure && structure.groupBox !== 'unknown' ? 0.35 : 0,
    'gloss.align': 0,
    'gloss.sizePt': 0,
    'boxes.givenSentence': structure && structure.givenBox !== 'unknown' ? 0.35 : 0,
    'boxes.summary': structure && structure.summaryBox !== 'unknown' ? 0.35 : 0,
    metrics: 0,
  };
  for (const field of marginFields)
    confidence[`page.margin.${field}`] = measurements.marginMm[field] === null ? 0 : 0.6;
  const profile = layoutProfileSchema.safeParse({
    ...fallback,
    page: { ...fallback.page, ...size },
    confidence,
    source,
  });
  if (!profile.success) throw new ScanLayoutError('SCAN_PAGE_SIZE');
  return profile.data;
}

export async function importScanLayout(
  bytes: Uint8Array,
  {
    paper,
    analyzedAt = new Date().toISOString(),
    inspectStructure,
  }: { paper?: ScanPaper; analyzedAt?: string; inspectStructure?: ScanStructureReader } = {},
) {
  const kind = isScanPdf(bytes) ? 'scan-pdf' : 'photo';
  const notices: Notice[] = ['SCAN_REVIEW_REQUIRED'];
  if (kind === 'photo' && !paper) notices.push('PHOTO_PAPER_ASSUMED');

  let size: { widthMm: number; heightMm: number } | undefined;
  let sample: Uint8Array | undefined;
  let pages = 0;
  const observations: PageMeasure[] = [];
  for await (const raster of readScanRasters(bytes, paper ?? 'A4')) {
    const { widthMm, heightMm, canvas } = raster;
    if (heightMm <= widthMm || widthMm < 100 || heightMm > 500)
      throw new ScanLayoutError('SCAN_PAGE_SIZE');
    size ??= { widthMm, heightMm };
    if (Math.abs(widthMm - size.widthMm) > 1 || Math.abs(heightMm - size.heightMm) > 1)
      throw new ScanLayoutError('SCAN_PAGE_SIZE');
    pages++;
    const observed = measureScanRaster(raster);
    if (!observed) continue;
    observations.push(observed);
    if (inspectStructure && !sample) sample = canvas.toBuffer('image/png');
  }
  if (!size || !observations.length) throw new ScanLayoutError('SCAN_NO_LAYOUT');
  if (observations.length < pages) notices.push('SCAN_PAGE_SKIPPED');

  const measurements = aggregateMeasurements(observations);
  if (measurements.columns === null) notices.push('SCAN_COLUMNS_UNCERTAIN');
  if (measurements.skewDegrees.some((degrees) => Math.abs(degrees) >= 2.95))
    notices.push('SCAN_DESKEW_LIMIT');
  let structure: ScanStructure | null = null;
  if (inspectStructure && sample) {
    try {
      structure = scanStructureSchema.parse(await inspectStructure(sample));
    } catch {
      notices.push('SCAN_STRUCTURE_UNAVAILABLE');
    }
  }
  if (
    measurements.columns &&
    structure &&
    structure.columns !== 'unknown' &&
    structure.columns !== (measurements.columns === 1 ? 'one' : 'two')
  )
    notices.push('SCAN_STRUCTURE_DISAGREES');

  const profile = draftProfile({ kind, pages, analyzedAt }, size, measurements, structure);
  const reviewFields = Object.keys(profile.confidence).filter(
    (key) => profile.confidence[key] < 0.7,
  );
  return {
    profile,
    measurements: { ...size, ...measurements, measuredPages: observations.length },
    structure,
    notices,
    reviewFields,
  };
}

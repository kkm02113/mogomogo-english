import { runReferenceBaseline } from './reference-baseline.mjs';
import { renderLayoutReport } from './reference-layout-report.mjs';

await runReferenceBaseline('docs/specs/mock-layout-measured.md', renderLayoutReport);

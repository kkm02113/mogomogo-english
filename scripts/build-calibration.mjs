import { runReferenceBaseline } from './reference-baseline.mjs';
import { format } from 'prettier';

await runReferenceBaseline('data/calibration/high2-reading.json', ({ calibration }) =>
  format(JSON.stringify(calibration), { parser: 'json' }),
);

import { runReferenceBaseline } from './reference-baseline.mjs';
import { format, resolveConfig } from 'prettier';
import { fileURLToPath } from 'node:url';

const formatOptions = await resolveConfig(
  fileURLToPath(new URL('../data/calibration/high2-reading.json', import.meta.url)),
);

await runReferenceBaseline('data/calibration/high2-reading.json', ({ calibration }) =>
  format(JSON.stringify(calibration), { ...formatOptions, parser: 'json' }),
);

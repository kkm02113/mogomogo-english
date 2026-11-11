import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const hardening = readFileSync(
  new URL('../supabase/migrations/20261001_04_hardening.sql', import.meta.url),
  'utf8',
);

test('deployed schema removes direct exam writes so save_exam owns the quota', () => {
  assert.match(
    hardening,
    /revoke\s+insert\s*,\s*update\s+on\s+public\.exams\s+from\s+authenticated/i,
  );
});

test('reference approval locks the document before changing chunks or status', () => {
  const approval = hardening.split(
    'create or replace function public.approve_reference_document',
  )[1];
  assert.ok(approval);
  const lock = approval.indexOf('for update');
  const deletion = approval.indexOf('delete from public.reference_chunks');
  assert.ok(lock > 0 && deletion > lock);
  assert.match(
    approval.slice(0, deletion),
    /v_status\s+not\s+in\s*\('extracted'\s*,\s*'approved'\)/i,
  );
});

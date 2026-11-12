import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const name = '20261112_01_exam_v2.sql';
const directory = new URL('../supabase/migrations/', import.meta.url);
test('v2 migration preserves authentication, locks, ownership and grants with quota 300', () => {
  const sql = readFileSync(new URL(name, directory), 'utf8');
  const save = sql.split('create or replace function public.approve_reference_document')[0];
  for (const contract of [
    /security definer/i,
    /search_path = public, pg_temp/i,
    /auth\.uid\(\)/,
    /pg_advisory_xact_lock/,
    /for update/i,
    /v_owner <> v_uid/,
    />= 300/,
    /jsonb_array_length\(p_data->'questions'\) > 60/,
    /where public\.exams\.user_id = v_uid/i,
    /from public, anon/,
    /to authenticated/,
  ])
    assert.match(save, contract);
  const approve = sql.split('create or replace function public.approve_reference_document')[1];
  assert.ok(approve);
  assert.match(approve, /user_id = v_uid for update/);
  assert.match(approve, /v_status not in \('extracted','approved'\)/);
  assert.doesNotMatch(approve, /grade\s*=/i);
  assert.match(approve, /search_path = public, pg_temp/i);
  assert.match(approve, /from public, anon/);
});
test('all eight pre-W2 migrations remain byte-for-byte immutable', () => {
  const hash = createHash('sha256');
  const paths = readdirSync(directory)
    .filter((path) => path < name)
    .sort();
  assert.equal(paths.length, 8);
  for (const path of paths) {
    hash.update(path);
    hash.update(readFileSync(new URL(path, directory)));
  }
  assert.equal(
    hash.digest('hex'),
    'b3d3de07967dd171856301007d5e274c41f4c594ba485176b206db9570f4338d',
  );
});

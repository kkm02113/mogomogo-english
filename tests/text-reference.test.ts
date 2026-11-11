import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTextReferenceFile } from '../lib/references/text-file.ts';

test('pasted text enters the existing private TXT reference workflow', async () => {
  const file = makeTextReferenceFile(
    '생태/도시 자료',
    '  A thoughtful paragraph about city trees.  ',
  );
  assert.equal(file.name, '생태_도시 자료.txt');
  assert.equal(file.type, 'text/plain');
  assert.equal(await file.text(), 'A thoughtful paragraph about city trees.');
});

test('empty pasted text is rejected before a reference upload is reserved', () => {
  assert.throws(() => makeTextReferenceFile('메모', '    '), /텍스트/);
});

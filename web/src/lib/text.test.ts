import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countGraphemes } from './text.ts';

test('countGraphemes는 화면에 보이는 글자 수(서버와 같은 기준)를 센다', () => {
  assert.equal(countGraphemes(''), 0);
  assert.equal(countGraphemes('abc'), 3);
  assert.equal(countGraphemes('한글'), 2);
  assert.equal(countGraphemes('한글'.normalize('NFD')), 2);
  const family = String.fromCodePoint(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467);
  assert.equal(family.length, 8);
  assert.equal(countGraphemes(family), 1);
  assert.equal(countGraphemes(`가${family}나`), 3);
});

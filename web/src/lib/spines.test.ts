import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPINE_TONES, spineFor } from './spines.ts';

test('책마다 책등 색이 정해진다: 자유론 forest, 소피의 세계 gold', () => {
  assert.equal(spineFor(1), 'forest');
  assert.equal(spineFor(2), 'gold');
  assert.equal(spineFor(5), spineFor(1)); // 네 가지 색을 돌려 쓴다
});

test('clay는 한 화면에 하나만 쓰는 강조색이라 책등 색에 들어가지 않는다', () => {
  assert.ok(!(SPINE_TONES as readonly string[]).includes('clay'));
});

test('이상한 ID에도 항상 목록 안의 색을 돌려준다', () => {
  for (const id of [0, -3, 1.5, Number.NaN, 999_999]) {
    assert.ok((SPINE_TONES as readonly string[]).includes(spineFor(id)), String(id));
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKERS, markerFor } from './markers.ts';

test('책마다 형광펜 색이 정해진다: 자유론 노랑, 소피의 세계 분홍', () => {
  assert.equal(markerFor(1), '#FFE14D');
  assert.equal(markerFor(2), '#FF9FC1');
  assert.equal(markerFor(5), markerFor(1)); // 네 가지 색을 돌려 쓴다
});

test('이상한 ID에도 항상 목록 안의 색을 돌려준다', () => {
  for (const id of [0, -3, 1.5, Number.NaN, 999_999]) {
    assert.ok((MARKERS as readonly string[]).includes(markerFor(id)), String(id));
  }
});

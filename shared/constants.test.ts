import assert from 'node:assert/strict';
import { test } from 'node:test';
import { THREAD_TAG_LABELS, THREAD_TAGS } from './constants.ts';
import { percentOf } from './progress.ts';

test('THREAD_TAG_LABELS가 세 태그의 표시 이름을 정확히 가진다', () => {
  assert.deepEqual(
    THREAD_TAGS.map((t) => THREAD_TAG_LABELS[t]),
    ['#책토론', '#질문·발제', '#읽다막힌부분'],
  );
});

test('percentOf', () => {
  assert.equal(percentOf(3, 5), 60);
  assert.equal(percentOf(15, 35), 43);
  assert.equal(percentOf(0, 5), 0);
  assert.equal(percentOf(1, 0), 0);
  assert.equal(percentOf(35, 35), 100);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAhead, shouldFold } from './spoiler.ts';

test('shouldFold: 작성자가 스포일러를 표시한 글만 접는다', () => {
  // 표시하지 않은 글은 장이 아무리 뒤여도 펼친다(『자유론』 발제·일반 댓글).
  assert.equal(shouldFold({ hasSpoiler: false, chapterNo: 5 }, 0), false);
  assert.equal(shouldFold({ hasSpoiler: false, chapterNo: null }, 0), false);
  // 표시한 글: 내가 그 장까지 읽었으면 펼치고, 아직이면 접는다.
  assert.equal(shouldFold({ hasSpoiler: true, chapterNo: 33 }, 10), true);
  assert.equal(shouldFold({ hasSpoiler: true, chapterNo: 33 }, 33), false);
  // 장 표시 없는 스포일러는 항상 접는다.
  assert.equal(shouldFold({ hasSpoiler: true, chapterNo: null }, 35), true);
  // 내가 쓴 스포일러 글은 나에게 접지 않는다.
  assert.equal(shouldFold({ hasSpoiler: true, chapterNo: 33, isMine: true }, 3), false);
});

test('isAhead: 진도가 있을 때 뒷장 글만 표시(시작 전·비로그인은 표시하지 않음)', () => {
  assert.equal(isAhead(4, 3), true);
  assert.equal(isAhead(3, 3), false);
  assert.equal(isAhead(4, 0), false);
  assert.equal(isAhead(null, 3), false);
});

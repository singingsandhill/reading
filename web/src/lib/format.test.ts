import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatKst, timeAgo } from './format.ts';

test('formatKst는 한국 시간으로 보여 준다', () => {
  assert.equal(formatKst('2027-01-15T15:30:00.000Z'), '2027-01-16 00:30');
  assert.equal(formatKst('2027-01-16T01:00:00Z'), '2027-01-16 10:00');
});

test('timeAgo', () => {
  const now = new Date('2027-01-10T03:00:00Z');
  assert.equal(timeAgo('2027-01-10T02:59:40Z', now), '방금 전');
  assert.equal(timeAgo('2027-01-10T02:55:00Z', now), '5분 전');
  assert.equal(timeAgo('2027-01-10T00:00:00Z', now), '3시간 전');
  assert.equal(timeAgo('2027-01-08T03:00:00Z', now), '2일 전');
  assert.equal(timeAgo('2026-12-01T00:00:00Z', now), '2026-12-01');
  // 서버·브라우저 시계 차이로 미래 시각이 와도 어색하지 않게
  assert.equal(timeAgo('2027-01-10T03:00:30Z', now), '방금 전');
});

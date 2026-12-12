import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, kstDate, toIso } from './time.ts';

test('kstDate 경계', () => {
  assert.equal(kstDate(new Date('2027-01-15T14:59:59Z')), '2027-01-15');
  assert.equal(kstDate(new Date('2027-01-15T15:00:00Z')), '2027-01-16');
  assert.equal(kstDate(new Date('2026-12-31T15:00:00Z')), '2027-01-01');
});

test('addDays', () => {
  assert.equal(toIso(addDays(new Date('2027-01-01T00:00:00Z'), 61)), '2027-03-03T00:00:00.000Z');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, E, toErrorBody } from './errors.ts';

test('E 팩토리는 상태 코드와 코드를 고정한다', () => {
  const table: [ApiError, number, string][] = [
    [E.validation('별칭 입력이 필요해요'), 400, 'validation'],
    [E.invalidEmail(), 400, 'invalid_email'],
    [E.invalidJson(), 400, 'invalid_json'],
    [E.loginRequired(), 401, 'login_required'],
    [E.nicknameRequired(), 403, 'nickname_required'],
    [E.forbidden(), 403, 'forbidden'],
    [E.notFound('책을 찾을 수 없어요'), 404, 'not_found'],
    [E.conflict('nickname_taken', '이미 쓰는 별칭이에요'), 409, 'nickname_taken'],
    [E.tooMany(30), 429, 'rate_limited'],
  ];
  for (const [error, status, code] of table) {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, status);
    assert.equal(error.code, code);
  }
});

test('tooMany는 Retry-After 헤더를 담고, toErrorBody는 { error: { code, message } } 모양', () => {
  const error = E.tooMany(30);
  assert.deepEqual(error.headers, { 'Retry-After': '30' });
  assert.deepEqual(toErrorBody(E.notFound('책을 찾을 수 없어요')), {
    error: { code: 'not_found', message: '책을 찾을 수 없어요' },
  });
});

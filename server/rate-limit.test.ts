import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientIp, createRateLimiter, LOGIN_RATE } from './rate-limit.ts';

test('LOGIN_RATE는 분당 15회', () => {
  assert.deepEqual(LOGIN_RATE, { limit: 15, windowMs: 60_000 });
});

test('15번은 허용, 16번째는 거부하고 retryAfterSec이 1~60', () => {
  let now = 1_000_000;
  const limiter = createRateLimiter({ ...LOGIN_RATE, now: () => now });
  for (let i = 1; i <= 15; i++) {
    const result = limiter.hit('a');
    assert.equal(result.allowed, true);
    assert.equal(result.remaining, 15 - i);
  }
  now += 10_000;
  const blocked = limiter.hit('a');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSec >= 1 && blocked.retryAfterSec <= 60);
  assert.equal(blocked.retryAfterSec, 50);
  // 거부된 뒤에도 계속 거부된다.
  assert.equal(limiter.hit('a').allowed, false);
});

test('창이 지나면 다시 허용', () => {
  let now = 1_000_000;
  const limiter = createRateLimiter({ limit: 15, windowMs: 60_000, now: () => now });
  for (let i = 0; i < 16; i++) limiter.hit('a');
  assert.equal(limiter.hit('a').allowed, false);
  now += 60_001;
  const result = limiter.hit('a');
  assert.equal(result.allowed, true);
  assert.equal(result.remaining, 14);
});

test('키별로 독립', () => {
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => 0 });
  limiter.hit('a');
  limiter.hit('a');
  assert.equal(limiter.hit('a').allowed, false);
  assert.equal(limiter.hit('b').allowed, true);
});

test('sweep은 만료 키를 지운다', () => {
  let now = 0;
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => now });
  limiter.hit('a');
  limiter.hit('b');
  now = 30_000;
  limiter.hit('c');
  assert.equal(limiter.size(), 3);
  now = 70_000; // a, b는 만료, c는 아직 유효
  limiter.sweep();
  assert.equal(limiter.size(), 1);
});

test('maxKeys를 넘으면 가장 오래된 키를 밀어낸다', () => {
  const limiter = createRateLimiter({ limit: 5, windowMs: 60_000, now: () => 0, maxKeys: 3 });
  for (const key of ['a', 'b', 'c', 'd']) limiter.hit(key);
  assert.ok(limiter.size() <= 3);
  // 가장 최근 키는 남아 있어서 카운트가 이어진다.
  assert.equal(limiter.hit('d').remaining, 3);
});

test('clientIp는 x-real-ip를 먼저 쓴다', () => {
  const headers = new Headers({ 'x-real-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9' });
  assert.equal(clientIp(headers, '10.0.0.1'), '1.2.3.4');
});

test('clientIp는 x-real-ip가 없으면 x-forwarded-for 첫 값', () => {
  assert.equal(clientIp(new Headers({ 'x-forwarded-for': ' 5.6.7.8 , 9.9.9.9' })), '5.6.7.8');
  assert.equal(clientIp(new Headers({ 'x-real-ip': '  ', 'x-forwarded-for': '5.6.7.8' })), '5.6.7.8');
});

test('clientIp는 헤더가 없으면 소켓 주소(IPv4 매핑 정리), 그것도 없으면 unknown', () => {
  assert.equal(clientIp(new Headers(), '::ffff:10.0.0.1'), '10.0.0.1');
  assert.equal(clientIp(new Headers(), '2001:db8::1'), '2001:db8::1');
  assert.equal(clientIp(new Headers()), 'unknown');
  assert.equal(clientIp(new Headers(), ''), 'unknown');
});

test('clientIp는 64자를 넘는 값을 잘라낸다', () => {
  const long = 'a'.repeat(100);
  assert.equal(clientIp(new Headers({ 'x-real-ip': long })).length, 64);
});

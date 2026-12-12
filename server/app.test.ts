import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { Hono } from 'hono';
import { E } from './errors.ts';
import { errorHandler, jsonOnly, payloadLimit } from './guards.ts';
import { makeApp } from './testing.ts';

const errorCodeOf = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

test('GET /reading/api/health → 200 { ok: true }', async () => {
  const res = await makeApp().client().get('/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { ok: true });
});

test('알 수 없는 API 경로는 JSON 404', async () => {
  const res = await makeApp().client().get('/nope');
  assert.equal(res.status, 404);
  assert.equal(res.json.error.code, 'not_found');
  assert.equal(typeof res.json.error.message, 'string');
});

test('모든 응답에 보안 헤더, API는 no-store, HSTS는 보내지 않는다', async () => {
  const res = await makeApp().client().get('/health');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  // 하위 경로 앱이 도메인 전체(datedate.site)에 HSTS를 걸면 안 된다.
  assert.equal(res.headers.get('strict-transport-security'), null);
  const csp = res.headers.get('content-security-policy') ?? '';
  const directives = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    'frame-src https://www.youtube-nocookie.com',
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  for (const directive of directives) assert.ok(csp.includes(directive), `${directive} ∉ ${csp}`);
});

test('basePath 밖의 응답에도 보안 헤더가 붙는다', async () => {
  const res = await makeApp().app.request('/other');
  assert.equal(res.status, 404);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('/reading → 301 /reading/', async () => {
  const res = await makeApp().app.request('/reading');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/reading/');
});

test('BASE_PATH=/ 이면 /api/health 로 열린다', async () => {
  const ctx = makeApp({ env: { BASE_PATH: '/' } });
  const res = await ctx.app.request('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
});

function miniApp() {
  const app = new Hono();
  app.onError(errorHandler);
  app.use(jsonOnly);
  app.post('/x', async (c) => c.json({ ok: true, length: (await c.req.text()).length }));
  return app;
}

test('jsonOnly: text/plain 본문은 415', async () => {
  const res = await miniApp().request('/x', {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: 'hello',
  });
  assert.equal(res.status, 415);
  assert.equal(await errorCodeOf(res), 'unsupported_media_type');
});

test('jsonOnly: 폼 전송 형식(urlencoded, multipart)도 415', async () => {
  const app = miniApp();
  for (const type of ['application/x-www-form-urlencoded', 'multipart/form-data; boundary=x']) {
    const res = await app.request('/x', { method: 'POST', headers: { 'content-type': type }, body: 'a=b' });
    assert.equal(res.status, 415, type);
  }
});

test('jsonOnly: 본문 없는 POST와 application/json(charset 포함)은 통과', async () => {
  const app = miniApp();
  assert.equal((await app.request('/x', { method: 'POST' })).status, 200);
  const json = await app.request('/x', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: '{"a":1}',
  });
  assert.equal(json.status, 200);
});

test('payloadLimit: 64KB 초과는 413 payload_too_large, 이하는 통과', async () => {
  const app = new Hono();
  app.onError(errorHandler);
  app.use(payloadLimit);
  app.post('/x', async (c) => c.json({ length: (await c.req.text()).length }));
  const headers = { 'content-type': 'application/json' };
  const ok = await app.request('/x', { method: 'POST', headers, body: 'a'.repeat(64 * 1024) });
  assert.equal(ok.status, 200);
  const tooBig = await app.request('/x', { method: 'POST', headers, body: 'a'.repeat(64 * 1024 + 1) });
  assert.equal(tooBig.status, 413);
  assert.equal(await errorCodeOf(tooBig), 'payload_too_large');
});

test('errorHandler: ApiError는 그대로(헤더 포함), 일반 Error는 500 internal이며 스택·원문 비노출', async () => {
  const app = new Hono();
  app.onError(errorHandler);
  app.get('/api-error', () => {
    throw E.tooMany(30);
  });
  app.get('/boom', () => {
    throw new Error('secret detail: SELECT * FROM users');
  });
  const limited = await app.request('/api-error');
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '30');
  assert.equal(await errorCodeOf(limited), 'rate_limited');

  const logged = mock.method(console, 'error', () => {});
  try {
    const res = await app.request('/boom');
    assert.equal(res.status, 500);
    const text = await res.text();
    assert.equal(JSON.parse(text).error.code, 'internal');
    assert.ok(!text.includes('secret detail'));
    assert.ok(!text.includes('SELECT'));
    assert.equal(logged.mock.callCount(), 1);
  } finally {
    logged.mock.restore();
  }
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { makeApp } from './testing.ts';

const INDEX_HTML = '<!doctype html><html lang="ko"><head><meta name="robots" content="noindex, nofollow"><title>훕라</title></head><body><div id="root"></div></body></html>';
const SECRET = 'TOP-SECRET-DO-NOT-SERVE';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-static-'));
const webDist = path.join(root, 'web-dist');
fs.mkdirSync(path.join(webDist, 'assets'), { recursive: true });
fs.writeFileSync(path.join(webDist, 'index.html'), INDEX_HTML);
fs.writeFileSync(path.join(webDist, 'assets', 'app-abc123.js'), 'console.log("hello");');
fs.writeFileSync(path.join(webDist, 'assets', 'font-abc123.woff2'), 'woff2-bytes');
fs.writeFileSync(path.join(webDist, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
fs.writeFileSync(path.join(root, 'secret.txt'), SECRET);
fs.writeFileSync(path.join(webDist, '.env'), SECRET);
after(() => fs.rmSync(root, { recursive: true, force: true }));

const withDist = () => makeApp({ env: { WEB_DIST: webDist } });
const get = (path: string, init?: RequestInit) => withDist().app.request(path, init);

test('/reading/ 는 index.html, no-cache, text/html', async () => {
  const res = await get('/reading/');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /^text\/html/);
  assert.equal(res.headers.get('cache-control'), 'no-cache');
  assert.equal(await res.text(), INDEX_HTML);
});

test('/reading/books/1 같은 SPA 경로는 index.html로 폴백', async () => {
  for (const url of ['/reading/books/1', '/reading/me', '/reading/books/2/threads/9', '/reading/admin']) {
    const res = await get(url);
    assert.equal(res.status, 200, url);
    assert.equal(await res.text(), INDEX_HTML, url);
  }
});

test('/reading/assets/app-abc123.js 는 immutable 캐시와 JS MIME', async () => {
  const res = await get('/reading/assets/app-abc123.js');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /^text\/javascript/);
  assert.equal(res.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(await res.text(), 'console.log("hello");');
  assert.equal(res.headers.get('content-length'), String('console.log("hello");'.length));
});

test('폰트와 파비콘의 MIME·캐시', async () => {
  const font = await get('/reading/assets/font-abc123.woff2');
  assert.equal(font.headers.get('content-type'), 'font/woff2');
  assert.equal(font.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const icon = await get('/reading/favicon.svg');
  assert.equal(icon.headers.get('content-type'), 'image/svg+xml');
  assert.equal(icon.headers.get('cache-control'), 'public, max-age=3600');
});

test('없는 확장자 경로는 404이고 HTML이 아니다', async () => {
  assert.equal((await get('/reading/assets/app-abc123.js')).status, 200); // 대조: 있는 파일은 열린다
  const res = await get('/reading/assets/missing.js');
  assert.equal(res.status, 404);
  assert.doesNotMatch(await res.text(), /<html/i);
});

test('ETag로 304', async () => {
  const app = withDist().app;
  for (const url of ['/reading/assets/app-abc123.js', '/reading/']) {
    const first = await app.request(url);
    const etag = first.headers.get('etag');
    assert.ok(etag, `${url} etag`);
    const second = await app.request(url, { headers: { 'if-none-match': etag } });
    assert.equal(second.status, 304, url);
    assert.equal(await second.text(), '');
    const other = await app.request(url, { headers: { 'if-none-match': 'W/"nope"' } });
    assert.equal(other.status, 200, url);
  }
});

test('경로 이탈 시도는 404이고 비밀 파일 내용이 나오지 않는다 [RF3]', async () => {
  const attempts = [
    '/reading/..%2fsecret.txt',
    '/reading/%2e%2e/secret.txt',
    '/reading/assets/..%2f..%2fsecret.txt',
    '/reading/%2e%2e%2fsecret.txt',
    '/reading/assets/%00',
    '/reading/.env',
    '/reading/assets/%2e%2e/.env',
    '/reading/%5c..%5csecret.txt',
    '/reading/%E0%A4%A',
  ];
  const app = withDist().app;
  assert.equal((await app.request('/reading/assets/app-abc123.js')).status, 200); // 대조: 정상 파일은 열린다
  for (const url of attempts) {
    const res = await app.request(url);
    const text = await res.text();
    assert.ok(!text.includes(SECRET), `${url} 비밀 노출`);
    assert.notEqual(res.status, 200, url);
  }
});

test('HEAD 요청은 본문 없이 같은 헤더', async () => {
  const app = withDist().app;
  const page = await app.request('/reading/', { method: 'HEAD' });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  assert.equal(await page.text(), '');
  const asset = await app.request('/reading/assets/app-abc123.js', { method: 'HEAD' });
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get('content-length'), String('console.log("hello");'.length));
  assert.equal(await asset.text(), '');
});

test('정적 응답에도 보안 헤더가 붙고 API용 no-store는 붙지 않는다', async () => {
  const res = await get('/reading/');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.ok((res.headers.get('content-security-policy') ?? '').includes("default-src 'self'"));
  assert.notEqual(res.headers.get('cache-control'), 'no-store');
});

test('index.html이 없으면 503 안내', async () => {
  const empty = fs.mkdtempSync(path.join(root, 'empty-'));
  const res = await makeApp({ env: { WEB_DIST: empty } }).app.request('/reading/');
  assert.equal(res.status, 503);
  assert.match(await res.text(), /빌드/);
});

test('basePath 밖(/, /other)은 404', async () => {
  for (const url of ['/', '/other', '/readingx/']) assert.equal((await get(url)).status, 404, url);
});

test('API 404는 JSON이고 정적 폴백이 가로채지 않는다', async () => {
  const res = await get('/reading/api/nope');
  assert.equal(res.status, 404);
  assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'not_found');
});

test('정적 경로는 GET·HEAD만 받는다', async () => {
  const res = await get('/reading/', { method: 'POST' });
  assert.equal(res.status, 404);
});

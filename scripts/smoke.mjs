#!/usr/bin/env node
/**
 * 빌드한 서버(dist/server/index.js)를 임시 DB·빈 포트로 실제 기동해 핵심 시나리오를 HTTP로 확인한다.
 *   npm run build   (또는 최소한 npm run build:server)
 *   npm run smoke
 * 하나라도 실패하면 종료 코드 1.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'dist', 'server', 'index.js');
const webDist = path.join(root, 'web', 'dist');
const ADMIN_EMAIL = 'admin1@example.com';
const MEMBER_EMAIL = 'member1@example.com';

if (!fs.existsSync(entry)) {
  console.error('dist/server/index.js가 없어요. 먼저 `npm run build`(또는 `npm run build:server`)를 실행하세요.');
  process.exit(2);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-smoke-'));
const port = await freePort();
const base = `http://127.0.0.1:${port}/reading`;
const serverLog = [];

const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', entry], {
  cwd: root,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    HOST: '127.0.0.1',
    DATA_DIR: path.join(dataDir, 'data'),
    ADMIN_EMAILS: ADMIN_EMAIL,
    ADMIN_LOGIN_KEY: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', (chunk) => serverLog.push(String(chunk)));
child.stderr.on('data', (chunk) => serverLog.push(String(chunk)));

async function stopServer() {
  if (child.exitCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 10_000))]);
  if (child.exitCode === null) child.kill('SIGKILL');
}

function cleanup() {
  fs.rmSync(dataDir, { recursive: true, force: true });
}

/** 쿠키를 기억하는 아주 작은 HTTP 클라이언트(브라우저 한 명). */
class Browser {
  constructor() {
    this.cookie = null;
  }
  async request(method, urlPath, { body, headers = {} } = {}) {
    const sent = { ...headers };
    if (body !== undefined) sent['content-type'] = 'application/json';
    if (this.cookie) sent.cookie = this.cookie;
    const res = await fetch(`${base}${urlPath}`, {
      method,
      headers: sent,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    const text = await res.text();
    for (const header of res.headers.getSetCookie()) {
      const [pair] = header.split(';');
      if (pair?.startsWith('rc_session=')) this.cookie = pair;
    }
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
    return { status: res.status, headers: res.headers, text, json };
  }
  get(urlPath, options) {
    return this.request('GET', urlPath, options);
  }
  post(urlPath, body, options = {}) {
    return this.request('POST', urlPath, { ...options, body });
  }
  put(urlPath, body) {
    return this.request('PUT', urlPath, { body });
  }
  patch(urlPath, body) {
    return this.request('PATCH', urlPath, { body });
  }
}

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error(`서버가 바로 종료됐어요 (코드 ${child.exitCode})\n${serverLog.join('')}`);
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      // 아직 뜨는 중
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`서버가 10초 안에 응답하지 않았어요\n${serverLog.join('')}`);
}

const results = [];
async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, status: 'pass', detail: detail ?? '' });
  } catch (error) {
    results.push({ name, status: 'fail', detail: error instanceof Error ? error.message : String(error) });
  }
}

let exitCode = 0;
try {
  await waitForServer();

  const admin = new Browser();
  const member = new Browser();
  const anonymous = new Browser();
  const state = {};

  await check('관리자 로그인: role=admin, needsNickname=true', async () => {
    const res = await admin.post('/api/auth/login', { email: ADMIN_EMAIL });
    assert.equal(res.status, 200);
    assert.equal(res.json.user.role, 'admin');
    assert.equal(res.json.needsNickname, true);
    assert.equal(res.json.user.nickname, null);
    const cookie = res.headers.getSetCookie().find((header) => header.startsWith('rc_session=')) ?? '';
    for (const part of ['HttpOnly', 'SameSite=Lax', 'Path=/reading/', 'Secure']) {
      assert.ok(cookie.toLowerCase().includes(part.toLowerCase()), `쿠키에 ${part}가 없어요: ${cookie}`);
    }
    return `role=${res.json.user.role}, needsNickname=${res.json.needsNickname}, 쿠키 속성 확인`;
  });

  await check('별칭 저장 후 needsNickname=false', async () => {
    const res = await admin.patch('/api/users/me/nickname', { nickname: '운영자' });
    assert.equal(res.status, 200);
    assert.equal(res.json.needsNickname, false);
    const me = await admin.get('/api/auth/me');
    assert.equal(me.json.needsNickname, false);
    assert.equal(me.json.user.nickname, '운영자');
    return `nickname=${me.json.user.nickname}`;
  });

  await check('일반 회원 로그인·별칭 저장', async () => {
    const login = await member.post('/api/auth/login', { email: MEMBER_EMAIL });
    assert.equal(login.status, 200);
    assert.equal(login.json.user.role, 'member');
    assert.equal(login.json.needsNickname, true);
    const saved = await member.patch('/api/users/me/nickname', { nickname: '책벌레' });
    assert.equal(saved.status, 200);
    return 'role=member, nickname=책벌레';
  });

  await check('도서 조회: 2권, 자유론 5장 / 소피의 세계 35장', async () => {
    const res = await member.get('/api/books');
    assert.equal(res.status, 200);
    const [first, second] = res.json.books;
    assert.equal(res.json.books.length, 2);
    assert.deepEqual([first.title, first.chapterCount], ['자유론', 5]);
    assert.deepEqual([second.title, second.chapterCount], ['소피의 세계', 35]);
    state.bookId = first.id;
    return `${first.title} ${first.chapterCount}장 / ${second.title} ${second.chapterCount}장`;
  });

  await check('진도 업데이트: 자유론 3장 → 60%', async () => {
    const res = await member.put(`/api/books/${state.bookId}/progress`, { chapterNo: 3, pageNote: 'p.123' });
    assert.equal(res.status, 200);
    assert.equal(res.json.percent, 60);
    assert.equal(res.json.chapterTitle, '제3장 인류의 복리를 위해 필수적인 개성');
    const list = await anonymous.get(`/api/books/${state.bookId}/progress`);
    assert.deepEqual(list.json.entries.map((entry) => entry.nickname), ['책벌레']);
    return `${res.json.chapterTitle} (${res.json.percent}%)`;
  });

  await check('문장 등록 → 목록에 보임', async () => {
    const created = await member.post(`/api/books/${state.bookId}/quotes`, {
      text: '한 사람을 제외한 모든 인류가 같은 의견이라 해도, 그 한 사람의 입을 막을 권리는 없다.',
      chapterNo: 2,
      page: '45',
      thought: '소수 의견도 소중하다',
    });
    assert.equal(created.status, 201);
    const list = await anonymous.get(`/api/books/${state.bookId}/quotes`);
    assert.ok(list.json.items.some((item) => item.id === created.json.id && item.nickname === '책벌레'));
    return `문장 #${created.json.id}`;
  });

  await check('책 토론 등록 → 댓글 등록 → 상세에서 댓글 확인', async () => {
    const thread = await member.post(`/api/books/${state.bookId}/threads`, {
      tag: 'question',
      title: '다수의 횡포란 무엇일까요?',
      body: '밀이 말하는 다수의 횡포를 오늘날의 사례로 설명해 봅시다.',
      chapterNo: 1,
    });
    assert.equal(thread.status, 201);
    const comment = await admin.post(`/api/threads/${thread.json.id}/comments`, { body: '좋은 질문이에요.' });
    assert.equal(comment.status, 201);
    const detail = await anonymous.get(`/api/threads/${thread.json.id}`);
    assert.equal(detail.status, 200);
    assert.deepEqual(detail.json.comments.map((item) => [item.nickname, item.body, item.isStaff]), [['운영자', '좋은 질문이에요.', true]]);
    state.threadId = thread.json.id;
    return `토론 #${thread.json.id}, 댓글 ${detail.json.comments.length}개`;
  });

  await check('고정 발제(시드)가 토론 목록 맨 위', async () => {
    const res = await anonymous.get(`/api/books/${state.bookId}/threads`);
    const [first, second] = res.json.items;
    assert.equal(first.isPinned, true);
    assert.equal(first.nickname, '운영진');
    assert.equal(first.tag, 'question');
    assert.equal(first.title, '"내 생각이 틀렸다고 확신하는 사람들 앞에서도, 나는 말할 자유가 있을까?"');
    assert.equal(second.title, '다수의 횡포란 무엇일까요?');
    return first.title;
  });

  await check('공개 API(books, progress, quotes, threads, comments) 어디에도 타인 이메일이 없다', async () => {
    // 운영자가 문장·토론·진도를 남긴 뒤, 다른 사용자(책벌레)와 익명이 조회해도 이메일이 보이지 않아야 한다.
    await admin.put(`/api/books/${state.bookId}/progress`, { chapterNo: 1 });
    await admin.post(`/api/books/${state.bookId}/quotes`, { text: '운영자의 문장' });
    const paths = [
      '/api/books',
      `/api/books/${state.bookId}`,
      `/api/books/${state.bookId}/progress`,
      `/api/books/${state.bookId}/quotes`,
      `/api/books/${state.bookId}/threads`,
      `/api/threads/${state.threadId}`,
    ];
    for (const viewer of [member, anonymous]) {
      for (const urlPath of paths) {
        const res = await viewer.get(urlPath);
        assert.equal(res.status, 200, urlPath);
        assert.ok(!res.text.includes(ADMIN_EMAIL), `${urlPath}에 ${ADMIN_EMAIL}가 노출됐어요`);
        assert.ok(!res.text.includes('"email"'), `${urlPath}에 email 필드가 있어요`);
      }
    }
    // 본인 정보(me)에는 본인 이메일만 들어 있다.
    const me = await member.get('/api/auth/me');
    assert.equal(me.json.user.email, MEMBER_EMAIL);
    assert.ok(!me.text.includes(ADMIN_EMAIL));
    return `${paths.length}개 경로 × 2명(로그인/익명) 확인`;
  });

  await check('로그인 16번째 요청은 429', async () => {
    const limited = new Browser();
    const headers = { 'x-real-ip': '203.0.113.99' };
    const statuses = [];
    for (let i = 0; i < 16; i++) {
      const res = await limited.post('/api/auth/login', { email: `limit${i}@example.com` }, { headers });
      statuses.push(res.status);
    }
    assert.deepEqual(statuses.slice(0, 15), Array(15).fill(200));
    assert.equal(statuses[15], 429);
    const other = await limited.post('/api/auth/login', { email: 'limit-other@example.com' }, { headers: { 'x-real-ip': '203.0.113.100' } });
    assert.equal(other.status, 200);
    return '15회 허용 후 16회째 429, 다른 IP는 정상';
  });

  await check('웹 빌드가 있으면 /reading/ 응답에 noindex 메타가 있고 /reading/books/1이 같은 HTML', async () => {
    if (!fs.existsSync(path.join(webDist, 'index.html'))) return '건너뜀 (web/dist 없음)';
    const home = await anonymous.get('/');
    assert.equal(home.status, 200);
    assert.match(home.text, /<meta name="robots" content="noindex, nofollow"\s*\/?>/);
    const deep = await anonymous.get('/books/1');
    assert.equal(deep.status, 200);
    assert.equal(deep.text, home.text);
    const csp = home.headers.get('content-security-policy') ?? '';
    assert.ok(csp.includes("default-src 'self'"));
    // CSP(script-src 'self', font-src 'self')와 어긋나는 빌드 산출물이 없어야 한다: 인라인 스크립트, CSS 안의 data: URL.
    assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(home.text), 'index.html에 인라인 스크립트가 있어요');
    const cssHref = home.text.match(/href="(\/reading\/assets\/[^"]+\.css)"/)?.[1];
    assert.ok(cssHref, '스타일시트 링크를 찾지 못했어요');
    const css = await fetch(`http://127.0.0.1:${port}${cssHref}`).then((res) => res.text());
    assert.ok(!/url\(\s*["']?data:/i.test(css), 'CSS에 data: URL이 있어요(폰트가 CSP에 막힌다)');
    return 'index.html + SPA 폴백 + CSP + 인라인 스크립트·data: URL 없음';
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  exitCode = 1;
} finally {
  await stopServer();
  cleanup();
}

const width = Math.max(...results.map((r) => r.name.length), 10);
console.log('\n스모크 테스트 결과');
for (const { name, status, detail } of results) {
  const mark = status === 'pass' ? '✔' : '✘';
  console.log(`${mark} ${name}`);
  if (detail) console.log(`    ${detail.replaceAll('\n', '\n    ')}`);
}
const failed = results.filter((r) => r.status === 'fail').length;
console.log(`\n${results.length - failed}/${results.length} 통과${failed > 0 ? `, ${failed} 실패` : ''} (${'─'.repeat(Math.min(width, 20))})`);
if (failed > 0) {
  console.log('\n--- 서버 로그 ---');
  console.log(serverLog.join(''));
  exitCode = 1;
}
process.exit(exitCode);

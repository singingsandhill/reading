import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyAdminBootstrap,
  createSession,
  hashToken,
  loginOrCreateUser,
  purgeExpiredSessions,
} from './auth.ts';
import { one, run } from './db.ts';
import { makeApp } from './testing.ts';
import { addDays } from './time.ts';

const count = (ctx: ReturnType<typeof makeApp>, table: string) =>
  one<{ n: number }>(ctx.db, `SELECT COUNT(*) AS n FROM ${table}`)?.n;

const sessionCookieOf = (headers: Headers) =>
  headers.getSetCookie().find((header) => header.startsWith('rc_session=')) ?? '';

test('새 이메일로 로그인하면 가입되고 needsNickname이 true', async () => {
  const ctx = makeApp();
  const res = await ctx.client().post('/auth/login', { email: 'member1@example.com' });
  assert.equal(res.status, 200);
  assert.equal(res.json.user.email, 'member1@example.com');
  assert.equal(res.json.user.nickname, null);
  assert.equal(res.json.user.role, 'member');
  assert.equal(typeof res.json.user.id, 'number');
  assert.equal(res.json.needsNickname, true);
});

test('쿠키 속성: rc_session, Path=/reading/, HttpOnly, SameSite=Lax, 60일, 개발에선 Secure 없음', async () => {
  const res = await makeApp().client().post('/auth/login', { email: 'member1@example.com' });
  const cookie = sessionCookieOf(res.headers);
  assert.match(cookie, /^rc_session=[A-Za-z0-9_-]{43};/);
  assert.match(cookie, /Path=\/reading\/(;|$)/i);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Max-Age=5184000/i);
  assert.doesNotMatch(cookie, /Secure/i);
});

test('NODE_ENV=production이면 Secure가 붙는다', async () => {
  const ctx = makeApp({ env: { NODE_ENV: 'production' } });
  const res = await ctx.client().post('/auth/login', { email: 'member1@example.com' });
  assert.match(sessionCookieOf(res.headers), /;\s*Secure/i);
});

test('세션 토큰은 해시로만 저장된다', async () => {
  const ctx = makeApp();
  const client = ctx.client();
  await client.post('/auth/login', { email: 'member1@example.com' });
  const token = client.cookie?.split('=')[1] ?? '';
  const row = one<{ token_hash: string }>(ctx.db, 'SELECT token_hash FROM sessions');
  assert.equal(row?.token_hash, hashToken(token));
  assert.notEqual(row?.token_hash, token);
  assert.match(row?.token_hash ?? '', /^[0-9a-f]{64}$/);
});

test('공백·대문자가 다른 이메일은 같은 계정 [RF1]', async () => {
  const ctx = makeApp();
  const first = await ctx.client().post('/auth/login', { email: ' Jisu@Gmail.COM ' });
  const second = await ctx.client().post('/auth/login', { email: 'jisu@gmail.com' });
  assert.equal(first.status, 200);
  assert.equal(first.json.user.email, 'jisu@gmail.com');
  assert.equal(first.json.user.id, second.json.user.id);
  assert.equal(count(ctx, 'users'), 1);
});

test('잘못된 이메일·빈 본문은 400', async () => {
  const ctx = makeApp();
  const bad = await ctx.client().post('/auth/login', { email: 'not-an-email' });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error.code, 'invalid_email');
  const missing = await ctx.client().post('/auth/login', {});
  assert.equal(missing.json.error.code, 'invalid_email');
  const noBody = await ctx.client().post('/auth/login');
  assert.equal(noBody.status, 400);
  assert.equal(noBody.json.error.code, 'invalid_json');
  assert.equal(count(ctx, 'users'), 0);
});

test('ADMIN_EMAILS 이메일은 role admin + needsNickname true', async () => {
  const res = await makeApp().client().post('/auth/login', { email: 'admin1@example.com' });
  assert.equal(res.status, 200);
  assert.equal(res.json.user.role, 'admin');
  assert.equal(res.json.needsNickname, true);
});

test('나중에 ADMIN_EMAILS에 추가된 기존 회원은 applyAdminBootstrap으로 승격', async () => {
  const ctx = makeApp();
  await ctx.client().post('/auth/login', { email: 'late-admin@example.com' });
  const config = { ...ctx.config, adminEmails: new Set(['late-admin@example.com']) };
  assert.equal(applyAdminBootstrap(ctx.db, config), 1);
  assert.equal(one<{ role: string }>(ctx.db, "SELECT role FROM users WHERE email = 'late-admin@example.com'")?.role, 'admin');
  assert.equal(applyAdminBootstrap(ctx.db, config), 0);
});

test('로그인할 때도 ADMIN_EMAILS 승격이 적용된다 (이미 회원이던 사람)', async () => {
  const ctx = makeApp();
  run(ctx.db, "INSERT INTO users(email, role, created_at) VALUES ('admin1@example.com', 'member', 'x')");
  const res = await ctx.client().post('/auth/login', { email: 'admin1@example.com' });
  assert.equal(res.json.user.role, 'admin');
});

test('me: 쿠키 없으면 200 { user: null, needsNickname: false }', async () => {
  const res = await makeApp().client().get('/auth/me');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { user: null, needsNickname: false });
});

test('me: 로그인 후 본인 정보(email 포함)', async () => {
  const ctx = makeApp();
  const client = ctx.client();
  await client.post('/auth/login', { email: 'member1@example.com' });
  const res = await client.get('/auth/me');
  assert.equal(res.json.user.email, 'member1@example.com');
  assert.equal(res.json.needsNickname, true);
});

test('로그인하면 last_login_at이 현재 시계로 갱신된다', async () => {
  const ctx = makeApp({ now: new Date('2027-01-10T03:00:00Z') });
  await ctx.client().post('/auth/login', { email: 'member1@example.com' });
  ctx.setNow(new Date('2027-01-11T03:00:00Z'));
  await ctx.client().post('/auth/login', { email: 'member1@example.com' });
  assert.equal(one<{ last_login_at: string }>(ctx.db, 'SELECT last_login_at FROM users')?.last_login_at, '2027-01-11T03:00:00.000Z');
});

test('logout은 세션을 지우고 쿠키를 만료, 이후 me는 user null', async () => {
  const ctx = makeApp();
  const client = ctx.client();
  await client.post('/auth/login', { email: 'member1@example.com' });
  const oldCookie = client.cookie;
  const out = await client.post('/auth/logout');
  assert.equal(out.status, 200);
  assert.deepEqual(out.json, { ok: true });
  assert.match(sessionCookieOf(out.headers), /Max-Age=0/i);
  assert.equal(client.cookie, null);
  assert.equal(count(ctx, 'sessions'), 0);
  assert.equal((await client.get('/auth/me')).json.user, null);
  // 훔친 토큰이 있어도 서버에서 이미 폐기됐다.
  client.cookie = oldCookie;
  assert.equal((await client.get('/auth/me')).json.user, null);
});

test('만료된 세션과 깨진 쿠키는 익명 취급 [RF4]', async () => {
  const ctx = makeApp({ now: new Date('2027-01-10T03:00:00Z') });
  const client = ctx.client();
  await client.post('/auth/login', { email: 'member1@example.com' });
  assert.notEqual((await client.get('/auth/me')).json.user, null);

  ctx.setNow(addDays(new Date('2027-01-10T03:00:00Z'), 61));
  const expired = await client.get('/auth/me');
  assert.equal(expired.status, 200);
  assert.equal(expired.json.user, null);

  for (const cookie of ['rc_session=garbage', `rc_session=${'a'.repeat(43)}`, 'rc_session=', 'rc_session=%00%00']) {
    client.cookie = cookie;
    const res = await client.get('/auth/me');
    assert.equal(res.status, 200, cookie);
    assert.equal(res.json.user, null, cookie);
  }
  // 쓰기는 401 login_required (화면은 이 코드를 보고 로그인 창으로 돌아간다)
  client.cookie = 'rc_session=garbage';
  const write = await client.patch('/users/me/nickname', { nickname: '아무개' });
  assert.equal(write.status, 401);
  assert.equal(write.json.error.code, 'login_required');
});

test('purgeExpiredSessions는 만료된 세션만 지운다', () => {
  const ctx = makeApp();
  const now = new Date('2027-01-10T03:00:00Z');
  const user = loginOrCreateUser(ctx.db, ctx.config, 'member1@example.com', now);
  createSession(ctx.db, user.id, now, 60);
  createSession(ctx.db, user.id, addDays(now, -61), 60);
  assert.equal(count(ctx, 'sessions'), 2);
  assert.equal(purgeExpiredSessions(ctx.db, now), 1);
  assert.equal(count(ctx, 'sessions'), 1);
});

test('로그인 제한: 같은 X-Real-IP 15회 허용, 16회째 429 + Retry-After, 다른 IP는 정상', async () => {
  const ctx = makeApp();
  const client = ctx.client();
  const headers = { 'x-real-ip': '1.2.3.4' };
  for (let i = 0; i < 15; i++) {
    const ok = await client.post('/auth/login', { email: `member${i}@example.com` }, headers);
    assert.equal(ok.status, 200, `${i + 1}번째`);
  }
  const blocked = await client.post('/auth/login', { email: 'member99@example.com' }, headers);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.json.error.code, 'rate_limited');
  assert.match(blocked.headers.get('retry-after') ?? '', /^\d+$/);
  const other = await client.post('/auth/login', { email: 'member99@example.com' }, { 'x-real-ip': '5.6.7.8' });
  assert.equal(other.status, 200);
  // 거부된 요청은 계정을 만들지 않는다.
  assert.equal(count(ctx, 'users'), 16);
});

test('X-Real-IP가 없으면 X-Forwarded-For 첫 값을 키로 쓴다', async () => {
  const ctx = makeApp();
  const client = ctx.client();
  for (let i = 0; i < 15; i++) {
    const ok = await client.post('/auth/login', { email: `member${i}@example.com` }, { 'x-forwarded-for': '7.7.7.7, 8.8.8.8' });
    assert.equal(ok.status, 200);
  }
  const blocked = await client.post('/auth/login', { email: 'a@example.com' }, { 'x-forwarded-for': '7.7.7.7, 1.1.1.1' });
  assert.equal(blocked.status, 429);
  const other = await client.post('/auth/login', { email: 'a@example.com' }, { 'x-forwarded-for': '9.9.9.9' });
  assert.equal(other.status, 200);
});

test('형식이 틀린 요청도 로그인 제한에 포함된다', async () => {
  const ctx = makeApp();
  const client = ctx.client();
  const headers = { 'x-real-ip': '4.4.4.4' };
  for (let i = 0; i < 15; i++) await client.post('/auth/login', { email: 'nope' }, headers);
  const res = await client.post('/auth/login', { email: 'member1@example.com' }, headers);
  assert.equal(res.status, 429);
});

test('ADMIN_LOGIN_KEY 설정 시 관리자는 키 필요, 일반 회원은 영향 없음', async () => {
  const ctx = makeApp({ env: { ADMIN_LOGIN_KEY: 'k-12345' } });
  const client = ctx.client();
  const none = await client.post('/auth/login', { email: 'admin1@example.com' });
  assert.equal(none.status, 401);
  assert.equal(none.json.error.code, 'admin_key_required');
  const wrong = await client.post('/auth/login', { email: 'admin1@example.com', adminKey: 'nope' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.json.error.code, 'admin_key_invalid');
  const numeric = await client.post('/auth/login', { email: 'admin1@example.com', adminKey: 12345 });
  assert.equal(numeric.json.error.code, 'admin_key_invalid');
  // 실패한 시도는 계정도 세션도 남기지 않는다.
  assert.equal(count(ctx, 'users'), 0);
  assert.equal(count(ctx, 'sessions'), 0);
  assert.equal(client.cookie, null);

  const right = await client.post('/auth/login', { email: 'admin1@example.com', adminKey: 'k-12345' });
  assert.equal(right.status, 200);
  assert.equal(right.json.user.role, 'admin');

  const member = await ctx.client().post('/auth/login', { email: 'member1@example.com' });
  assert.equal(member.status, 200);
  assert.equal(member.json.user.role, 'member');
});

test('ADMIN_LOGIN_KEY는 사전 등록된 운영진과 이미 관리자인 회원에게도 적용', async () => {
  const ctx = makeApp({ env: { ADMIN_LOGIN_KEY: 'k-12345', ADMIN_EMAILS: '' } });
  run(ctx.db, "INSERT INTO admin_emails(email) VALUES ('pre@example.com')");
  run(ctx.db, "INSERT INTO users(email, role, created_at) VALUES ('old-admin@example.com', 'admin', 'x')");
  for (const email of ['pre@example.com', 'old-admin@example.com']) {
    const res = await ctx.client().post('/auth/login', { email });
    assert.equal(res.status, 401, email);
    assert.equal(res.json.error.code, 'admin_key_required');
  }
  const ok = await ctx.client().post('/auth/login', { email: 'pre@example.com', adminKey: 'k-12345' });
  assert.equal(ok.json.user.role, 'admin');
});

test('ADMIN_LOGIN_KEY 미설정이면 관리자도 키 없이 로그인', async () => {
  const res = await makeApp().client().post('/auth/login', { email: 'admin1@example.com' });
  assert.equal(res.status, 200);
});

test('text/plain 로그인 본문은 415', async () => {
  const ctx = makeApp();
  const res = await ctx.app.request('/reading/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify({ email: 'member1@example.com' }),
  });
  assert.equal(res.status, 415);
  assert.equal(count(ctx, 'users'), 0);
});

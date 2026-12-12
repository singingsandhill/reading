import assert from 'node:assert/strict';
import { test } from 'node:test';
import { one, run } from './db.ts';
import { makeApp, type TestCtx } from './testing.ts';

const idOf = (ctx: TestCtx, email: string): number => {
  const row = one<{ id: number }>(ctx.db, 'SELECT id FROM users WHERE email = ?', email);
  assert.ok(row, `사용자 없음: ${email}`);
  return row.id;
};

test('GET /admin/members: 익명 401, 일반 회원 403', async () => {
  const ctx = makeApp();
  assert.equal((await ctx.client().get('/admin/members')).status, 401);
  const member = await ctx.loginAs('member1@example.com', '책벌레');
  const res = await member.get('/admin/members');
  assert.equal(res.status, 403);
  assert.equal(res.json.error.code, 'forbidden');
});

test('GET /admin/members: 관리자는 이메일·role·isEnvAdmin 포함 목록과 대기 목록', async () => {
  const ctx = makeApp();
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  await ctx.loginAs('member1@example.com', '책벌레');
  await admin.post('/admin/admins', { email: 'later@example.com' });
  const res = await admin.get('/admin/members');
  assert.equal(res.status, 200);
  const [first, second] = res.json.members;
  assert.deepEqual(
    { email: first.email, nickname: first.nickname, role: first.role, isEnvAdmin: first.isEnvAdmin },
    { email: 'admin1@example.com', nickname: '운영자', role: 'admin', isEnvAdmin: true },
  );
  assert.deepEqual(
    { email: second.email, nickname: second.nickname, role: second.role, isEnvAdmin: second.isEnvAdmin },
    { email: 'member1@example.com', nickname: '책벌레', role: 'member', isEnvAdmin: false },
  );
  assert.deepEqual(Object.keys(first).sort(), ['createdAt', 'email', 'id', 'isEnvAdmin', 'lastLoginAt', 'nickname', 'role']);
  assert.equal(typeof first.lastLoginAt, 'string');
  assert.equal(res.json.pendingAdmins.length, 1);
  assert.equal(res.json.pendingAdmins[0].email, 'later@example.com');
  assert.equal(res.json.pendingAdmins[0].isEnvAdmin, false);
});

test('POST /admin/admins: 기존 회원은 즉시 승격(promoted), 그 회원의 기존 세션에도 바로 반영', async () => {
  const ctx = makeApp();
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  const member = await ctx.loginAs('member1@example.com', '책벌레');
  assert.equal((await member.get('/admin/members')).status, 403);
  const res = await admin.post('/admin/admins', { email: ' Member1@Example.com ' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { status: 'promoted' });
  assert.equal((await member.get('/admin/members')).status, 200);
  assert.equal((await member.get('/auth/me')).json.user.role, 'admin');
  // 이미 관리자인 사람에게 다시 해도 안전하다.
  assert.deepEqual((await admin.post('/admin/admins', { email: 'member1@example.com' })).json, { status: 'promoted' });
});

test('POST /admin/admins: 없는 이메일은 pending, 그 사람이 로그인하면 admin이고 needsNickname true', async () => {
  const ctx = makeApp();
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  const res = await admin.post('/admin/admins', { email: ' New@Example.com ' });
  assert.deepEqual(res.json, { status: 'pending' });
  assert.deepEqual((await admin.post('/admin/admins', { email: 'new@example.com' })).json, { status: 'pending' });
  const before = (await admin.get('/admin/members')).json;
  assert.deepEqual(before.pendingAdmins.map((p: { email: string }) => p.email), ['new@example.com']);

  const login = await ctx.client().post('/auth/login', { email: 'new@example.com' });
  assert.equal(login.json.user.role, 'admin');
  assert.equal(login.json.needsNickname, true);
  const after = (await admin.get('/admin/members')).json;
  assert.deepEqual(after.pendingAdmins, []);
  assert.ok(after.members.some((m: { email: string; role: string }) => m.email === 'new@example.com' && m.role === 'admin'));
});

test('잘못된 이메일은 400 invalid_email', async () => {
  const admin = await makeApp().loginAs('admin1@example.com', '운영자');
  for (const email of ['nope', '', undefined, 5]) {
    const res = await admin.post('/admin/admins', { email });
    assert.equal(res.status, 400, String(email));
    assert.equal(res.json.error.code, 'invalid_email');
  }
});

test('DELETE /admin/admins/:userId는 member로 내리고, 그 사람의 기존 세션도 즉시 권한을 잃는다', async () => {
  const ctx = makeApp();
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  const second = await ctx.loginAs('member1@example.com', '책벌레');
  await admin.post('/admin/admins', { email: 'member1@example.com' });
  assert.equal((await second.get('/admin/members')).status, 200);
  const res = await admin.del(`/admin/admins/${idOf(ctx, 'member1@example.com')}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { ok: true });
  assert.equal((await second.get('/admin/members')).status, 403);
  assert.equal(one<{ role: string }>(ctx.db, "SELECT role FROM users WHERE email = 'member1@example.com'")?.role, 'member');
});

test('마지막 관리자는 해제 불가 409 last_admin', async () => {
  const ctx = makeApp({ env: { ADMIN_EMAILS: '' } });
  run(ctx.db, "INSERT INTO users(email, nickname, nickname_key, role, created_at) VALUES ('solo@example.com', '혼자', '혼자', 'admin', 'x')");
  const solo = await ctx.loginAs('solo@example.com');
  const res = await solo.del(`/admin/admins/${idOf(ctx, 'solo@example.com')}`);
  assert.equal(res.status, 409);
  assert.equal(res.json.error.code, 'last_admin');
  assert.equal(one<{ role: string }>(ctx.db, "SELECT role FROM users WHERE email = 'solo@example.com'")?.role, 'admin');
});

test('ADMIN_EMAILS 관리자는 다른 관리자가 있어도 해제 409 env_admin', async () => {
  const ctx = makeApp();
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  await ctx.loginAs('member1@example.com', '책벌레');
  await admin.post('/admin/admins', { email: 'member1@example.com' });
  const res = await admin.del(`/admin/admins/${idOf(ctx, 'admin1@example.com')}`);
  assert.equal(res.status, 409);
  assert.equal(res.json.error.code, 'env_admin');
});

test('다른 관리자가 있으면 본인 해제 가능', async () => {
  const ctx = makeApp({ env: { ADMIN_EMAILS: '' } });
  run(ctx.db, "INSERT INTO users(email, nickname, nickname_key, role, created_at) VALUES ('a@example.com', '가', '가', 'admin', 'x'), ('b@example.com', '나', '나', 'admin', 'x')");
  const first = await ctx.loginAs('a@example.com');
  const res = await first.del(`/admin/admins/${idOf(ctx, 'a@example.com')}`);
  assert.equal(res.status, 200);
  assert.equal((await first.get('/admin/members')).status, 403);
});

test('사전 등록 삭제 후 로그인하면 일반 회원', async () => {
  const ctx = makeApp();
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  await admin.post('/admin/admins', { email: 'pending@example.com' });
  const pendingId = (await admin.get('/admin/members')).json.pendingAdmins[0].id;
  const res = await admin.del(`/admin/pending-admins/${pendingId}`);
  assert.deepEqual(res.json, { ok: true });
  assert.deepEqual((await admin.get('/admin/members')).json.pendingAdmins, []);
  const login = await ctx.client().post('/auth/login', { email: 'pending@example.com' });
  assert.equal(login.json.user.role, 'member');
});

test('해제된 사전 등록 출신 관리자는 다음 로그인에서 다시 승격되지 않는다', async () => {
  const ctx = makeApp();
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  await admin.post('/admin/admins', { email: 'x@example.com' });
  assert.equal((await ctx.client().post('/auth/login', { email: 'x@example.com' })).json.user.role, 'admin');
  await admin.del(`/admin/admins/${idOf(ctx, 'x@example.com')}`);
  assert.equal((await ctx.client().post('/auth/login', { email: 'x@example.com' })).json.user.role, 'member');
  assert.equal(one<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM admin_emails')?.n, 0);
});

test('없는 사용자·등록은 404 [RF3]', async () => {
  const admin = await makeApp().loginAs('admin1@example.com', '운영자');
  assert.equal((await admin.get('/admin/members')).status, 200);
  assert.equal((await admin.del('/admin/admins/999')).status, 404);
  assert.equal((await admin.del('/admin/admins/abc')).status, 404);
  assert.equal((await admin.del('/admin/pending-admins/999')).status, 404);
  assert.equal((await admin.del('/admin/pending-admins/abc')).status, 404);
});

test('일반 회원·익명은 모든 운영 API에서 거부', async () => {
  const ctx = makeApp();
  const member = await ctx.loginAs('member1@example.com', '책벌레');
  for (const client of [ctx.client(), member]) {
    const expected = client === member ? 403 : 401;
    assert.equal((await client.post('/admin/admins', { email: 'a@example.com' })).status, expected);
    assert.equal((await client.del('/admin/admins/1')).status, expected);
    assert.equal((await client.del('/admin/pending-admins/1')).status, expected);
  }
});

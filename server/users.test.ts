import assert from 'node:assert/strict';
import { test } from 'node:test';
import { one, run } from './db.ts';
import { expectNoEmails, makeApp } from './testing.ts';

const cp = (...codePoints: number[]) => String.fromCodePoint(...codePoints);
const FAMILY_EMOJI = cp(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467); // 한 글자로 보이는 이모지
const HANGUL_FILLER = cp(0x3164);

test('별칭 저장은 로그인이 필요하다', async () => {
  const res = await makeApp().client().patch('/users/me/nickname', { nickname: '책벌레' });
  assert.equal(res.status, 401);
  assert.equal(res.json.error.code, 'login_required');
});

test('저장하면 me.needsNickname이 false', async () => {
  const ctx = makeApp();
  const client = ctx.client();
  await client.post('/auth/login', { email: 'member1@example.com' });
  const saved = await client.patch('/users/me/nickname', { nickname: '  책벌레  ' });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.user.nickname, '책벌레');
  assert.equal(saved.json.needsNickname, false);
  const me = await client.get('/auth/me');
  assert.equal(me.json.user.nickname, '책벌레');
  assert.equal(me.json.needsNickname, false);
});

test('NFD 한글 별칭은 NFC로 저장 [RF2]', async () => {
  const ctx = makeApp();
  const client = await ctx.loginAs('member1@example.com');
  const nfd = '한글'.normalize('NFD');
  const saved = await client.patch('/users/me/nickname', { nickname: nfd });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.user.nickname, '한글');
  assert.equal(one<{ nickname: string }>(ctx.db, 'SELECT nickname FROM users')?.nickname, '한글'.normalize('NFC'));
});

test('빈 값·공백뿐·한글 채움 문자뿐·21자·숫자 형식은 400 [RF2]', async () => {
  const ctx = makeApp();
  const client = await ctx.loginAs('member1@example.com');
  for (const nickname of ['', '   ', HANGUL_FILLER, '가'.repeat(21), 123, null, undefined]) {
    const res = await client.patch('/users/me/nickname', { nickname });
    assert.equal(res.status, 400, String(nickname));
    assert.equal(res.json.error.code, 'validation');
  }
  assert.equal(one<{ nickname: null }>(ctx.db, 'SELECT nickname FROM users')?.nickname, null);
});

test('이모지 가족은 1자로 세어 20자까지 허용 [RF2]', async () => {
  const ctx = makeApp();
  const client = await ctx.loginAs('member1@example.com');
  const twenty = `${'가'.repeat(19)}${FAMILY_EMOJI}`;
  assert.equal((await client.patch('/users/me/nickname', { nickname: twenty })).status, 200);
  const twentyOne = `${'가'.repeat(20)}${FAMILY_EMOJI}`;
  assert.equal((await client.patch('/users/me/nickname', { nickname: twentyOne })).status, 400);
});

test('케이스·전각·공백만 다른 별칭은 409 nickname_taken [RF2]', async () => {
  const ctx = makeApp();
  const first = await ctx.loginAs('member1@example.com');
  assert.equal((await first.patch('/users/me/nickname', { nickname: 'Jisu' })).status, 200);
  const second = await ctx.loginAs('member2@example.com');
  for (const nickname of ['jisu', 'JISU', 'ｊｉｓｕ', 'j i s u', ` Jisu${cp(0x200d)}`]) {
    const res = await second.patch('/users/me/nickname', { nickname });
    assert.equal(res.status, 409, nickname);
    assert.equal(res.json.error.code, 'nickname_taken');
  }
  assert.equal((await second.patch('/users/me/nickname', { nickname: 'Jisu2' })).status, 200);
});

test('본인이 같은 별칭의 표기만 바꾸는 것은 허용', async () => {
  const ctx = makeApp();
  const client = await ctx.loginAs('member1@example.com', 'jisu');
  const res = await client.patch('/users/me/nickname', { nickname: 'Jisu' });
  assert.equal(res.status, 200);
  assert.equal(res.json.user.nickname, 'Jisu');
});

test('사전 확인과 쓰기 사이의 경쟁에서도 UNIQUE 위반은 500이 아니라 409', async () => {
  const ctx = makeApp();
  const client = await ctx.loginAs('member1@example.com');
  run(ctx.db, "INSERT INTO users(email, nickname, nickname_key, created_at) VALUES ('other@example.com', 'Taken', 'taken', 'x')");
  const res = await client.patch('/users/me/nickname', { nickname: 'TAKEN' });
  assert.equal(res.status, 409);
  assert.equal(res.json.error.code, 'nickname_taken');
});

test('별칭이 없는 사용자는 여러 명이어도 된다', async () => {
  const ctx = makeApp();
  await ctx.loginAs('member1@example.com');
  await ctx.loginAs('member2@example.com');
  assert.equal(one<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM users')?.n, 2);
});

// ---- GET /users/me/activity (Task 13) ----


test('활동: 익명은 401', async () => {
  const res = await makeApp({ seed: true }).client().get('/users/me/activity');
  assert.equal(res.status, 401);
  assert.equal(res.json.error.code, 'login_required');
});

test('활동: 내 기록만 책별로 묶여 나오고 기록 없는 책은 비어 있다', async () => {
  const ctx = makeApp({ seed: true });
  const me = await ctx.loginAs('member1@example.com', '책벌레');
  const other = await ctx.loginAs('member2@example.com', '독서왕');

  await me.put('/books/1/progress', { chapterNo: 3, pageNote: 'p.45' });
  await other.put('/books/1/progress', { chapterNo: 2 });
  const myQuote = (await me.post('/books/1/quotes', { text: '내 문장', chapterNo: 2 })).json;
  await me.post('/books/1/quotes', { text: '내 두 번째 문장' });
  await other.post('/books/1/quotes', { text: '남의 문장' });
  await me.post('/books/1/threads', { tag: 'discussion', title: '내 토론', body: '내 본문' });
  const theirThread = (await other.post('/books/1/threads', { tag: 'question', title: '남의 토론', body: '남의 본문' })).json;
  await me.post(`/threads/${theirThread.id}/comments`, { body: '내 댓글' });
  await other.post(`/threads/${theirThread.id}/comments`, { body: '남의 댓글' });
  await other.put(`/quotes/${myQuote.id}/like`);

  const res = await me.get('/users/me/activity');
  assert.equal(res.status, 200);
  assert.equal(res.json.books.length, 2);
  const [liberty, sophie] = res.json.books;

  assert.deepEqual({ id: liberty.book.id, title: liberty.book.title }, { id: 1, title: '자유론' });
  assert.equal(liberty.book.chapters.length, 5); // 마이페이지에서 장 제목을 보여 주려고 목차를 함께 준다
  assert.deepEqual(
    { nickname: liberty.progress.nickname, chapterNo: liberty.progress.chapterNo, percent: liberty.progress.percent, pageNote: liberty.progress.pageNote, isMe: liberty.progress.isMe },
    { nickname: '책벌레', chapterNo: 3, percent: 60, pageNote: 'p.45', isMe: true },
  );
  assert.deepEqual(liberty.quotes.map((q: { text: string }) => q.text), ['내 두 번째 문장', '내 문장']);
  assert.ok(liberty.quotes.every((q: { isMine: boolean }) => q.isMine));
  assert.equal(liberty.quotes[1].likeCount, 1);
  assert.deepEqual(liberty.threads.map((t: { title: string }) => t.title), ['내 토론']);
  assert.deepEqual(liberty.comments.map((c: { body: string }) => c.body), ['내 댓글']);
  assert.equal(liberty.comments[0].threadId, theirThread.id);
  assert.equal(liberty.comments[0].threadTitle, '남의 토론');
  assert.deepEqual(Object.keys(liberty.comments[0]).sort(), ['body', 'createdAt', 'id', 'threadId', 'threadTitle']);

  assert.deepEqual({ id: sophie.book.id, title: sophie.book.title }, { id: 2, title: '소피의 세계' });
  assert.equal(sophie.progress, null);
  assert.deepEqual([sophie.quotes, sophie.threads, sophie.comments], [[], [], []]);
});

test('활동: 다른 회원의 이메일이 없고 별칭이 없는 사용자도 열람할 수 있다', async () => {
  const ctx = makeApp({ seed: true });
  const other = await ctx.loginAs('member2@example.com', '독서왕');
  await other.post('/books/1/quotes', { text: '남의 문장' });
  const noNickname = await ctx.loginAs('member1@example.com');
  const res = await noNickname.get('/users/me/activity');
  assert.equal(res.status, 200);
  expectNoEmails(res, ['member1@example.com', 'member2@example.com']);
  assert.ok(res.json.books.every((b: { progress: unknown; quotes: unknown[] }) => b.progress === null && b.quotes.length === 0));
});

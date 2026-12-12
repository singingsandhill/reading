import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from './db.ts';
import { expectNoEmails, makeApp } from './testing.ts';

const seeded = () => makeApp({ seed: true });

test('익명 목록은 비어 있다', async () => {
  const res = await seeded().client().get('/books/1/progress');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { entries: [] });
});

test('PUT: 익명 401, 별칭 없는 로그인 403 nickname_required', async () => {
  const ctx = seeded();
  const anonymous = await ctx.client().put('/books/1/progress', { chapterNo: 1 });
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.json.error.code, 'login_required');
  const noNickname = await ctx.loginAs('member1@example.com');
  const res = await noNickname.put('/books/1/progress', { chapterNo: 1 });
  assert.equal(res.status, 403);
  assert.equal(res.json.error.code, 'nickname_required');
});

test('자유론 3장이면 60%이고 장 제목·쪽수 메모가 저장된다', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const res = await client.put('/books/1/progress', { chapterNo: 3, pageNote: 'p.123' });
  assert.equal(res.status, 200);
  assert.deepEqual(
    { ...res.json, updatedAt: undefined },
    {
      nickname: '책벌레',
      chapterNo: 3,
      chapterTitle: '제3장 인류의 복리를 위해 필수적인 개성',
      percent: 60,
      pageNote: 'p.123',
      updatedAt: undefined,
      isMe: true,
    },
  );
  assert.equal(res.json.updatedAt, '2027-01-10T03:00:00.000Z');
});

test('소피의 세계 15장은 43%', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const res = await client.put('/books/2/progress', { chapterNo: 15 });
  assert.equal(res.json.percent, 43);
  assert.equal(res.json.chapterTitle, '제15장 중세');
});

test('뒤로 돌아가기(3→1)와 0(시작 전)이 가능', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  await client.put('/books/1/progress', { chapterNo: 3 });
  const back = await client.put('/books/1/progress', { chapterNo: 1 });
  assert.equal(back.json.percent, 20);
  const reset = await client.put('/books/1/progress', { chapterNo: 0 });
  assert.equal(reset.json.percent, 0);
  assert.equal(reset.json.chapterTitle, null);
  const list = await client.get('/books/1/progress');
  assert.equal(list.json.entries.length, 1);
  assert.equal(list.json.entries[0].chapterNo, 0);
});

test('범위 밖·정수 아님은 400 [RF3]', async () => {
  const ctx = seeded();
  const client = await ctx.loginAs('member1@example.com', '책벌레');
  for (const chapterNo of [6, -1, 1.5, '3', null, undefined]) {
    const res = await client.put('/books/1/progress', { chapterNo });
    assert.equal(res.status, 400, String(chapterNo));
    assert.equal(res.json.error.code, 'validation');
  }
  assert.deepEqual((await client.get('/books/1/progress')).json, { entries: [] });
});

test('pageNote는 앞뒤 공백 제거, 비면 null, 생략하면 이전 메모를 지우고, 50자 초과는 400', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  assert.equal((await client.put('/books/1/progress', { chapterNo: 1, pageNote: '  p.12  ' })).json.pageNote, 'p.12');
  assert.equal((await client.put('/books/1/progress', { chapterNo: 1, pageNote: '   ' })).json.pageNote, null);
  await client.put('/books/1/progress', { chapterNo: 1, pageNote: 'p.30' });
  assert.equal((await client.put('/books/1/progress', { chapterNo: 2 })).json.pageNote, null);
  const long = await client.put('/books/1/progress', { chapterNo: 2, pageNote: '가'.repeat(51) });
  assert.equal(long.status, 400);
  assert.equal((await client.put('/books/1/progress', { chapterNo: 2, pageNote: '가'.repeat(50) })).status, 200);
});

test('목록: 본인 먼저, 나머지는 최근 갱신순, 키는 정해진 것뿐이며 이메일·사용자 id가 없다', async () => {
  const ctx = seeded();
  const emails = ['a@example.com', 'b@example.com', 'c@example.com'];
  const clients = [] as Awaited<ReturnType<typeof ctx.loginAs>>[];
  for (const [index, email] of emails.entries()) clients.push(await ctx.loginAs(email, `회원${'ABC'[index]}`));
  const [a, b, c] = clients as [(typeof clients)[0], (typeof clients)[0], (typeof clients)[0]];
  ctx.setNow(new Date('2027-01-10T04:00:00Z'));
  await a.put('/books/1/progress', { chapterNo: 1 });
  ctx.setNow(new Date('2027-01-10T05:00:00Z'));
  await b.put('/books/1/progress', { chapterNo: 2 });
  ctx.setNow(new Date('2027-01-10T06:00:00Z'));
  await c.put('/books/1/progress', { chapterNo: 3 });

  const forB = await b.get('/books/1/progress');
  assert.deepEqual(forB.json.entries.map((e: { nickname: string }) => e.nickname), ['회원B', '회원C', '회원A']);
  assert.deepEqual(forB.json.entries.map((e: { isMe: boolean }) => e.isMe), [true, false, false]);
  const anonymous = await ctx.client().get('/books/1/progress');
  assert.deepEqual(anonymous.json.entries.map((e: { nickname: string }) => e.nickname), ['회원C', '회원B', '회원A']);
  assert.ok(anonymous.json.entries.every((e: { isMe: boolean }) => e.isMe === false));
  assert.deepEqual(Object.keys(anonymous.json.entries[0]).sort(), [
    'chapterNo', 'chapterTitle', 'isMe', 'nickname', 'pageNote', 'percent', 'updatedAt',
  ]);
  expectNoEmails(anonymous, emails);
  expectNoEmails(forB, emails);
});

test('별칭이 없는 사용자의 기록은 목록에 나오지 않는다', async () => {
  const ctx = seeded();
  const client = await ctx.loginAs('member1@example.com');
  run(ctx.db, "INSERT INTO progress(user_id, book_id, chapter_no, updated_at) VALUES (1, 1, 2, 'x')");
  assert.deepEqual((await client.get('/books/1/progress')).json, { entries: [] });
});

test('책 목록의 participantCount·myChapterNo·myPercent에 반영', async () => {
  const ctx = seeded();
  const client = await ctx.loginAs('member1@example.com', '책벌레');
  await client.put('/books/1/progress', { chapterNo: 3 });
  const books = (await client.get('/books')).json.books;
  assert.equal(books[0].participantCount, 1);
  assert.equal(books[0].myChapterNo, 3);
  assert.equal(books[0].myPercent, 60);
  assert.equal(books[1].participantCount, 0);
});

test('없는 책은 404 [RF3]', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  assert.equal((await client.get('/books/1/progress')).status, 200); // 정상 책은 열린다(라우트가 있어야 404가 의미 있다)
  assert.equal((await client.put('/books/999/progress', { chapterNo: 1 })).status, 404);
  assert.equal((await client.put('/books/abc/progress', { chapterNo: 1 })).status, 404);
  assert.equal((await client.get('/books/999/progress')).status, 404);
  assert.equal((await client.get('/books/abc/progress')).status, 404);
});

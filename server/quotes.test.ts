import assert from 'node:assert/strict';
import { test } from 'node:test';
import { one } from './db.ts';
import { expectNoEmails, makeApp, type TestClient } from './testing.ts';

const seeded = () => makeApp({ seed: true });
const ZWSP = String.fromCodePoint(0x200b);
const QUOTE = {
  text: '자유로운 토론이 없다면 진리는 죽은 교리가 된다.',
  chapterNo: 2,
  page: '45',
  thought: '요즘 회의에서도 그렇다',
};

async function addQuotes(client: TestClient, count: number, bookId = 1): Promise<number[]> {
  const ids: number[] = [];
  for (let i = 1; i <= count; i++) {
    const res = await client.post(`/books/${bookId}/quotes`, { text: `문장 ${i}` });
    assert.equal(res.status, 201);
    ids.push(res.json.id);
  }
  return ids;
}

test('작성: 익명 401, 별칭 없음 403, 정상 201과 본문 필드', async () => {
  const ctx = seeded();
  assert.equal((await ctx.client().post('/books/1/quotes', QUOTE)).status, 401);
  const noNickname = await ctx.loginAs('member1@example.com');
  const denied = await noNickname.post('/books/1/quotes', QUOTE);
  assert.equal(denied.status, 403);
  assert.equal(denied.json.error.code, 'nickname_required');

  const client = await ctx.loginAs('member2@example.com', '책벌레');
  const res = await client.post('/books/1/quotes', QUOTE);
  assert.equal(res.status, 201);
  assert.deepEqual(
    { ...res.json, id: typeof res.json.id },
    {
      id: 'number',
      nickname: '책벌레',
      isStaff: false,
      isMine: true,
      chapterNo: 2,
      page: '45',
      text: QUOTE.text,
      thought: QUOTE.thought,
      hasSpoiler: false,
      likeCount: 0,
      likedByMe: false,
      createdAt: '2027-01-10T03:00:00.000Z',
    },
  );
});

test('선택 항목은 생략·null·빈 문자열 모두 null로 저장', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const res = await client.post('/books/1/quotes', { text: '문장만', chapterNo: null, page: '', thought: '  ' });
  assert.equal(res.status, 201);
  assert.deepEqual([res.json.chapterNo, res.json.page, res.json.thought], [null, null, null]);
});

test('검증 [RF3][RF5]', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const bad: Record<string, unknown>[] = [
    { text: '' },
    { text: '   ' },
    { text: '가'.repeat(1001) },
    { text: 5 },
    { ...QUOTE, chapterNo: 99 },
    { ...QUOTE, chapterNo: 0 },
    { ...QUOTE, chapterNo: '2' },
    { ...QUOTE, page: '1'.repeat(21) },
    { ...QUOTE, thought: '가'.repeat(301) },
  ];
  for (const input of bad) {
    const res = await client.post('/books/1/quotes', input);
    assert.equal(res.status, 400, JSON.stringify(input).slice(0, 60));
    assert.equal(res.json.error.code, 'validation');
  }
  assert.equal((await client.get('/books/1/quotes')).json.items.length, 0);
});

test('CRLF·제로폭 문자는 정리되어 저장 [RF5]', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const res = await client.post('/books/1/quotes', { text: `첫 줄\r\n${ZWSP}둘째 줄` });
  assert.equal(res.json.text, '첫 줄\n둘째 줄');
});

test('긴 URL이 든 문장도 그대로 저장 [RF5]', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const url = `https://example.com/${'a'.repeat(300)}`;
  assert.equal((await client.post('/books/1/quotes', { text: url })).json.text, url);
});

test('목록은 최신순이고 커서로 페이지를 넘긴다', async () => {
  const ctx = seeded();
  const client = await ctx.loginAs('member1@example.com', '책벌레');
  const ids = await addQuotes(client, 5);
  const first = await client.get('/books/1/quotes?limit=2');
  assert.deepEqual(first.json.items.map((q: { id: number }) => q.id), [ids[4], ids[3]]);
  assert.equal(first.json.nextBefore, ids[3]);
  const second = await client.get(`/books/1/quotes?limit=2&before=${first.json.nextBefore}`);
  assert.deepEqual(second.json.items.map((q: { id: number }) => q.id), [ids[2], ids[1]]);
  const last = await client.get(`/books/1/quotes?limit=2&before=${second.json.nextBefore}`);
  assert.deepEqual(last.json.items.map((q: { id: number }) => q.id), [ids[0]]);
  assert.equal(last.json.nextBefore, null);
  const exact = await client.get('/books/1/quotes?limit=5');
  assert.equal(exact.json.items.length, 5);
  assert.equal(exact.json.nextBefore, null);
});

test('limit·before 쓰레기 처리 [RF3]', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  await addQuotes(client, 3);
  assert.equal((await client.get('/books/1/quotes?limit=500')).json.items.length, 3);
  assert.equal((await client.get('/books/1/quotes?limit=abc')).json.items.length, 3);
  assert.equal((await client.get('/books/1/quotes?limit=-5')).json.items.length, 3);
  const bad = await client.get('/books/1/quotes?before=zzz');
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error.code, 'validation');
  assert.equal((await client.get('/books/1/quotes?chapter=abc')).status, 400);
});

test('?chapter=3 필터, 다른 책의 문장은 섞이지 않는다', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  await client.post('/books/1/quotes', { text: '2장', chapterNo: 2 });
  await client.post('/books/1/quotes', { text: '3장', chapterNo: 3 });
  await client.post('/books/1/quotes', { text: '장 없음' });
  await client.post('/books/2/quotes', { text: '다른 책', chapterNo: 3 });
  const filtered = await client.get('/books/1/quotes?chapter=3');
  assert.deepEqual(filtered.json.items.map((q: { text: string }) => q.text), ['3장']);
  const all = await client.get('/books/1/quotes');
  assert.deepEqual(all.json.items.map((q: { text: string }) => q.text), ['장 없음', '3장', '2장']);
});

test('삭제: 작성자 200, 다른 회원 403, 관리자 200, 없는 문장 404, 익명 401', async () => {
  const ctx = seeded();
  const author = await ctx.loginAs('member1@example.com', '책벌레');
  const other = await ctx.loginAs('member2@example.com', '독서왕');
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  const [mine, theirs] = await addQuotes(author, 2) as [number, number];

  assert.equal((await ctx.client().del(`/quotes/${mine}`)).status, 401);
  const denied = await other.del(`/quotes/${mine}`);
  assert.equal(denied.status, 403);
  assert.equal(denied.json.error.code, 'forbidden');
  const removed = await author.del(`/quotes/${mine}`);
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.json, { ok: true });
  assert.equal((await admin.del(`/quotes/${theirs}`)).status, 200);
  assert.equal((await author.del(`/quotes/${mine}`)).status, 404);
  assert.equal((await author.del('/quotes/abc')).status, 404);
  assert.equal((await author.get('/books/1/quotes')).json.items.length, 0);
});

test('좋아요는 멱등: PUT 2번 → likeCount 1, 다른 회원이 누르면 2, DELETE로 취소', async () => {
  const ctx = seeded();
  const author = await ctx.loginAs('member1@example.com', '책벌레');
  const other = await ctx.loginAs('member2@example.com', '독서왕');
  const [id] = await addQuotes(author, 1) as [number];

  assert.deepEqual((await other.put(`/quotes/${id}/like`)).json, { likeCount: 1, likedByMe: true });
  assert.deepEqual((await other.put(`/quotes/${id}/like`)).json, { likeCount: 1, likedByMe: true });
  assert.deepEqual((await author.put(`/quotes/${id}/like`)).json, { likeCount: 2, likedByMe: true });
  const seenByOther = await other.get('/books/1/quotes');
  assert.deepEqual([seenByOther.json.items[0].likeCount, seenByOther.json.items[0].likedByMe], [2, true]);
  const seenAnonymous = await ctx.client().get('/books/1/quotes');
  assert.deepEqual([seenAnonymous.json.items[0].likeCount, seenAnonymous.json.items[0].likedByMe], [2, false]);
  assert.deepEqual((await other.del(`/quotes/${id}/like`)).json, { likeCount: 1, likedByMe: false });
  assert.deepEqual((await other.del(`/quotes/${id}/like`)).json, { likeCount: 1, likedByMe: false });
});

test('좋아요: 익명 401, 별칭 없음 403, 없는 문장 404', async () => {
  const ctx = seeded();
  const author = await ctx.loginAs('member1@example.com', '책벌레');
  const [id] = await addQuotes(author, 1) as [number];
  assert.equal((await ctx.client().put(`/quotes/${id}/like`)).status, 401);
  const noNickname = await ctx.loginAs('member2@example.com');
  assert.equal((await noNickname.put(`/quotes/${id}/like`)).json.error.code, 'nickname_required');
  assert.equal((await author.put('/quotes/999/like')).status, 404);
  assert.equal((await author.put('/quotes/abc/like')).status, 404);
  assert.equal((await author.del('/quotes/999/like')).status, 404);
});

test('문장을 지우면 좋아요도 함께 지워진다', async () => {
  const ctx = seeded();
  const author = await ctx.loginAs('member1@example.com', '책벌레');
  const [id] = await addQuotes(author, 1) as [number];
  await author.put(`/quotes/${id}/like`);
  assert.equal(one<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM quote_likes')?.n, 1);
  await author.del(`/quotes/${id}`);
  assert.equal(one<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM quote_likes')?.n, 0);
});

test('익명 조회: likedByMe·isMine false, 키는 정해진 것뿐이고 이메일·사용자 id가 없다', async () => {
  const ctx = seeded();
  const client = await ctx.loginAs('member1@example.com', '책벌레');
  await client.post('/books/1/quotes', QUOTE);
  const res = await ctx.client().get('/books/1/quotes');
  const item = res.json.items[0];
  assert.equal(item.isMine, false);
  assert.equal(item.likedByMe, false);
  assert.deepEqual(Object.keys(item).sort(), [
    'chapterNo', 'createdAt', 'hasSpoiler', 'id', 'isMine', 'isStaff', 'likeCount', 'likedByMe', 'nickname', 'page', 'text', 'thought',
  ]);
  expectNoEmails(res, ['member1@example.com']);
});

test('운영진이 쓴 문장은 isStaff true', async () => {
  const admin = await seeded().loginAs('admin1@example.com', '운영자');
  assert.equal((await admin.post('/books/1/quotes', { text: '운영진 문장' })).json.isStaff, true);
});

test('책 목록의 quoteCount에 반영', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  await addQuotes(client, 2);
  const books = (await client.get('/books')).json.books;
  assert.equal(books[0].quoteCount, 2);
  assert.equal(books[1].quoteCount, 0);
});

test('없는 책은 404 [RF3]', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  assert.equal((await client.get('/books/1/quotes')).status, 200);
  assert.equal((await client.get('/books/999/quotes')).status, 404);
  assert.equal((await client.post('/books/999/quotes', QUOTE)).status, 404);
  assert.equal((await client.get('/books/abc/quotes')).status, 404);
});

test('스포일러 표시: 반전이 있는 책(소피의 세계)에서만 저장되고, 다른 책에서는 무시된다', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const sophie = await client.post('/books/2/quotes', { text: '반전 문장', chapterNo: 33, hasSpoiler: true });
  assert.equal(sophie.status, 201);
  assert.equal(sophie.json.hasSpoiler, true);
  const liberty = await client.post('/books/1/quotes', { text: '자유론 문장', hasSpoiler: true });
  assert.equal(liberty.status, 201);
  assert.equal(liberty.json.hasSpoiler, false); // 철학 고전 발제에는 가림막이 필요 없다
  assert.equal((await client.post('/books/2/quotes', { text: 'x', hasSpoiler: 'yes' })).status, 400);
  const book = await client.get('/books/2');
  assert.equal(book.json.spoilerGuard, true);
  assert.equal((await client.get('/books/1')).json.spoilerGuard, false);
});

test('mine=1: 내가 남긴 문장만, 로그인하지 않았으면 빈 목록', async () => {
  const ctx = seeded();
  const me = await ctx.loginAs('member1@example.com', '책벌레');
  const other = await ctx.loginAs('member2@example.com', '소피');
  await me.post('/books/1/quotes', { text: '내 문장' });
  await other.post('/books/1/quotes', { text: '남의 문장' });
  const mine = await me.get('/books/1/quotes?mine=1');
  assert.deepEqual(mine.json.items.map((q: { text: string }) => q.text), ['내 문장']);
  assert.deepEqual((await ctx.client().get('/books/1/quotes?mine=1')).json, { items: [], nextBefore: null });
});

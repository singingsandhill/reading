import assert from 'node:assert/strict';
import { test } from 'node:test';
import { one } from './db.ts';
import { expectNoEmails, makeApp, type TestClient } from './testing.ts';

const seeded = () => makeApp({ seed: true });
const SEED_TITLE_1 = '"내 생각이 틀렸다고 확신하는 사람들 앞에서도, 나는 말할 자유가 있을까?"';
const SEED_BODY_1 = '틀린 의견도 보호해야 한다는 밀의 논증에 대해 어떻게 생각하시나요?';

async function addThread(
  client: TestClient,
  overrides: Record<string, unknown> = {},
  bookId = 1,
): Promise<{ id: number; json: any }> {
  const res = await client.post(`/books/${bookId}/threads`, {
    tag: 'discussion',
    title: '제목',
    body: '본문',
    ...overrides,
  });
  assert.equal(res.status, 201, res.text);
  return { id: res.json.id, json: res.json };
}

const titles = (res: { json: any }) => res.json.items.map((t: { title: string }) => t.title);

test('익명 목록의 첫 글은 시드 고정 발제', async () => {
  const res = await seeded().client().get('/books/1/threads');
  assert.equal(res.status, 200);
  assert.equal(res.json.items.length, 1);
  assert.deepEqual(
    { ...res.json.items[0], id: typeof res.json.items[0].id },
    {
      id: 'number',
      nickname: '운영진',
      isStaff: true,
      isMine: false,
      tag: 'question',
      title: SEED_TITLE_1,
      excerpt: SEED_BODY_1,
      chapterNo: null,
      hasSpoiler: false,
      isPinned: true,
      createdAt: '2027-01-10T03:00:00.000Z',
      commentCount: 0,
      likeCount: 0,
      likedByMe: false,
    },
  );
  assert.equal(res.json.nextBefore, null);
});

test('작성: 익명 401, 별칭 없음 403, 정상 201과 본문 필드', async () => {
  const ctx = seeded();
  assert.equal((await ctx.client().post('/books/1/threads', { tag: 'discussion', title: 't', body: 'b' })).status, 401);
  const noNickname = await ctx.loginAs('member1@example.com');
  const denied = await noNickname.post('/books/1/threads', { tag: 'discussion', title: 't', body: 'b' });
  assert.equal(denied.json.error.code, 'nickname_required');

  const client = await ctx.loginAs('member2@example.com', '책벌레');
  const { json } = await addThread(client, { tag: 'stuck', title: '3장이 어려워요', body: '밀의 논증이 이해가 안 가요', chapterNo: 3 });
  assert.deepEqual(
    { ...json, id: typeof json.id },
    {
      id: 'number',
      nickname: '책벌레',
      isStaff: false,
      isMine: true,
      tag: 'stuck',
      title: '3장이 어려워요',
      excerpt: '밀의 논증이 이해가 안 가요',
      chapterNo: 3,
      hasSpoiler: false,
      isPinned: false,
      createdAt: '2027-01-10T03:00:00.000Z',
      commentCount: 0,
      likeCount: 0,
      likedByMe: false,
    },
  );
});

test('검증: 태그는 세 가지만, 제목·본문 필수와 길이, 장 번호 범위 [RF3][RF5]', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const ok = { tag: 'discussion', title: '제목', body: '본문' };
  const bad: Record<string, unknown>[] = [
    { ...ok, tag: 'chat' },
    { ...ok, tag: undefined },
    { ...ok, tag: '#책토론' },
    { ...ok, title: '' },
    { ...ok, title: '가'.repeat(101) },
    { ...ok, body: '   ' },
    { ...ok, body: '가'.repeat(3001) },
    { ...ok, chapterNo: 99 },
    { ...ok, chapterNo: 0 },
  ];
  for (const input of bad) {
    const res = await client.post('/books/1/threads', input);
    assert.equal(res.status, 400, JSON.stringify(input).slice(0, 60));
    assert.equal(res.json.error.code, 'validation');
  }
  for (const tag of ['discussion', 'question', 'stuck']) assert.equal((await client.post('/books/1/threads', { ...ok, tag })).status, 201);
});

test('본문의 CRLF는 LF로 저장된다 [RF5]', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const { id } = await addThread(client, { body: '첫 줄\r\n둘째 줄' });
  assert.equal((await client.get(`/threads/${id}`)).json.body, '첫 줄\n둘째 줄');
});

test('고정 글이 먼저, 그다음 최신순', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  await addThread(client, { title: '첫째' });
  await addThread(client, { title: '둘째' });
  await addThread(client, { title: '셋째' });
  const res = await client.get('/books/1/threads');
  assert.deepEqual(titles(res), [SEED_TITLE_1, '셋째', '둘째', '첫째']);
});

test('excerpt는 120자에서 …로 자르고 줄바꿈은 공백', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const long = await addThread(client, { title: '긴 글', body: '가'.repeat(300) });
  assert.equal(long.json.excerpt, `${'가'.repeat(120)}…`);
  const exact = await addThread(client, { title: '딱 120', body: '나'.repeat(120) });
  assert.equal(exact.json.excerpt, '나'.repeat(120));
  const lines = await addThread(client, { title: '줄바꿈', body: '첫 줄\n\n둘째 줄\n셋째 줄' });
  assert.equal(lines.json.excerpt, '첫 줄 둘째 줄 셋째 줄');
});

test('태그 필터와 페이지네이션(고정 글은 첫 페이지에만)', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  const created: number[] = [];
  for (const [index, tag] of ['stuck', 'discussion', 'stuck', 'discussion', 'stuck'].entries()) {
    created.push((await addThread(client, { tag, title: `글${index + 1}` })).id);
  }
  const first = await client.get('/books/1/threads?limit=2');
  assert.deepEqual(titles(first), [SEED_TITLE_1, '글5', '글4']);
  assert.equal(first.json.nextBefore, created[3]);
  const second = await client.get(`/books/1/threads?limit=2&before=${first.json.nextBefore}`);
  assert.deepEqual(titles(second), ['글3', '글2']);
  assert.equal(second.json.nextBefore, created[1]);
  const third = await client.get(`/books/1/threads?limit=2&before=${second.json.nextBefore}`);
  assert.deepEqual(titles(third), ['글1']);
  assert.equal(third.json.nextBefore, null);

  assert.deepEqual(titles(await client.get('/books/1/threads?tag=stuck')), ['글5', '글3', '글1']);
  assert.deepEqual(titles(await client.get('/books/1/threads?tag=question')), [SEED_TITLE_1]);
});

test('다른 책의 토론은 섞이지 않는다', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  await addThread(client, { title: '소피 글' }, 2);
  assert.ok(!titles(await client.get('/books/1/threads')).includes('소피 글'));
  assert.ok(titles(await client.get('/books/2/threads')).includes('소피 글'));
});

test('GET /threads/:id는 전문과 댓글(오래된 순), bookId, 이메일·사용자 id 없음', async () => {
  const ctx = seeded();
  const author = await ctx.loginAs('member1@example.com', '책벌레');
  const other = await ctx.loginAs('member2@example.com', '독서왕');
  const { id } = await addThread(author, { title: '토론', body: '긴 본문입니다' });
  await author.post(`/threads/${id}/comments`, { body: '첫 댓글' });
  await other.post(`/threads/${id}/comments`, { body: '둘째 댓글' });

  const res = await other.get(`/threads/${id}`);
  assert.equal(res.status, 200);
  assert.equal(res.json.bookId, 1);
  assert.equal(res.json.body, '긴 본문입니다');
  assert.equal(res.json.commentCount, 2);
  assert.equal('excerpt' in res.json, false);
  assert.deepEqual(res.json.comments.map((c: { body: string }) => c.body), ['첫 댓글', '둘째 댓글']);
  assert.deepEqual(res.json.comments.map((c: { isMine: boolean }) => c.isMine), [false, true]);
  assert.deepEqual(Object.keys(res.json.comments[0]).sort(), ['body', 'createdAt', 'id', 'isMine', 'isStaff', 'nickname']);
  expectNoEmails(res, ['member1@example.com', 'member2@example.com']);
  const list = await ctx.client().get('/books/1/threads');
  expectNoEmails(list, ['member1@example.com', 'member2@example.com']);
  assert.equal(list.json.items[1].commentCount, 2);
});

test('댓글: 익명 401, 별칭 없음 403, 정상 201, 빈 값·1001자 400, 없는 글 404', async () => {
  const ctx = seeded();
  const author = await ctx.loginAs('member1@example.com', '책벌레');
  const { id } = await addThread(author);
  assert.equal((await ctx.client().post(`/threads/${id}/comments`, { body: '댓글' })).status, 401);
  const noNickname = await ctx.loginAs('member2@example.com');
  assert.equal((await noNickname.post(`/threads/${id}/comments`, { body: '댓글' })).json.error.code, 'nickname_required');

  const ok = await author.post(`/threads/${id}/comments`, { body: '  첫 댓글  ' });
  assert.equal(ok.status, 201);
  assert.deepEqual({ ...ok.json, id: typeof ok.json.id }, {
    id: 'number', nickname: '책벌레', isStaff: false, isMine: true, body: '첫 댓글', createdAt: '2027-01-10T03:00:00.000Z',
  });
  for (const body of ['', '   ', '가'.repeat(1001), 5]) {
    assert.equal((await author.post(`/threads/${id}/comments`, { body })).status, 400, String(body).slice(0, 10));
  }
  assert.equal((await author.post('/threads/999/comments', { body: '댓글' })).status, 404);
  assert.equal((await author.post('/threads/abc/comments', { body: '댓글' })).status, 404);
});

test('스레드 삭제: 작성자·관리자만, 댓글·좋아요 연쇄 삭제 [RF3]', async () => {
  const ctx = seeded();
  const author = await ctx.loginAs('member1@example.com', '책벌레');
  const other = await ctx.loginAs('member2@example.com', '독서왕');
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  const mine = await addThread(author, { title: '내 글' });
  const adminDeletes = await addThread(author, { title: '운영진이 지울 글' });
  await author.post(`/threads/${mine.id}/comments`, { body: '댓글' });
  await other.put(`/threads/${mine.id}/like`);

  assert.equal((await ctx.client().del(`/threads/${mine.id}`)).status, 401);
  const denied = await other.del(`/threads/${mine.id}`);
  assert.equal(denied.status, 403);
  assert.equal(denied.json.error.code, 'forbidden');
  assert.deepEqual((await author.del(`/threads/${mine.id}`)).json, { ok: true });
  assert.equal(one<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM comments')?.n, 0);
  assert.equal(one<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM thread_likes')?.n, 0);
  assert.equal((await admin.del(`/threads/${adminDeletes.id}`)).status, 200);
  assert.equal((await author.del(`/threads/${mine.id}`)).status, 404);
  assert.equal((await author.del('/threads/abc')).status, 404);
  assert.deepEqual(titles(await author.get('/books/1/threads')), [SEED_TITLE_1]);
});

test('시드 발제(작성자 없음)는 일반 회원이 지울 수 없고 관리자는 지울 수 있다', async () => {
  const ctx = seeded();
  const member = await ctx.loginAs('member1@example.com', '책벌레');
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  const seedId = (await ctx.client().get('/books/1/threads')).json.items[0].id;
  assert.equal((await member.del(`/threads/${seedId}`)).status, 403);
  assert.equal((await admin.del(`/threads/${seedId}`)).status, 200);
});

test('댓글 삭제: 작성자·관리자만', async () => {
  const ctx = seeded();
  const author = await ctx.loginAs('member1@example.com', '책벌레');
  const other = await ctx.loginAs('member2@example.com', '독서왕');
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  const { id } = await addThread(author);
  const first = (await author.post(`/threads/${id}/comments`, { body: '하나' })).json.id;
  const second = (await author.post(`/threads/${id}/comments`, { body: '둘' })).json.id;
  assert.equal((await ctx.client().del(`/comments/${first}`)).status, 401);
  assert.equal((await other.del(`/comments/${first}`)).status, 403);
  assert.equal((await author.del(`/comments/${first}`)).status, 200);
  assert.equal((await admin.del(`/comments/${second}`)).status, 200);
  assert.equal((await author.del(`/comments/${first}`)).status, 404);
  assert.equal((await author.del('/comments/abc')).status, 404);
  assert.equal((await author.get(`/threads/${id}`)).json.comments.length, 0);
});

test('고정: 일반 회원 403, 관리자는 고정/해제하고 목록 순서가 바뀐다', async () => {
  const ctx = seeded();
  const member = await ctx.loginAs('member1@example.com', '책벌레');
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  await addThread(member, { title: '일반 글' });
  const target = await addThread(member, { title: '고정할 글' });
  await addThread(member, { title: '최신 글' });

  assert.equal((await ctx.client().patch(`/threads/${target.id}/pin`, { pinned: true })).status, 401);
  assert.equal((await member.patch(`/threads/${target.id}/pin`, { pinned: true })).status, 403);
  const pinned = await admin.patch(`/threads/${target.id}/pin`, { pinned: true });
  assert.equal(pinned.status, 200);
  assert.equal(pinned.json.isPinned, true);
  assert.deepEqual(titles(await ctx.client().get('/books/1/threads')), ['고정할 글', SEED_TITLE_1, '최신 글', '일반 글']);
  const unpinned = await admin.patch(`/threads/${target.id}/pin`, { pinned: false });
  assert.equal(unpinned.json.isPinned, false);
  assert.deepEqual(titles(await ctx.client().get('/books/1/threads')), [SEED_TITLE_1, '최신 글', '고정할 글', '일반 글']);
  assert.equal((await admin.patch(`/threads/${target.id}/pin`, { pinned: 'yes' })).status, 400);
  assert.equal((await admin.patch(`/threads/${target.id}/pin`, {})).status, 400);
  assert.equal((await admin.patch('/threads/999/pin', { pinned: true })).status, 404);
});

test('좋아요는 멱등이고 로그인+별칭이 필요하다', async () => {
  const ctx = seeded();
  const author = await ctx.loginAs('member1@example.com', '책벌레');
  const other = await ctx.loginAs('member2@example.com', '독서왕');
  const { id } = await addThread(author);
  assert.equal((await ctx.client().put(`/threads/${id}/like`)).status, 401);
  assert.equal((await (await ctx.loginAs('member3@example.com')).put(`/threads/${id}/like`)).json.error.code, 'nickname_required');
  assert.deepEqual((await other.put(`/threads/${id}/like`)).json, { likeCount: 1, likedByMe: true });
  assert.deepEqual((await other.put(`/threads/${id}/like`)).json, { likeCount: 1, likedByMe: true });
  const list = await other.get('/books/1/threads');
  const mine = list.json.items.find((t: { id: number }) => t.id === id);
  assert.deepEqual([mine.likeCount, mine.likedByMe], [1, true]);
  assert.deepEqual((await other.del(`/threads/${id}/like`)).json, { likeCount: 0, likedByMe: false });
  assert.equal((await other.put('/threads/999/like')).status, 404);
});

test('잘못된 ID·쓰레기 쿼리는 404/400 [RF3]', async () => {
  const client = await seeded().loginAs('member1@example.com', '책벌레');
  assert.equal((await client.get('/books/1/threads')).status, 200);
  assert.equal((await client.get('/threads/abc')).status, 404);
  assert.equal((await client.get('/threads/999999')).status, 404);
  assert.equal((await client.get('/books/999/threads')).status, 404);
  assert.equal((await client.get('/books/1/threads?before=zzz')).status, 400);
  assert.equal((await client.get('/books/1/threads?tag=chat')).status, 400);
  assert.equal((await client.get('/books/1/threads?limit=abc')).status, 200);
});

test('운영진이 쓴 글·댓글은 isStaff true, 책 목록 threadCount에 반영', async () => {
  const ctx = seeded();
  const admin = await ctx.loginAs('admin1@example.com', '운영자');
  const { json, id } = await addThread(admin, { tag: 'question', title: '발제' });
  assert.equal(json.isStaff, true);
  assert.equal((await admin.post(`/threads/${id}/comments`, { body: '운영진 댓글' })).json.isStaff, true);
  const books = (await ctx.client().get('/books')).json.books;
  assert.equal(books[0].threadCount, 2); // 시드 1 + 작성 1
  assert.equal(books[1].threadCount, 1);
});

test('스포일러 표시와 mine=1: 내 토론만(고정 시드 발제 제외), 스포일러는 반전이 있는 책에서만', async () => {
  const ctx = seeded();
  const me = await ctx.loginAs('member1@example.com', '책벌레');
  const other = await ctx.loginAs('member2@example.com', '소피');
  const spoiler = await me.post('/books/2/threads', { tag: 'question', title: '결말 이야기', body: '본문', chapterNo: 35, hasSpoiler: true });
  assert.equal(spoiler.json.hasSpoiler, true);
  const plain = await me.post('/books/1/threads', { tag: 'question', title: '내 질문', body: '본문', hasSpoiler: true });
  assert.equal(plain.json.hasSpoiler, false);
  await other.post('/books/1/threads', { tag: 'discussion', title: '남의 토론', body: '본문' });
  assert.deepEqual(titles(await me.get('/books/1/threads?mine=1')), ['내 질문']);
  assert.equal((await me.get(`/threads/${spoiler.json.id}`)).json.hasSpoiler, true);
});

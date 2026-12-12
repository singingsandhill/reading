import assert from 'node:assert/strict';
import { test } from 'node:test';
import { all, one, run } from './db.ts';
import { expectNoEmails, makeApp } from './testing.ts';

const seeded = (options: Parameters<typeof makeApp>[0] = {}) => makeApp({ seed: true, ...options });
const NOW = '2027-01-10T03:00:00.000Z';

function userId(ctx: ReturnType<typeof makeApp>, email: string): number {
  const row = one<{ id: number }>(ctx.db, 'SELECT id FROM users WHERE email = ?', email);
  assert.ok(row, `사용자 없음: ${email}`);
  return row.id;
}

const BOOK_INPUT = {
  title: '새 책',
  author: '지은이',
  meetingText: '2027-03-20(토) 10:00 ~ 12:00',
  meetingDate: '2027-03-20',
  meetingPlace: '모임 장소',
  yes24Url: 'https://www.yes24.com/product/goods/1',
  youtubeUrl: 'https://youtu.be/abcDEF12345',
  sortOrder: 3,
  chapters: [
    { title: '서문', part: null },
    { title: '본문', part: '1부' },
  ],
};

test('GET /books(익명): 시드 2권, 순서·집계·내 진도 null·신청 링크', async () => {
  const res = await seeded().client().get('/books');
  assert.equal(res.status, 200);
  const [liberty, sophie] = res.json.books;
  assert.equal(res.json.books.length, 2);
  assert.deepEqual(
    { title: liberty.title, chapterCount: liberty.chapterCount, participantCount: liberty.participantCount, quoteCount: liberty.quoteCount, threadCount: liberty.threadCount, myChapterNo: liberty.myChapterNo, myPercent: liberty.myPercent },
    { title: '자유론', chapterCount: 5, participantCount: 0, quoteCount: 0, threadCount: 1, myChapterNo: null, myPercent: null },
  );
  assert.equal(liberty.meetingDate, '2027-01-16');
  assert.equal(liberty.meetingText, '2027-01-16(토) 10:00 ~ 12:00');
  assert.equal(sophie.title, '소피의 세계');
  assert.equal(sophie.chapterCount, 35);
  assert.equal(res.json.signupFormUrl, 'https://forms.gle/2vp2rajPZM7z6Juh9');
});

test('GET /books(로그인): 내 진행률이 책별로 들어간다', async () => {
  const ctx = seeded();
  const client = await ctx.loginAs('member1@example.com', '책벌레');
  run(ctx.db, 'INSERT INTO progress(user_id, book_id, chapter_no, updated_at) VALUES (?, 1, 3, ?)', userId(ctx, 'member1@example.com'), NOW);
  const res = await client.get('/books');
  assert.equal(res.json.books[0].myChapterNo, 3);
  assert.equal(res.json.books[0].myPercent, 60);
  assert.equal(res.json.books[0].participantCount, 1);
  assert.equal(res.json.books[1].myChapterNo, null);
  assert.equal(res.json.books[1].myPercent, null);
});

test('nextMeetingBookId는 KST 날짜 기준 경계를 지킨다', async () => {
  const ctx = seeded();
  const client = ctx.client();
  const next = async (iso: string) => {
    ctx.setNow(new Date(iso));
    return (await client.get('/books')).json.nextMeetingBookId;
  };
  assert.equal(await next('2026-12-12T00:00:00Z'), 1);
  assert.equal(await next('2027-01-16T01:00:00Z'), 1); // KST 1/16 10시: 모임 당일은 아직 "다음 모임"
  assert.equal(await next('2027-01-16T14:59:00Z'), 1); // KST 1/16 23:59
  assert.equal(await next('2027-01-16T15:00:00Z'), 2); // KST 1/17 00:00
  assert.equal(await next('2027-02-13T10:00:00Z'), 2);
  assert.equal(await next('2027-02-13T15:00:00Z'), null);
});

test('GET /books/:id: 장 5개·링크·myProgress null', async () => {
  const res = await seeded().client().get('/books/1');
  assert.equal(res.status, 200);
  assert.equal(res.json.title, '자유론');
  assert.equal(res.json.yes24Url, 'https://www.yes24.com/product/goods/61158900');
  assert.equal(res.json.youtubeUrl, 'https://youtu.be/qWIT6dlHrys');
  assert.equal(res.json.chapters.length, 5);
  assert.deepEqual(res.json.chapters[2], { chapterNo: 3, title: '제3장 인류의 복리를 위해 필수적인 개성', part: null });
  assert.equal(res.json.myProgress, null);
  assert.equal(res.json.threadCount, 1);
});

test('GET /books/:id: 소피의 세계는 부 묶음과 35장', async () => {
  const res = await seeded().client().get('/books/2');
  assert.equal(res.json.chapters.length, 35);
  assert.deepEqual(res.json.chapters[0], { chapterNo: 1, title: '제1장 에덴동산', part: '1부' });
  assert.equal(res.json.chapters[14].part, '2부');
  assert.equal(res.json.chapters[34].title, '제35장 빅뱅');
});

test('GET /books/:id: 로그인하면 내 진도가 들어간다', async () => {
  const ctx = seeded();
  const client = await ctx.loginAs('member1@example.com', '책벌레');
  run(ctx.db, "INSERT INTO progress(user_id, book_id, chapter_no, page_note, updated_at) VALUES (?, 1, 2, 'p.45', ?)", userId(ctx, 'member1@example.com'), NOW);
  const res = await client.get('/books/1');
  assert.deepEqual(res.json.myProgress, { chapterNo: 2, pageNote: 'p.45', updatedAt: NOW });
});

test('잘못된 책 ID는 404 [RF3]', async () => {
  const client = seeded().client();
  assert.equal((await client.get('/books/1')).status, 200); // 정상 ID는 열린다(라우트가 있어야 아래 404가 의미 있다)
  for (const id of ['abc', '0', '999999', '1.5', '-1']) {
    const res = await client.get(`/books/${id}`);
    assert.equal(res.status, 404, id);
    assert.equal(res.json.error.code, 'not_found');
  }
});

test('공개 응답에 이메일이 없다', async () => {
  const ctx = seeded();
  await ctx.loginAs('member1@example.com', '책벌레');
  await ctx.loginAs('member2@example.com', '독서왕');
  const client = ctx.client();
  for (const path of ['/books', '/books/1', '/books/2']) {
    const res = await client.get(path);
    assert.equal(res.status, 200, path);
    expectNoEmails(res, ['member1@example.com', 'member2@example.com', 'admin1@example.com']);
  }
});

test('POST /admin/books: 익명 401, 일반 회원 403', async () => {
  const ctx = seeded();
  assert.equal((await ctx.client().post('/admin/books', BOOK_INPUT)).status, 401);
  const member = await ctx.loginAs('member1@example.com', '책벌레');
  const res = await member.post('/admin/books', BOOK_INPUT);
  assert.equal(res.status, 403);
  assert.equal(res.json.error.code, 'forbidden');
  assert.equal(one<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM books')?.n, 2);
});

test('관리자가 책을 등록: 장·묶음이 순서대로 번호가 매겨진다', async () => {
  const ctx = seeded();
  const admin = await ctx.loginAs('admin1@example.com');
  const res = await admin.post('/admin/books', BOOK_INPUT);
  assert.equal(res.status, 201);
  assert.equal(res.json.title, '새 책');
  assert.equal(res.json.meetingDate, '2027-03-20');
  assert.equal(res.json.sortOrder, 3);
  assert.deepEqual(res.json.chapters, [
    { chapterNo: 1, title: '서문', part: null },
    { chapterNo: 2, title: '본문', part: '1부' },
  ]);
  const fetched = await ctx.client().get(`/books/${res.json.id}`);
  assert.deepEqual(fetched.json, res.json);
  const list = await ctx.client().get('/books');
  assert.equal(list.json.books.length, 3);
});

test('sortOrder를 생략하면 맨 뒤에 붙고, 선택 항목은 null 허용', async () => {
  const ctx = seeded();
  const admin = await ctx.loginAs('admin1@example.com');
  const { sortOrder: _omit, meetingDate: _date, yes24Url: _yes, youtubeUrl: _yt, ...rest } = BOOK_INPUT;
  const res = await admin.post('/admin/books', { ...rest, meetingDate: null, yes24Url: '', youtubeUrl: null, chapters: [] });
  assert.equal(res.status, 201);
  assert.equal(res.json.sortOrder, 3);
  assert.equal(res.json.meetingDate, null);
  assert.equal(res.json.yes24Url, null);
  assert.equal(res.json.youtubeUrl, null);
  assert.deepEqual(res.json.chapters, []);
});

test('잘못된 책 입력은 400 [RF3]', async () => {
  const ctx = seeded();
  const admin = await ctx.loginAs('admin1@example.com');
  const bad: Record<string, unknown>[] = [
    { ...BOOK_INPUT, yes24Url: 'javascript:alert(1)' },
    { ...BOOK_INPUT, youtubeUrl: 'ftp://x.y/z' },
    { ...BOOK_INPUT, meetingDate: '2027-13-40' },
    { ...BOOK_INPUT, title: '   ' },
    { ...BOOK_INPUT, author: '' },
    { ...BOOK_INPUT, sortOrder: 'first' },
    { ...BOOK_INPUT, chapters: 'no' },
    { ...BOOK_INPUT, chapters: [{ title: '' }] },
    { ...BOOK_INPUT, chapters: Array.from({ length: 201 }, (_, i) => ({ title: `장 ${i}`, part: null })) },
  ];
  for (const input of bad) {
    const res = await admin.post('/admin/books', input);
    assert.equal(res.status, 400, JSON.stringify(input).slice(0, 80));
    assert.equal(res.json.error.code, 'validation');
  }
  assert.equal(one<{ n: number }>(ctx.db, 'SELECT COUNT(*) AS n FROM books')?.n, 2);
});

test('PUT으로 장을 줄이면 진도는 마지막 장으로, 초과 장 태그는 비워진다', async () => {
  const ctx = seeded();
  const admin = await ctx.loginAs('admin1@example.com');
  await ctx.loginAs('member1@example.com', '책벌레');
  await ctx.loginAs('member2@example.com', '독서왕');
  const [first, second] = [userId(ctx, 'member1@example.com'), userId(ctx, 'member2@example.com')];
  run(ctx.db, 'INSERT INTO progress(user_id, book_id, chapter_no, updated_at) VALUES (?, 1, 5, ?), (?, 1, 2, ?)', first, NOW, second, NOW);
  run(ctx.db, "INSERT INTO quotes(book_id, user_id, chapter_no, text, created_at) VALUES (1, ?, 5, '긴 장', ?), (1, ?, 2, '짧은 장', ?)", first, NOW, second, NOW);
  run(ctx.db, "INSERT INTO threads(book_id, author_id, tag, title, body, chapter_no, created_at) VALUES (1, ?, 'stuck', '넷째', '본문', 4, ?), (1, ?, 'stuck', '첫째', '본문', 1, ?)", first, NOW, second, NOW);

  const res = await admin.put('/admin/books/1', {
    ...BOOK_INPUT,
    chapters: [{ title: '가' }, { title: '나' }, { title: '다' }],
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.chapters.length, 3);
  const progress = all<{ user_id: number; chapter_no: number }>(ctx.db, 'SELECT user_id, chapter_no FROM progress ORDER BY user_id');
  assert.deepEqual(progress.map((p) => p.chapter_no), [3, 2]);
  assert.deepEqual(all<{ chapter_no: number | null }>(ctx.db, 'SELECT chapter_no FROM quotes ORDER BY id').map((q) => q.chapter_no), [null, 2]);
  assert.deepEqual(all<{ chapter_no: number | null }>(ctx.db, 'SELECT chapter_no FROM threads WHERE title IN (?, ?) ORDER BY id', '넷째', '첫째').map((t) => t.chapter_no), [null, 1]);
});

test('PUT은 책 정보를 바꾸고 sortOrder를 생략하면 그대로 둔다', async () => {
  const ctx = seeded();
  const admin = await ctx.loginAs('admin1@example.com');
  const { sortOrder: _omit, ...rest } = BOOK_INPUT;
  const res = await admin.put('/admin/books/2', rest);
  assert.equal(res.status, 200);
  assert.equal(res.json.title, '새 책');
  assert.equal(res.json.sortOrder, 2);
  assert.equal(res.json.meetingPlace, '모임 장소');
  assert.equal(res.json.chapters.length, 2);
  const list = await ctx.client().get('/books');
  assert.equal(list.json.books.length, 2);
});

test('PUT 없는 책은 404, 일반 회원은 403', async () => {
  const ctx = seeded();
  const admin = await ctx.loginAs('admin1@example.com');
  assert.equal((await admin.put('/admin/books/999', BOOK_INPUT)).status, 404);
  assert.equal((await admin.put('/admin/books/abc', BOOK_INPUT)).status, 404);
  const member = await ctx.loginAs('member1@example.com', '책벌레');
  assert.equal((await member.put('/admin/books/1', BOOK_INPUT)).status, 403);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { all, one, openDb, run } from './db.ts';
import { seedIfEmpty } from './seed.ts';

const seeded = () => {
  const db = openDb(':memory:');
  assert.equal(seedIfEmpty(db, new Date('2026-12-12T00:00:00Z')), true);
  return db;
};
const chapterRows = (db: ReturnType<typeof openDb>, bookId: number) =>
  all<{ chapter_no: number; title: string; part: string | null }>(
    db,
    'SELECT chapter_no, title, part FROM chapters WHERE book_id = ? ORDER BY chapter_no',
    bookId,
  );
const count = (db: ReturnType<typeof openDb>, table: string) =>
  one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM ${table}`)?.n;

test('빈 DB에 책 2권: sort_order 순서와 메타', () => {
  const db = seeded();
  const books = all<Record<string, unknown>>(
    db,
    `SELECT title, author, meeting_text, meeting_date, meeting_place, yes24_url, youtube_url, sort_order
       FROM books ORDER BY sort_order, id`,
  );
  assert.deepEqual(books, [
    {
      title: '자유론',
      author: '존 스튜어트 밀 (박문재 역 / 현대지성)',
      meeting_text: '2027-01-16(토) 10:00 ~ 12:00',
      meeting_date: '2027-01-16',
      meeting_place: '서초구 효령로60길 23-11 서전빌딩 1층 (모임비 없음)',
      yes24_url: 'https://www.yes24.com/product/goods/61158900',
      youtube_url: 'https://youtu.be/qWIT6dlHrys',
      sort_order: 1,
    },
    {
      title: '소피의 세계',
      author: '요슈타인 가아더 (장영은 역 / 현암사)',
      meeting_text: '2027-02-13(토) 1~2부 / 3월 중 3부 (설 연휴 2/6~2/9 집중 독서 구간)',
      meeting_date: '2027-02-13',
      meeting_place: '서초구 효령로60길 23-11 서전빌딩 1층',
      yes24_url: 'https://www.yes24.com/product/goods/23670224',
      youtube_url: 'https://www.youtube.com/watch?v=stC_Y3WF5Pc',
      sort_order: 2,
    },
  ]);
  assert.equal(one<{ created_at: string }>(db, 'SELECT created_at FROM books WHERE id = 1')?.created_at, '2026-12-12T00:00:00.000Z');
});

test('자유론 목차 5장은 원문 그대로, 묶음 없음', () => {
  const rows = chapterRows(seeded(), 1);
  assert.deepEqual(
    rows.map((r) => r.title),
    [
      '제1장 서론',
      '제2장 사상과 토론의 자유',
      '제3장 인류의 복리를 위해 필수적인 개성',
      '제4장 사회가 개인에 대해 가지는 권한의 한계',
      '제5장 적용',
    ],
  );
  assert.deepEqual(rows.map((r) => r.chapter_no), [1, 2, 3, 4, 5]);
  assert.ok(rows.every((r) => r.part === null));
});

test('소피의 세계 목차 35장: 1부 14 / 2부 10 / 3부 11, 제목은 Yes24 목차', () => {
  const rows = chapterRows(seeded(), 2);
  const names = [
    '에덴동산', '마술사의 모자', '신화', '자연철학자들', '데모크리토스', '운명', '소크라테스',
    '아테네', '플라톤', '소령의 오두막', '아리스토텔레스', '헬레니즘', '우편엽서', '두 문화권',
    '중세', '르네상스', '바로크', '데카르트', '스피노자', '로크', '흄', '버클리', '비에르켈리', '계몽주의',
    '칸트', '낭만주의', '헤겔', '키르케고르', '마르크스', '다윈', '프로이트', '우리들의 시대', '가든파티', '대위법', '빅뱅',
  ];
  assert.equal(rows.length, 35);
  assert.deepEqual(rows.map((r) => r.title), names.map((name, i) => `제${i + 1}장 ${name}`));
  assert.deepEqual(rows.map((r) => r.chapter_no), Array.from({ length: 35 }, (_, i) => i + 1));
  const parts = [...Array(14).fill('1부'), ...Array(10).fill('2부'), ...Array(11).fill('3부')];
  assert.deepEqual(rows.map((r) => r.part), parts);
  // 경계와 눈에 띄는 제목을 리터럴로 한 번 더 고정한다.
  assert.equal(rows[0]?.title, '제1장 에덴동산');
  assert.equal(rows[13]?.title, '제14장 두 문화권');
  assert.equal(rows[14]?.title, '제15장 중세');
  assert.equal(rows[23]?.title, '제24장 계몽주의');
  assert.equal(rows[24]?.title, '제25장 칸트');
  assert.equal(rows[34]?.title, '제35장 빅뱅');
  assert.equal(rows[1]?.title, '제2장 마술사의 모자');
  assert.equal(rows[12]?.title, '제13장 우편엽서');
  assert.equal(rows[31]?.title, '제32장 우리들의 시대');
  assert.equal(rows[32]?.title, '제33장 가든파티');
  assert.equal(rows[33]?.title, '제34장 대위법');
});

test('고정 발제 2개: question 태그, is_pinned 1, author_id NULL', () => {
  const db = seeded();
  const threads = all<Record<string, unknown>>(
    db,
    'SELECT book_id, author_id, tag, title, body, chapter_no, is_pinned FROM threads ORDER BY book_id',
  );
  assert.deepEqual(threads, [
    {
      book_id: 1,
      author_id: null,
      tag: 'question',
      title: '"내 생각이 틀렸다고 확신하는 사람들 앞에서도, 나는 말할 자유가 있을까?"',
      body: '틀린 의견도 보호해야 한다는 밀의 논증에 대해 어떻게 생각하시나요?',
      chapter_no: null,
      is_pinned: 1,
    },
    {
      book_id: 2,
      author_id: null,
      tag: 'question',
      title: '"너는 누구니?", "세계는 어디에서 생겨났을까?"',
      body: '소피가 받은 첫 편지의 질문에 여러분이라면 어떻게 답하시겠어요?',
      chapter_no: null,
      is_pinned: 1,
    },
  ]);
});

test('두 번째 호출은 false이고 개수가 변하지 않는다', () => {
  const db = openDb(':memory:');
  assert.equal(seedIfEmpty(db), true);
  assert.equal(seedIfEmpty(db), false);
  assert.equal(count(db, 'books'), 2);
  assert.equal(count(db, 'threads'), 2);
  assert.equal(count(db, 'chapters'), 40);
});

test('이미 책이 있으면 시드하지 않는다', () => {
  const db = openDb(':memory:');
  run(db, "INSERT INTO books(title, author, created_at, updated_at) VALUES ('직접 넣은 책', '저자', 'x', 'x')");
  assert.equal(seedIfEmpty(db), false);
  assert.equal(count(db, 'books'), 1);
  assert.equal(count(db, 'threads'), 0);
});

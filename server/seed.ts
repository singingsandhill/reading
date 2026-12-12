import { one, run, transaction, type Db } from './db.ts';

/** 시드 원문은 설계 문서 §13. 소피의 세계 장 제목은 현암사판 Yes24 목차를 따른다. */

interface SeedChapter {
  title: string;
  part: string | null;
}

interface SeedBook {
  title: string;
  author: string;
  meetingText: string;
  meetingDate: string;
  meetingPlace: string;
  yes24Url: string;
  youtubeUrl: string;
  sortOrder: number;
  /** 서사 반전이 있는 책이면 true: 작성자가 "스포일러 포함"을 고를 수 있다. */
  spoilerGuard: boolean;
  chapters: SeedChapter[];
  pinned: { title: string; body: string };
}

const LIBERTY_CHAPTERS: SeedChapter[] = [
  '제1장 서론',
  '제2장 사상과 토론의 자유',
  '제3장 인류의 복리를 위해 필수적인 개성',
  '제4장 사회가 개인에 대해 가지는 권한의 한계',
  '제5장 적용',
].map((title) => ({ title, part: null }));

const SOPHIE_PARTS: { part: string; names: string[] }[] = [
  {
    part: '1부',
    names: [
      '에덴동산', '마술사의 모자', '신화', '자연철학자들', '데모크리토스', '운명', '소크라테스',
      '아테네', '플라톤', '소령의 오두막', '아리스토텔레스', '헬레니즘', '우편엽서', '두 문화권',
    ],
  },
  {
    part: '2부',
    names: ['중세', '르네상스', '바로크', '데카르트', '스피노자', '로크', '흄', '버클리', '비에르켈리', '계몽주의'],
  },
  {
    part: '3부',
    names: [
      '칸트', '낭만주의', '헤겔', '키르케고르', '마르크스', '다윈', '프로이트', '우리들의 시대',
      '가든파티', '대위법', '빅뱅',
    ],
  },
];

const SOPHIE_CHAPTERS: SeedChapter[] = SOPHIE_PARTS.flatMap(({ part, names }) =>
  names.map((name) => ({ title: name, part })),
).map((chapter, index) => ({ ...chapter, title: `제${index + 1}장 ${chapter.title}` }));

const SEED_BOOKS: SeedBook[] = [
  {
    title: '자유론',
    author: '존 스튜어트 밀 (박문재 역 / 현대지성)',
    meetingText: '2027-01-16(토) 10:00 ~ 12:00',
    meetingDate: '2027-01-16',
    meetingPlace: '서초구 효령로60길 23-11 서전빌딩 1층 (모임비 없음)',
    yes24Url: 'https://www.yes24.com/product/goods/61158900',
    youtubeUrl: 'https://youtu.be/qWIT6dlHrys',
    sortOrder: 1,
    spoilerGuard: false,
    chapters: LIBERTY_CHAPTERS,
    pinned: {
      title: '"내 생각이 틀렸다고 확신하는 사람들 앞에서도, 나는 말할 자유가 있을까?"',
      body: '틀린 의견도 보호해야 한다는 밀의 논증에 대해 어떻게 생각하시나요?',
    },
  },
  {
    title: '소피의 세계',
    author: '요슈타인 가아더 (장영은 역 / 현암사)',
    meetingText: '2027-02-13(토) 1~2부 / 3월 중 3부 (설 연휴 2/6~2/9 집중 독서 구간)',
    meetingDate: '2027-02-13',
    meetingPlace: '서초구 효령로60길 23-11 서전빌딩 1층',
    yes24Url: 'https://www.yes24.com/product/goods/23670224',
    youtubeUrl: 'https://www.youtube.com/watch?v=stC_Y3WF5Pc',
    sortOrder: 2,
    spoilerGuard: true,
    chapters: SOPHIE_CHAPTERS,
    pinned: {
      title: '"너는 누구니?", "세계는 어디에서 생겨났을까?"',
      body: '소피가 받은 첫 편지의 질문에 여러분이라면 어떻게 답하시겠어요?',
    },
  },
];

/**
 * `books`가 비어 있을 때만 책·목차·고정 발제를 한 트랜잭션으로 적재한다.
 * 적재했으면 true, 이미 데이터가 있어 건너뛰었으면 false. 고정 발제의 작성자는 `author_id` 없음(운영진).
 */
export function seedIfEmpty(db: Db, now: Date = new Date()): boolean {
  const stamp = now.toISOString();
  return transaction(db, () => {
    if ((one<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM books')?.n ?? 0) > 0) return false;
    for (const book of SEED_BOOKS) {
      const { lastInsertRowid: bookId } = run(
        db,
        `INSERT INTO books(title, author, meeting_text, meeting_date, meeting_place, yes24_url, youtube_url,
                           sort_order, spoiler_guard, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        book.title, book.author, book.meetingText, book.meetingDate, book.meetingPlace,
        book.yes24Url, book.youtubeUrl, book.sortOrder, book.spoilerGuard ? 1 : 0, stamp, stamp,
      );
      book.chapters.forEach((chapter, index) => {
        run(
          db,
          'INSERT INTO chapters(book_id, chapter_no, title, part) VALUES (?, ?, ?, ?)',
          bookId, index + 1, chapter.title, chapter.part,
        );
      });
      run(
        db,
        `INSERT INTO threads(book_id, author_id, tag, title, body, chapter_no, is_pinned, created_at)
         VALUES (?, NULL, 'question', ?, ?, NULL, 1, ?)`,
        bookId, book.pinned.title, book.pinned.body, stamp,
      );
    }
    return true;
  });
}

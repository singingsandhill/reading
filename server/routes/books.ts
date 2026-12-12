import { Hono } from 'hono';
import type { BooksResponse, BookSummary } from '../../shared/api-types.ts';
import { percentOf } from '../../shared/progress.ts';
import { all } from '../db.ts';
import { requireBook, toBookDetail } from '../queries.ts';
import { kstDate } from '../time.ts';
import type { AppDeps, AppEnv } from '../types.ts';

interface SummaryRow {
  id: number;
  title: string;
  author: string;
  meeting_text: string;
  meeting_date: string | null;
  meeting_place: string;
  sort_order: number;
  chapter_count: number;
  participant_count: number;
  quote_count: number;
  thread_count: number;
  my_chapter_no: number | null;
}

/** 읽기는 로그인 없이 가능하다. 로그인했으면 내 진행률이 함께 들어간다. */
export function booksRoutes(deps: AppDeps): Hono<AppEnv> {
  const { db, config } = deps;
  const app = new Hono<AppEnv>();

  app.get('/', (c) => {
    const me = c.get('user');
    const rows = all<SummaryRow>(
      db,
      `SELECT b.id, b.title, b.author, b.meeting_text, b.meeting_date, b.meeting_place, b.sort_order,
              (SELECT COUNT(*) FROM chapters c WHERE c.book_id = b.id)  AS chapter_count,
              (SELECT COUNT(*) FROM progress p WHERE p.book_id = b.id)  AS participant_count,
              (SELECT COUNT(*) FROM quotes q    WHERE q.book_id = b.id) AS quote_count,
              (SELECT COUNT(*) FROM threads t   WHERE t.book_id = b.id) AS thread_count,
              (SELECT p.chapter_no FROM progress p WHERE p.book_id = b.id AND p.user_id = ?) AS my_chapter_no
         FROM books b
        ORDER BY b.sort_order, b.id`,
      me?.id ?? null,
    );
    const books: BookSummary[] = rows.map((row) => ({
      id: row.id,
      title: row.title,
      author: row.author,
      meetingText: row.meeting_text,
      meetingDate: row.meeting_date,
      meetingPlace: row.meeting_place,
      sortOrder: row.sort_order,
      chapterCount: row.chapter_count,
      participantCount: row.participant_count,
      quoteCount: row.quote_count,
      threadCount: row.thread_count,
      myChapterNo: row.my_chapter_no,
      myPercent: row.my_chapter_no === null ? null : percentOf(row.my_chapter_no, row.chapter_count),
    }));
    // 모임 당일(KST)까지는 "다음 모임"으로 본다.
    const today = kstDate(deps.clock());
    const next = books.find((book) => book.meetingDate !== null && book.meetingDate >= today);
    const body: BooksResponse = {
      books,
      nextMeetingBookId: next?.id ?? null,
      signupFormUrl: config.signupFormUrl,
    };
    return c.json(body);
  });

  app.get('/:bookId', (c) => {
    const book = requireBook(db, c.req.param('bookId'));
    return c.json(toBookDetail(db, book, c.get('user')));
  });

  return app;
}

import type { BookDetail, Chapter } from '../shared/api-types.ts';
import { all, one, type Db } from './db.ts';
import { E } from './errors.ts';
import type { SessionUser } from './types.ts';
import { parseId } from './validate.ts';

/** 여러 라우트가 함께 쓰는 질의. */

export interface BookRow {
  id: number;
  title: string;
  author: string;
  meeting_text: string;
  meeting_date: string | null;
  meeting_place: string;
  yes24_url: string | null;
  youtube_url: string | null;
  sort_order: number;
  spoiler_guard: number;
}

const BOOK_COLUMNS =
  'id, title, author, meeting_text, meeting_date, meeting_place, yes24_url, youtube_url, sort_order, spoiler_guard';

/** URL의 책 ID로 책을 찾는다. 숫자가 아니거나 없으면 404(500이 아니다). */
export function requireBook(db: Db, idParam: string | undefined): BookRow {
  const id = parseId(idParam);
  const book = id === null ? undefined : one<BookRow>(db, `SELECT ${BOOK_COLUMNS} FROM books WHERE id = ?`, id);
  if (book === undefined) throw E.notFound('책을 찾을 수 없어요');
  return book;
}

export function chapterCount(db: Db, bookId: number): number {
  return one<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM chapters WHERE book_id = ?', bookId)?.n ?? 0;
}

export function chapterTitleOf(db: Db, bookId: number, chapterNo: number | null): string | null {
  if (chapterNo === null) return null;
  return (
    one<{ title: string }>(db, 'SELECT title FROM chapters WHERE book_id = ? AND chapter_no = ?', bookId, chapterNo)
      ?.title ?? null
  );
}

export function chaptersOf(db: Db, bookId: number): Chapter[] {
  return all<{ chapter_no: number; title: string; part: string | null }>(
    db,
    'SELECT chapter_no, title, part FROM chapters WHERE book_id = ? ORDER BY chapter_no',
    bookId,
  ).map((row) => ({ chapterNo: row.chapter_no, title: row.title, part: row.part }));
}

export function toBookDetail(db: Db, book: BookRow, me: SessionUser | null): BookDetail {
  const counts = one<{ participants: number; quotes: number; threads: number; chapters: number }>(
    db,
    `SELECT (SELECT COUNT(*) FROM progress WHERE book_id = ?) AS participants,
            (SELECT COUNT(*) FROM quotes   WHERE book_id = ?) AS quotes,
            (SELECT COUNT(*) FROM threads  WHERE book_id = ?) AS threads,
            (SELECT COUNT(*) FROM chapters WHERE book_id = ?) AS chapters`,
    book.id,
    book.id,
    book.id,
    book.id,
  ) ?? { participants: 0, quotes: 0, threads: 0, chapters: 0 };
  const mine =
    me === null
      ? undefined
      : one<{ chapter_no: number; page_note: string | null; updated_at: string }>(
          db,
          'SELECT chapter_no, page_note, updated_at FROM progress WHERE user_id = ? AND book_id = ?',
          me.id,
          book.id,
        );
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    meetingText: book.meeting_text,
    meetingDate: book.meeting_date,
    meetingPlace: book.meeting_place,
    sortOrder: book.sort_order,
    chapterCount: counts.chapters,
    participantCount: counts.participants,
    quoteCount: counts.quotes,
    threadCount: counts.threads,
    yes24Url: book.yes24_url,
    youtubeUrl: book.youtube_url,
    spoilerGuard: book.spoiler_guard === 1,
    chapters: chaptersOf(db, book.id),
    myProgress:
      mine === undefined ? null : { chapterNo: mine.chapter_no, pageNote: mine.page_note, updatedAt: mine.updated_at },
  };
}

import { Hono } from 'hono';
import { LIMITS } from '../../shared/constants.ts';
import { requireAdmin } from '../auth.ts';
import { one, run, transaction, type Db } from '../db.ts';
import { E } from '../errors.ts';
import { requireBook, toBookDetail } from '../queries.ts';
import { toIso } from '../time.ts';
import type { AppDeps, AppEnv } from '../types.ts';
import {
  cleanLine,
  optionalLine,
  parseHttpUrl,
  parseIntegerField,
  optionalBoolean,
  parseMeetingDate,
  readJsonObject,
} from '../validate.ts';

interface ChapterInput {
  title: string;
  part: string | null;
}

interface BookInput {
  title: string;
  author: string;
  meetingText: string;
  meetingDate: string | null;
  meetingPlace: string;
  yes24Url: string | null;
  youtubeUrl: string | null;
  /** 없으면 등록은 맨 뒤, 수정은 그대로. */
  sortOrder: number | undefined;
  /** 없으면 등록은 false, 수정은 그대로. */
  spoilerGuard: boolean | undefined;
  /** 없으면 등록은 빈 목차, 수정은 그대로. */
  chapters: ChapterInput[] | undefined;
}

function parseChapters(value: unknown): ChapterInput[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw E.validation('목차는 목록이어야 해요');
  if (value.length > LIMITS.chapterCount.max) {
    throw E.validation(`목차는 최대 ${LIMITS.chapterCount.max}장까지 쓸 수 있어요`);
  }
  return value.map((item: unknown, index) => {
    if (typeof item !== 'object' || item === null) throw E.validation(`${index + 1}번째 장 형식이 올바르지 않아요`);
    const record = item as Record<string, unknown>;
    return {
      title: cleanLine(record.title, `${index + 1}번째 장 제목`, LIMITS.chapterTitle),
      part: optionalLine(record.part, '장 묶음 이름', LIMITS.chapterPart.max),
    };
  });
}

function parseBookInput(body: Record<string, unknown>): BookInput {
  return {
    title: cleanLine(body.title, '책 제목', LIMITS.bookTitle),
    author: cleanLine(body.author, '저자', LIMITS.bookAuthor),
    meetingText: optionalLine(body.meetingText, '모임 일시', LIMITS.meetingText.max) ?? '',
    meetingDate: parseMeetingDate(body.meetingDate),
    meetingPlace: optionalLine(body.meetingPlace, '모임 장소', LIMITS.meetingPlace.max) ?? '',
    yes24Url: parseHttpUrl(body.yes24Url, 'Yes24 링크'),
    youtubeUrl: parseHttpUrl(body.youtubeUrl, '유튜브 링크'),
    sortOrder:
      body.sortOrder === undefined ? undefined : parseIntegerField(body.sortOrder, '정렬 순서', { min: 0, max: 9999 }),
    spoilerGuard: body.spoilerGuard === undefined ? undefined : optionalBoolean(body.spoilerGuard, '스포일러 표시 허용'),
    chapters: parseChapters(body.chapters),
  };
}

/**
 * 표준 목차를 통째로 바꾼다(번호는 입력 순서 1..N). 줄어든 경우 N을 넘는 기록은 정리한다:
 * 진도는 마지막 장으로 맞추고, 문장·토론의 장 태그는 비운다.
 */
function replaceChapters(db: Db, bookId: number, chapters: ChapterInput[]): void {
  run(db, 'DELETE FROM chapters WHERE book_id = ?', bookId);
  chapters.forEach((chapter, index) => {
    run(db, 'INSERT INTO chapters(book_id, chapter_no, title, part) VALUES (?, ?, ?, ?)', bookId, index + 1, chapter.title, chapter.part);
  });
  const total = chapters.length;
  run(db, 'UPDATE progress SET chapter_no = ? WHERE book_id = ? AND chapter_no > ?', total, bookId, total);
  run(db, 'UPDATE quotes SET chapter_no = NULL WHERE book_id = ? AND chapter_no > ?', bookId, total);
  run(db, 'UPDATE threads SET chapter_no = NULL WHERE book_id = ? AND chapter_no > ?', bookId, total);
}

/** 운영진 전용 도서 등록·수정. 마운트 위치는 `/admin`. */
export function adminBooksRoutes(deps: AppDeps): Hono<AppEnv> {
  const { db } = deps;
  const app = new Hono<AppEnv>();
  app.use('*', requireAdmin);

  app.post('/books', async (c) => {
    const input = parseBookInput(await readJsonObject(c));
    const stamp = toIso(deps.clock());
    const bookId = transaction(db, () => {
      const sortOrder =
        input.sortOrder ?? (one<{ last: number | null }>(db, 'SELECT MAX(sort_order) AS last FROM books')?.last ?? 0) + 1;
      const { lastInsertRowid } = run(
        db,
        `INSERT INTO books(title, author, meeting_text, meeting_date, meeting_place, yes24_url, youtube_url,
                           sort_order, spoiler_guard, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        input.title, input.author, input.meetingText, input.meetingDate, input.meetingPlace,
        input.yes24Url, input.youtubeUrl, sortOrder, input.spoilerGuard === true ? 1 : 0, stamp, stamp,
      );
      replaceChapters(db, lastInsertRowid, input.chapters ?? []);
      return lastInsertRowid;
    });
    return c.json(toBookDetail(db, requireBook(db, String(bookId)), c.get('user')), 201);
  });

  app.put('/books/:bookId', async (c) => {
    const book = requireBook(db, c.req.param('bookId'));
    const input = parseBookInput(await readJsonObject(c));
    transaction(db, () => {
      run(
        db,
        `UPDATE books SET title = ?, author = ?, meeting_text = ?, meeting_date = ?, meeting_place = ?,
                          yes24_url = ?, youtube_url = ?, sort_order = ?, spoiler_guard = ?, updated_at = ?
          WHERE id = ?`,
        input.title, input.author, input.meetingText, input.meetingDate, input.meetingPlace,
        input.yes24Url, input.youtubeUrl, input.sortOrder ?? book.sort_order,
        input.spoilerGuard === undefined ? book.spoiler_guard : input.spoilerGuard ? 1 : 0, toIso(deps.clock()), book.id,
      );
      if (input.chapters !== undefined) replaceChapters(db, book.id, input.chapters);
    });
    return c.json(toBookDetail(db, requireBook(db, String(book.id)), c.get('user')));
  });

  return app;
}

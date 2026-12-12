import { Hono } from 'hono';
import { LIMITS } from '../../shared/constants.ts';
import { mustUser, requireUser, requireWriter } from '../auth.ts';
import { one, run, type Db } from '../db.ts';
import { E } from '../errors.ts';
import { likeState, selectQuotes } from '../feed-queries.ts';
import { chapterCount, requireBook } from '../queries.ts';
import { toIso } from '../time.ts';
import type { AppDeps, AppEnv } from '../types.ts';
import {
  cleanText,
  optionalChapterNo,
  optionalBoolean,
  optionalLine,
  parseId,
  parseMineFlag,
  parsePaging,
  readJsonObject,
} from '../validate.ts';

function requireQuote(db: Db, idParam: string | undefined): { id: number; user_id: number } {
  const id = parseId(idParam);
  const quote = id === null ? undefined : one<{ id: number; user_id: number }>(db, 'SELECT id, user_id FROM quotes WHERE id = ?', id);
  if (quote === undefined) throw E.notFound('문장을 찾을 수 없어요');
  return quote;
}

function parseChapterFilter(value: string | undefined): number | undefined {
  if (value === undefined || value === '') return undefined;
  const chapterNo = parseId(value);
  if (chapterNo === null) throw E.validation('chapter 값이 올바르지 않아요');
  return chapterNo;
}

/** 읽기는 공개, 쓰기·좋아요는 로그인+별칭. 마운트 위치는 `/`. */
export function quotesRoutes(deps: AppDeps): Hono<AppEnv> {
  const { db } = deps;
  const app = new Hono<AppEnv>();

  app.get('/books/:bookId/quotes', (c) => {
    const book = requireBook(db, c.req.param('bookId'));
    const { limit, before } = parsePaging(c.req.query());
    const chapterNo = parseChapterFilter(c.req.query('chapter'));
    const viewerId = c.get('user')?.id ?? null;
    // mine=1: 모임 현장에서 "내가 저장한 문장"만 바로 꺼내 보기. 로그인하지 않았으면 빈 목록.
    if (parseMineFlag(c.req.query('mine')) && viewerId === null) return c.json({ items: [], nextBefore: null });
    const authorId = parseMineFlag(c.req.query('mine')) && viewerId !== null ? viewerId : undefined;
    return c.json(selectQuotes(db, { viewerId, bookId: book.id, authorId, chapterNo, before, limit }));
  });

  app.post('/books/:bookId/quotes', requireWriter, async (c) => {
    const book = requireBook(db, c.req.param('bookId'));
    const me = mustUser(c);
    const body = await readJsonObject(c);
    const text = cleanText(body.text, '문장', LIMITS.quoteText);
    const chapterNo = optionalChapterNo(body.chapterNo, chapterCount(db, book.id));
    const page = optionalLine(body.page, '쪽수', LIMITS.quotePage.max);
    const thought = optionalLine(body.thought, '한 줄 생각', LIMITS.quoteThought.max);
    // 스포일러 표시는 반전이 있는 책(spoiler_guard)에서만 의미가 있다. 다른 책에서는 무시하고 항상 펼친다.
    const hasSpoiler = book.spoiler_guard === 1 && optionalBoolean(body.hasSpoiler, '스포일러 포함');
    const { lastInsertRowid } = run(
      db,
      `INSERT INTO quotes(book_id, user_id, chapter_no, page, text, thought, has_spoiler, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      book.id,
      me.id,
      chapterNo,
      page,
      text,
      thought,
      hasSpoiler ? 1 : 0,
      toIso(deps.clock()),
    );
    const created = selectQuotes(db, { viewerId: me.id, quoteId: lastInsertRowid, limit: 1 }).items[0];
    if (created === undefined) throw E.notFound('문장을 저장하지 못했어요');
    return c.json(created, 201);
  });

  app.delete('/quotes/:quoteId', requireUser, (c) => {
    const quote = requireQuote(db, c.req.param('quoteId'));
    const me = mustUser(c);
    if (quote.user_id !== me.id && me.role !== 'admin') throw E.forbidden('내가 남긴 문장만 지울 수 있어요');
    run(db, 'DELETE FROM quotes WHERE id = ?', quote.id);
    return c.json({ ok: true });
  });

  // 좋아요는 멱등이다: 두 번 눌러도 한 번으로 센다.
  app.put('/quotes/:quoteId/like', requireWriter, (c) => {
    const quote = requireQuote(db, c.req.param('quoteId'));
    const me = mustUser(c);
    run(db, 'INSERT OR IGNORE INTO quote_likes(quote_id, user_id) VALUES (?, ?)', quote.id, me.id);
    return c.json(likeState(db, 'quote', quote.id, me.id));
  });

  app.delete('/quotes/:quoteId/like', requireWriter, (c) => {
    const quote = requireQuote(db, c.req.param('quoteId'));
    const me = mustUser(c);
    run(db, 'DELETE FROM quote_likes WHERE quote_id = ? AND user_id = ?', quote.id, me.id);
    return c.json(likeState(db, 'quote', quote.id, me.id));
  });

  return app;
}

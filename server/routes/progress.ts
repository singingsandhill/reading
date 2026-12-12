import { Hono } from 'hono';
import { LIMITS } from '../../shared/constants.ts';
import { mustUser, requireWriter } from '../auth.ts';
import { run } from '../db.ts';
import { E } from '../errors.ts';
import { selectProgress } from '../feed-queries.ts';
import { chapterCount, requireBook } from '../queries.ts';
import { toIso } from '../time.ts';
import type { AppDeps, AppEnv } from '../types.ts';
import { optionalLine, parseIntegerField, readJsonObject } from '../validate.ts';

/** 마운트 위치는 `/books`. 읽기는 공개, 쓰기는 로그인+별칭. */
export function progressRoutes(deps: AppDeps): Hono<AppEnv> {
  const { db } = deps;
  const app = new Hono<AppEnv>();

  app.get('/:bookId/progress', (c) => {
    const book = requireBook(db, c.req.param('bookId'));
    return c.json({ entries: selectProgress(db, book.id, c.get('user')?.id ?? null) });
  });

  app.put('/:bookId/progress', requireWriter, async (c) => {
    const book = requireBook(db, c.req.param('bookId'));
    const me = mustUser(c);
    const body = await readJsonObject(c);
    const chapterNo = parseIntegerField(body.chapterNo, '장', { min: 0, max: chapterCount(db, book.id) });
    // 장을 옮기면 예전 쪽수 메모는 맞지 않으므로, 보내지 않으면 비운다.
    const pageNote = optionalLine(body.pageNote, '쪽수 메모', LIMITS.pageNote.max);
    run(
      db,
      `INSERT INTO progress(user_id, book_id, chapter_no, page_note, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, book_id) DO UPDATE SET
         chapter_no = excluded.chapter_no, page_note = excluded.page_note, updated_at = excluded.updated_at`,
      me.id,
      book.id,
      chapterNo,
      pageNote,
      toIso(deps.clock()),
    );
    const mine = selectProgress(db, book.id, me.id, me.id)[0];
    if (mine === undefined) throw E.notFound('진도를 저장하지 못했어요');
    return c.json(mine);
  });

  return app;
}

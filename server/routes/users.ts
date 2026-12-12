import { Hono } from 'hono';
import type { ActivityBook, ActivityResponse } from '../../shared/api-types.ts';
import { mustUser, requireUser, toMeUser } from '../auth.ts';
import { all, isUniqueViolation, one, run } from '../db.ts';
import { E } from '../errors.ts';
import { selectProgress, selectQuotes, selectThreads } from '../feed-queries.ts';
import { chaptersOf } from '../queries.ts';
import type { AppDeps, AppEnv, SessionUser } from '../types.ts';
import { parseNickname, readJsonObject } from '../validate.ts';

/** 마이페이지에서 책마다 보여 주는 내 기록의 상한(오래된 것은 잘린다). */
const ACTIVITY_LIMIT = 200;

export function usersRoutes(deps: AppDeps): Hono<AppEnv> {
  const { db } = deps;
  const app = new Hono<AppEnv>();

  // 별칭이 없는 사용자가 호출하는 API라서 requireWriter가 아니라 requireUser.
  app.patch('/me/nickname', requireUser, async (c) => {
    const user = mustUser(c);
    const { nickname, key } = parseNickname((await readJsonObject(c)).nickname);
    try {
      run(db, 'UPDATE users SET nickname = ?, nickname_key = ? WHERE id = ?', nickname, key, user.id);
    } catch (error) {
      // 중복 판단은 UNIQUE 제약 하나로 한다(사전 확인과 쓰기 사이의 경쟁에도 안전).
      if (isUniqueViolation(error)) {
        throw E.conflict('nickname_taken', '이미 쓰고 있는 별칭이에요. 다른 별칭을 정해 주세요');
      }
      throw error;
    }
    const updated = one<SessionUser>(db, 'SELECT id, email, nickname, role FROM users WHERE id = ?', user.id);
    if (updated === undefined) throw E.notFound('사용자를 찾을 수 없어요');
    return c.json({ user: toMeUser(updated), needsNickname: false });
  });

  // 내가 남긴 진도·문장·토론·댓글을 책별로 모은다(마이페이지).
  app.get('/me/activity', requireUser, (c) => {
    const me = mustUser(c);
    const books = all<{ id: number; title: string }>(db, 'SELECT id, title FROM books ORDER BY sort_order, id');
    const result: ActivityBook[] = books.map((book) => ({
      book: { id: book.id, title: book.title, chapters: chaptersOf(db, book.id) },
      progress: selectProgress(db, book.id, me.id, me.id)[0] ?? null,
      quotes: selectQuotes(db, { viewerId: me.id, bookId: book.id, authorId: me.id, limit: ACTIVITY_LIMIT }).items,
      threads: selectThreads(db, { viewerId: me.id, bookId: book.id, authorId: me.id, limit: ACTIVITY_LIMIT }).items,
      comments: all<{ id: number; thread_id: number; thread_title: string; body: string; created_at: string }>(
        db,
        `SELECT c.id, c.thread_id, t.title AS thread_title, c.body, c.created_at
           FROM comments c JOIN threads t ON t.id = c.thread_id
          WHERE c.user_id = ? AND t.book_id = ?
          ORDER BY c.id DESC
          LIMIT ?`,
        me.id,
        book.id,
        ACTIVITY_LIMIT,
      ).map((row) => ({
        id: row.id,
        threadId: row.thread_id,
        threadTitle: row.thread_title,
        body: row.body,
        createdAt: row.created_at,
      })),
    }));
    const body: ActivityResponse = { books: result };
    return c.json(body);
  });

  return app;
}

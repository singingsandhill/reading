import { Hono } from 'hono';
import { LIMITS, THREAD_TAGS, type ThreadTag } from '../../shared/constants.ts';
import { mustUser, requireAdmin, requireUser, requireWriter } from '../auth.ts';
import { one, run, type Db } from '../db.ts';
import { E } from '../errors.ts';
import { likeState, selectComments, selectThreadDetail, selectThreads } from '../feed-queries.ts';
import { chapterCount, requireBook } from '../queries.ts';
import { toIso } from '../time.ts';
import type { AppDeps, AppEnv } from '../types.ts';
import {
  cleanLine,
  cleanText,
  optionalBoolean,
  optionalChapterNo,
  parseId,
  parseMineFlag,
  parsePaging,
  readJsonObject,
} from '../validate.ts';

function parseTag(value: unknown): ThreadTag {
  if (typeof value === 'string' && (THREAD_TAGS as readonly string[]).includes(value)) return value as ThreadTag;
  throw E.validation('토론 태그는 #책토론, #질문·발제, #읽다막힌부분 중에서 골라 주세요');
}

function parseTagFilter(value: string | undefined): ThreadTag | undefined {
  return value === undefined || value === '' ? undefined : parseTag(value);
}

interface ThreadRef {
  id: number;
  author_id: number | null;
}

function requireThread(db: Db, idParam: string | undefined): ThreadRef {
  const id = parseId(idParam);
  const thread = id === null ? undefined : one<ThreadRef>(db, 'SELECT id, author_id FROM threads WHERE id = ?', id);
  if (thread === undefined) throw E.notFound('토론을 찾을 수 없어요');
  return thread;
}

/** 읽기는 공개, 쓰기·좋아요는 로그인+별칭, 고정은 운영진. 마운트 위치는 `/`. */
export function threadsRoutes(deps: AppDeps): Hono<AppEnv> {
  const { db } = deps;
  const app = new Hono<AppEnv>();

  app.get('/books/:bookId/threads', (c) => {
    const book = requireBook(db, c.req.param('bookId'));
    const { limit, before } = parsePaging(c.req.query());
    const tag = parseTagFilter(c.req.query('tag'));
    const viewerId = c.get('user')?.id ?? null;
    const mine = parseMineFlag(c.req.query('mine'));
    if (mine && viewerId === null) return c.json({ items: [], nextBefore: null });
    return c.json(
      selectThreads(db, {
        viewerId,
        bookId: book.id,
        authorId: mine && viewerId !== null ? viewerId : undefined,
        tag,
        before,
        limit,
        pinnedFirst: true,
      }),
    );
  });

  app.post('/books/:bookId/threads', requireWriter, async (c) => {
    const book = requireBook(db, c.req.param('bookId'));
    const me = mustUser(c);
    const body = await readJsonObject(c);
    const tag = parseTag(body.tag);
    const title = cleanLine(body.title, '제목', LIMITS.threadTitle);
    const text = cleanText(body.body, '본문', LIMITS.threadBody);
    const chapterNo = optionalChapterNo(body.chapterNo, chapterCount(db, book.id));
    const hasSpoiler = book.spoiler_guard === 1 && optionalBoolean(body.hasSpoiler, '스포일러 포함');
    const { lastInsertRowid } = run(
      db,
      `INSERT INTO threads(book_id, author_id, tag, title, body, chapter_no, has_spoiler, is_pinned, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      book.id,
      me.id,
      tag,
      title,
      text,
      chapterNo,
      hasSpoiler ? 1 : 0,
      toIso(deps.clock()),
    );
    const created = selectThreads(db, { viewerId: me.id, threadId: lastInsertRowid, limit: 1 }).items[0];
    if (created === undefined) throw E.notFound('토론을 저장하지 못했어요');
    return c.json(created, 201);
  });

  app.get('/threads/:threadId', (c) => {
    const thread = requireThread(db, c.req.param('threadId'));
    const detail = selectThreadDetail(db, thread.id, c.get('user')?.id ?? null);
    if (detail === undefined) throw E.notFound('토론을 찾을 수 없어요');
    return c.json(detail);
  });

  app.delete('/threads/:threadId', requireUser, (c) => {
    const thread = requireThread(db, c.req.param('threadId'));
    const me = mustUser(c);
    if (thread.author_id !== me.id && me.role !== 'admin') throw E.forbidden('내가 올린 토론만 지울 수 있어요');
    run(db, 'DELETE FROM threads WHERE id = ?', thread.id); // 댓글·좋아요는 함께 지워진다
    return c.json({ ok: true });
  });

  app.patch('/threads/:threadId/pin', requireAdmin, async (c) => {
    const thread = requireThread(db, c.req.param('threadId'));
    const { pinned } = await readJsonObject(c);
    if (typeof pinned !== 'boolean') throw E.validation('고정 여부(pinned)는 true 또는 false여야 해요');
    run(db, 'UPDATE threads SET is_pinned = ? WHERE id = ?', pinned ? 1 : 0, thread.id);
    const updated = selectThreads(db, { viewerId: mustUser(c).id, threadId: thread.id, limit: 1 }).items[0];
    if (updated === undefined) throw E.notFound('토론을 찾을 수 없어요');
    return c.json(updated);
  });

  app.put('/threads/:threadId/like', requireWriter, (c) => {
    const thread = requireThread(db, c.req.param('threadId'));
    const me = mustUser(c);
    run(db, 'INSERT OR IGNORE INTO thread_likes(thread_id, user_id) VALUES (?, ?)', thread.id, me.id);
    return c.json(likeState(db, 'thread', thread.id, me.id));
  });

  app.delete('/threads/:threadId/like', requireWriter, (c) => {
    const thread = requireThread(db, c.req.param('threadId'));
    const me = mustUser(c);
    run(db, 'DELETE FROM thread_likes WHERE thread_id = ? AND user_id = ?', thread.id, me.id);
    return c.json(likeState(db, 'thread', thread.id, me.id));
  });

  app.post('/threads/:threadId/comments', requireWriter, async (c) => {
    const thread = requireThread(db, c.req.param('threadId'));
    const me = mustUser(c);
    const text = cleanText((await readJsonObject(c)).body, '댓글', LIMITS.commentBody);
    const { lastInsertRowid } = run(
      db,
      'INSERT INTO comments(thread_id, user_id, body, created_at) VALUES (?, ?, ?, ?)',
      thread.id,
      me.id,
      text,
      toIso(deps.clock()),
    );
    const created = selectComments(db, { commentId: lastInsertRowid, viewerId: me.id })[0];
    if (created === undefined) throw E.notFound('댓글을 저장하지 못했어요');
    return c.json(created, 201);
  });

  app.delete('/comments/:commentId', requireUser, (c) => {
    const id = parseId(c.req.param('commentId'));
    const comment = id === null ? undefined : one<{ id: number; user_id: number }>(db, 'SELECT id, user_id FROM comments WHERE id = ?', id);
    if (comment === undefined) throw E.notFound('댓글을 찾을 수 없어요');
    const me = mustUser(c);
    if (comment.user_id !== me.id && me.role !== 'admin') throw E.forbidden('내가 남긴 댓글만 지울 수 있어요');
    run(db, 'DELETE FROM comments WHERE id = ?', comment.id);
    return c.json({ ok: true });
  });

  return app;
}

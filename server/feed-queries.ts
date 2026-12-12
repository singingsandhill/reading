import type { SQLInputValue } from 'node:sqlite';
import type {
  CommentItem,
  LikeState,
  Page,
  ProgressEntry,
  QuoteItem,
  ThreadDetail,
  ThreadListItem,
} from '../shared/api-types.ts';
import { EXCERPT_LENGTH, type ThreadTag } from '../shared/constants.ts';
import { percentOf } from '../shared/progress.ts';
import { all, one, type Db } from './db.ts';
import { chapterCount } from './queries.ts';

/** 문장·토론 목록에 쓰는 공용 질의. 마이페이지(내 기록)도 같은 선택자를 쓴다. */

const LIKE_TABLES = {
  quote: { table: 'quote_likes', column: 'quote_id' },
  thread: { table: 'thread_likes', column: 'thread_id' },
} as const;

/** 좋아요 수와 내가 눌렀는지. 로그인하지 않았으면(viewerId null) 항상 false. */
export function likeState(db: Db, kind: keyof typeof LIKE_TABLES, id: number, viewerId: number | null): LikeState {
  const { table, column } = LIKE_TABLES[kind];
  const row = one<{ n: number; mine: number }>(
    db,
    `SELECT COUNT(*) AS n, COALESCE(MAX(user_id = ?), 0) AS mine FROM ${table} WHERE ${column} = ?`,
    viewerId,
    id,
  );
  return { likeCount: row?.n ?? 0, likedByMe: row?.mine === 1 };
}

export interface QuoteQuery {
  /** 보는 사람. 로그인하지 않았으면 null. */
  viewerId: number | null;
  bookId?: number;
  /** 특정 작성자의 문장만(마이페이지). */
  authorId?: number;
  quoteId?: number;
  chapterNo?: number;
  /** 이 ID보다 오래된 것만(커서). */
  before?: number | null;
  limit: number;
}

interface QuoteRow {
  id: number;
  user_id: number;
  nickname: string;
  role: string;
  chapter_no: number | null;
  page: string | null;
  text: string;
  thought: string | null;
  has_spoiler: number;
  created_at: string;
  like_count: number;
  liked_by_me: number;
}

/** 최신순. 별칭이 없는 작성자의 글은 제외한다. 사용자 id·이메일은 결과에 넣지 않는다. */
export function selectQuotes(db: Db, query: QuoteQuery): Page<QuoteItem> {
  const where = ['u.nickname IS NOT NULL'];
  const params: SQLInputValue[] = [query.viewerId];
  if (query.bookId !== undefined) {
    where.push('q.book_id = ?');
    params.push(query.bookId);
  }
  if (query.authorId !== undefined) {
    where.push('q.user_id = ?');
    params.push(query.authorId);
  }
  if (query.quoteId !== undefined) {
    where.push('q.id = ?');
    params.push(query.quoteId);
  }
  if (query.chapterNo !== undefined) {
    where.push('q.chapter_no = ?');
    params.push(query.chapterNo);
  }
  if (query.before !== undefined && query.before !== null) {
    where.push('q.id < ?');
    params.push(query.before);
  }
  params.push(query.limit + 1);

  const rows = all<QuoteRow>(
    db,
    `SELECT q.id, q.user_id, u.nickname, u.role, q.chapter_no, q.page, q.text, q.thought, q.has_spoiler, q.created_at,
            (SELECT COUNT(*) FROM quote_likes l WHERE l.quote_id = q.id) AS like_count,
            EXISTS (SELECT 1 FROM quote_likes l WHERE l.quote_id = q.id AND l.user_id = ?) AS liked_by_me
       FROM quotes q JOIN users u ON u.id = q.user_id
      WHERE ${where.join(' AND ')}
      ORDER BY q.id DESC
      LIMIT ?`,
    ...params,
  );
  const hasMore = rows.length > query.limit;
  const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
  const items: QuoteItem[] = pageRows.map((row) => ({
    id: row.id,
    nickname: row.nickname,
    isStaff: row.role === 'admin',
    isMine: query.viewerId !== null && row.user_id === query.viewerId,
    chapterNo: row.chapter_no,
    page: row.page,
    text: row.text,
    thought: row.thought,
    hasSpoiler: row.has_spoiler === 1,
    createdAt: row.created_at,
    likeCount: row.like_count,
    likedByMe: row.liked_by_me === 1,
  }));
  return { items, nextBefore: hasMore ? (items[items.length - 1]?.id ?? null) : null };
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** 목록용 본문 발췌: 줄바꿈을 공백으로 바꾸고 `max`글자(보이는 글자 기준)에서 `…`로 자른다. */
export function makeExcerpt(body: string, max: number = EXCERPT_LENGTH): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const graphemes = Array.from(segmenter.segment(flat), (part) => part.segment);
  if (graphemes.length <= max) return flat;
  return `${graphemes.slice(0, max).join('')}…`;
}

export interface ThreadQuery {
  viewerId: number | null;
  bookId?: number;
  authorId?: number;
  threadId?: number;
  tag?: ThreadTag;
  /** 이 ID보다 오래된 것만(커서). */
  before?: number | null;
  /** 고정 글을 제외한 글의 개수 상한(고정 글은 첫 페이지에 모두 붙는다). */
  limit: number;
  /** 책 화면: 첫 페이지 맨 앞에 고정 글을 모으고, 나머지는 최신순. 꺼 두면 고정 여부와 상관없이 최신순. */
  pinnedFirst?: boolean;
}

interface ThreadRow {
  id: number;
  book_id: number;
  author_id: number | null;
  nickname: string;
  is_staff: number;
  tag: ThreadTag;
  title: string;
  body: string;
  chapter_no: number | null;
  has_spoiler: number;
  is_pinned: number;
  created_at: string;
  comment_count: number;
  like_count: number;
  liked_by_me: number;
}

function queryThreads(
  db: Db,
  viewerId: number | null,
  conditions: string[],
  conditionParams: SQLInputValue[],
  limit: number,
): ThreadRow[] {
  return all<ThreadRow>(
    db,
    `SELECT t.id, t.book_id, t.author_id, COALESCE(u.nickname, '운영진') AS nickname,
            CASE WHEN t.author_id IS NULL OR u.role = 'admin' THEN 1 ELSE 0 END AS is_staff,
            t.tag, t.title, t.body, t.chapter_no, t.has_spoiler, t.is_pinned, t.created_at,
            (SELECT COUNT(*) FROM comments cm WHERE cm.thread_id = t.id) AS comment_count,
            (SELECT COUNT(*) FROM thread_likes l WHERE l.thread_id = t.id) AS like_count,
            EXISTS (SELECT 1 FROM thread_likes l WHERE l.thread_id = t.id AND l.user_id = ?) AS liked_by_me
       FROM threads t LEFT JOIN users u ON u.id = t.author_id
      WHERE (t.author_id IS NULL OR u.nickname IS NOT NULL) AND ${conditions.join(' AND ')}
      ORDER BY t.id DESC
      LIMIT ?`,
    viewerId,
    ...conditionParams,
    limit,
  );
}

function threadBase(row: ThreadRow, viewerId: number | null): Omit<ThreadListItem, 'excerpt'> {
  return {
    id: row.id,
    nickname: row.nickname,
    isStaff: row.is_staff === 1,
    isMine: viewerId !== null && row.author_id === viewerId,
    tag: row.tag,
    title: row.title,
    chapterNo: row.chapter_no,
    hasSpoiler: row.has_spoiler === 1,
    isPinned: row.is_pinned === 1,
    createdAt: row.created_at,
    commentCount: row.comment_count,
    likeCount: row.like_count,
    likedByMe: row.liked_by_me === 1,
  };
}

/** 토론 목록. 별칭이 없는 작성자의 글은 제외하고, 작성자 없음(시드 발제)은 "운영진"으로 보여 준다. */
export function selectThreads(db: Db, query: ThreadQuery): Page<ThreadListItem> {
  const conditions: string[] = ['1 = 1'];
  const params: SQLInputValue[] = [];
  if (query.bookId !== undefined) {
    conditions.push('t.book_id = ?');
    params.push(query.bookId);
  }
  if (query.authorId !== undefined) {
    conditions.push('t.author_id = ?');
    params.push(query.authorId);
  }
  if (query.threadId !== undefined) {
    conditions.push('t.id = ?');
    params.push(query.threadId);
  }
  if (query.tag !== undefined) {
    conditions.push('t.tag = ?');
    params.push(query.tag);
  }

  const firstPage = query.before === undefined || query.before === null;
  const pinned =
    query.pinnedFirst === true && firstPage
      ? queryThreads(db, query.viewerId, [...conditions, 't.is_pinned = 1'], params, 200)
      : [];
  const restConditions = query.pinnedFirst === true ? [...conditions, 't.is_pinned = 0'] : [...conditions];
  const restParams = [...params];
  if (!firstPage) {
    restConditions.push('t.id < ?');
    restParams.push(query.before as number);
  }
  const rest = queryThreads(db, query.viewerId, restConditions, restParams, query.limit + 1);
  const hasMore = rest.length > query.limit;
  const pageRows = hasMore ? rest.slice(0, query.limit) : rest;

  const items = [...pinned, ...pageRows].map((row) => ({
    ...threadBase(row, query.viewerId),
    excerpt: makeExcerpt(row.body),
  }));
  const last = pageRows[pageRows.length - 1];
  return { items, nextBefore: hasMore && last !== undefined ? last.id : null };
}

interface CommentRow {
  id: number;
  user_id: number;
  nickname: string;
  role: string;
  body: string;
  created_at: string;
}

/** 댓글(오래된 순). 별칭이 없는 작성자의 댓글은 제외한다. */
export function selectComments(
  db: Db,
  query: { threadId?: number; commentId?: number; viewerId: number | null },
): CommentItem[] {
  const conditions = ['u.nickname IS NOT NULL'];
  const params: SQLInputValue[] = [];
  if (query.threadId !== undefined) {
    conditions.push('c.thread_id = ?');
    params.push(query.threadId);
  }
  if (query.commentId !== undefined) {
    conditions.push('c.id = ?');
    params.push(query.commentId);
  }
  return all<CommentRow>(
    db,
    `SELECT c.id, c.user_id, u.nickname, u.role, c.body, c.created_at
       FROM comments c JOIN users u ON u.id = c.user_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY c.id
      LIMIT 1000`,
    ...params,
  ).map((row) => ({
    id: row.id,
    nickname: row.nickname,
    isStaff: row.role === 'admin',
    isMine: query.viewerId !== null && row.user_id === query.viewerId,
    body: row.body,
    createdAt: row.created_at,
  }));
}

/** 토론 상세(전문 + 댓글). 없으면 undefined. */
export function selectThreadDetail(db: Db, threadId: number, viewerId: number | null): ThreadDetail | undefined {
  const row = queryThreads(db, viewerId, ['t.id = ?'], [threadId], 1)[0];
  if (row === undefined) return undefined;
  return {
    ...threadBase(row, viewerId),
    bookId: row.book_id,
    body: row.body,
    comments: selectComments(db, { threadId, viewerId }),
  };
}

interface ProgressRow {
  user_id: number;
  nickname: string;
  chapter_no: number;
  chapter_title: string | null;
  page_note: string | null;
  updated_at: string;
}

/**
 * 멤버별 진도. 본인이 맨 앞, 나머지는 최근 갱신순. 사용자 id·이메일은 결과에 넣지 않는다.
 * `onlyUserId`를 주면 그 사람의 기록만(마이페이지·저장 응답용).
 */
export function selectProgress(
  db: Db,
  bookId: number,
  viewerId: number | null,
  onlyUserId?: number,
): ProgressEntry[] {
  const total = chapterCount(db, bookId);
  const params: SQLInputValue[] = [bookId];
  let onlyUser = '';
  if (onlyUserId !== undefined) {
    onlyUser = 'AND p.user_id = ?';
    params.push(onlyUserId);
  }
  return all<ProgressRow>(
    db,
    `SELECT p.user_id, u.nickname, p.chapter_no, p.page_note, p.updated_at,
            (SELECT c.title FROM chapters c WHERE c.book_id = p.book_id AND c.chapter_no = p.chapter_no) AS chapter_title
       FROM progress p JOIN users u ON u.id = p.user_id
      WHERE p.book_id = ? AND u.nickname IS NOT NULL ${onlyUser}
      ORDER BY (p.user_id = ?) DESC, p.updated_at DESC, p.user_id`,
    ...params,
    viewerId,
  ).map((row) => ({
    nickname: row.nickname,
    chapterNo: row.chapter_no,
    chapterTitle: row.chapter_title,
    percent: percentOf(row.chapter_no, total),
    pageNote: row.page_note,
    updatedAt: row.updated_at,
    isMe: viewerId !== null && row.user_id === viewerId,
  }));
}

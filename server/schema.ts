import type { DatabaseSync } from 'node:sqlite';

/**
 * 스키마 버전 = MIGRATIONS 길이. `PRAGMA user_version`이 현재 적용된 버전이다.
 * 이미 배포된 마이그레이션은 고치지 말고 새 항목을 뒤에 추가한다.
 * 시각은 UTC ISO 문자열(TEXT)이며 앱은 주입한 시계 값을 명시해서 넣는다(기본값은 예비).
 */
const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE users (
    id            INTEGER PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    nickname      TEXT,
    nickname_key  TEXT UNIQUE,
    role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
    created_at    TEXT NOT NULL DEFAULT (${NOW}),
    last_login_at TEXT
  );

  CREATE TABLE admin_emails (
    id         INTEGER PRIMARY KEY,
    email      TEXT NOT NULL UNIQUE,
    added_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (${NOW})
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (${NOW}),
    expires_at TEXT NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);

  CREATE TABLE books (
    id            INTEGER PRIMARY KEY,
    title         TEXT NOT NULL,
    author        TEXT NOT NULL,
    meeting_text  TEXT NOT NULL DEFAULT '',
    meeting_date  TEXT,
    meeting_place TEXT NOT NULL DEFAULT '',
    yes24_url     TEXT,
    youtube_url   TEXT,
    sort_order    INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (${NOW}),
    updated_at    TEXT NOT NULL DEFAULT (${NOW})
  );

  CREATE TABLE chapters (
    book_id    INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    chapter_no INTEGER NOT NULL,
    title      TEXT NOT NULL,
    part       TEXT,
    PRIMARY KEY (book_id, chapter_no)
  ) WITHOUT ROWID;

  CREATE TABLE progress (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id    INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    chapter_no INTEGER NOT NULL DEFAULT 0,
    page_note  TEXT,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, book_id)
  ) WITHOUT ROWID;
  CREATE INDEX progress_book ON progress(book_id);

  CREATE TABLE quotes (
    id         INTEGER PRIMARY KEY,
    book_id    INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    chapter_no INTEGER,
    page       TEXT,
    text       TEXT NOT NULL,
    thought    TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX quotes_book ON quotes(book_id, id DESC);

  CREATE TABLE threads (
    id         INTEGER PRIMARY KEY,
    book_id    INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    tag        TEXT NOT NULL CHECK (tag IN ('discussion', 'question', 'stuck')),
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,
    chapter_no INTEGER,
    is_pinned  INTEGER NOT NULL DEFAULT 0 CHECK (is_pinned IN (0, 1)),
    created_at TEXT NOT NULL
  );
  CREATE INDEX threads_book ON threads(book_id, is_pinned DESC, id DESC);

  CREATE TABLE comments (
    id         INTEGER PRIMARY KEY,
    thread_id  INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body       TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX comments_thread ON comments(thread_id, id);

  CREATE TABLE quote_likes (
    quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
    user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (quote_id, user_id)
  ) WITHOUT ROWID;

  CREATE TABLE thread_likes (
    thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (thread_id, user_id)
  ) WITHOUT ROWID;
  `,
  // v2: 스포일러 표시를 작성자 선택으로 바꾼다. 장 번호만으로 가리지 않고, 반전이 있는 책(spoiler_guard)에서
  // 작성자가 "스포일러 포함"을 고른 글만 접는다. 기존 글은 모두 펼친 상태(0)로 시작한다.
  `
  ALTER TABLE books   ADD COLUMN spoiler_guard INTEGER NOT NULL DEFAULT 0 CHECK (spoiler_guard IN (0, 1));
  ALTER TABLE quotes  ADD COLUMN has_spoiler   INTEGER NOT NULL DEFAULT 0 CHECK (has_spoiler IN (0, 1));
  ALTER TABLE threads ADD COLUMN has_spoiler   INTEGER NOT NULL DEFAULT 0 CHECK (has_spoiler IN (0, 1));
  UPDATE books SET spoiler_guard = 1 WHERE title = '소피의 세계';
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** 아직 적용되지 않은 마이그레이션만 순서대로 적용한다. 여러 번 불러도 안전하다. */
export function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
  const current = row?.user_version ?? 0;
  for (let version = current; version < MIGRATIONS.length; version++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(MIGRATIONS[version] ?? '');
      db.exec(`PRAGMA user_version = ${version + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw err;
    }
  }
}

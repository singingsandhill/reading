import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { migrate } from './schema.ts';

export type Db = DatabaseSync;

function dataDirError(dir: string, cause: unknown): Error {
  const detail = cause instanceof Error ? cause.message : String(cause);
  return new Error(
    `데이터 폴더(DATA_DIR)에 쓸 수 없어요: ${dir}\n` +
      '컨테이너의 node 사용자(uid 1000)가 쓸 수 있도록 `mkdir -p data && sudo chown 1000:1000 data`를 실행하세요.\n' +
      `(원인: ${detail})`,
  );
}

/**
 * DB를 열고 PRAGMA를 적용한 뒤 마이그레이션한다. `:memory:`도 허용한다.
 * 파일 DB는 부모 폴더를 만들고 쓰기 가능 여부를 먼저 확인해, 권한 문제를 알아보기 쉬운 오류로 알린다.
 */
export function openDb(file: string): Db {
  const inMemory = file === ':memory:' || file === '';
  if (!inMemory) {
    const dir = path.dirname(file);
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
    } catch (err) {
      throw dataDirError(dir, err);
    }
  }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (!inMemory) db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  migrate(db);
  return db;
}

/** BEGIN IMMEDIATE → COMMIT. 예외가 나면 ROLLBACK하고 다시 던진다. 중첩해서 쓰지 않는다. */
export function transaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw err;
  }
}

/** node:sqlite 행은 프로토타입이 없는 객체라서 일반 객체로 복사해 돌려준다. */
function plain<T>(row: unknown): T {
  return { ...(row as object) } as T;
}

export function one<T>(db: Db, sql: string, ...params: SQLInputValue[]): T | undefined {
  const row = db.prepare(sql).get(...params);
  return row === undefined ? undefined : plain<T>(row);
}

export function all<T>(db: Db, sql: string, ...params: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...params).map((row) => plain<T>(row));
}

export function run(
  db: Db,
  sql: string,
  ...params: SQLInputValue[]
): { changes: number; lastInsertRowid: number } {
  const result = db.prepare(sql).run(...params);
  return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
}

/** UNIQUE·PRIMARY KEY 위반인지. 경쟁 상황에서 500 대신 409로 바꿀 때 쓴다. */
export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed/i.test(err.message);
}

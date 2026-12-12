import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { all, isUniqueViolation, one, openDb, run, transaction } from './db.ts';
import { migrate, SCHEMA_VERSION } from './schema.ts';
import { seedIfEmpty } from './seed.ts';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-db-'));
after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

const BOOK = "INSERT INTO books(title, author, created_at, updated_at) VALUES ('t', 'a', 'x', 'x')";
const countOf = (db: ReturnType<typeof openDb>, table: string) =>
  one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM ${table}`)?.n;

test('메모리 DB에 11개 테이블이 모두 있다', () => {
  const db = openDb(':memory:');
  const names = all<{ name: string }>(
    db,
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  ).map((r) => r.name);
  assert.deepEqual(names, [
    'admin_emails', 'books', 'chapters', 'comments', 'progress',
    'quote_likes', 'quotes', 'sessions', 'thread_likes', 'threads', 'users',
  ]);
});

test('foreign_keys가 켜져 있다', () => {
  const db = openDb(':memory:');
  assert.equal(one<{ foreign_keys: number }>(db, 'PRAGMA foreign_keys')?.foreign_keys, 1);
});

test('파일 DB는 WAL', () => {
  const db = openDb(path.join(tmpRoot, 'wal', 'reading.db'));
  assert.equal(one<{ journal_mode: string }>(db, 'PRAGMA journal_mode')?.journal_mode, 'wal');
  db.close();
});

test('migrate는 멱등이고 user_version = SCHEMA_VERSION', () => {
  const db = openDb(':memory:');
  migrate(db);
  migrate(db);
  assert.equal(one<{ user_version: number }>(db, 'PRAGMA user_version')?.user_version, SCHEMA_VERSION);
  assert.equal(SCHEMA_VERSION, 2);
});

test('파일 DB를 다시 열어도 데이터가 남고 스키마를 다시 만들지 않는다', () => {
  const file = path.join(tmpRoot, 'reopen', 'reading.db');
  const first = openDb(file);
  run(first, BOOK);
  first.close();
  const second = openDb(file);
  assert.equal(countOf(second, 'books'), 1);
  second.close();
});

test('없는 사용자의 progress 삽입은 FK 위반으로 던진다', () => {
  const db = openDb(':memory:');
  assert.throws(
    () => run(db, "INSERT INTO progress(user_id, book_id, chapter_no, updated_at) VALUES (999, 999, 0, 'x')"),
    /FOREIGN KEY/,
  );
});

test('email·nickname_key 유일성은 isUniqueViolation으로 식별된다', () => {
  const db = openDb(':memory:');
  run(db, "INSERT INTO users(email, nickname, nickname_key, created_at) VALUES ('a@x.test', 'Jisu', 'jisu', 'x')");
  let sameEmail: unknown;
  try {
    run(db, "INSERT INTO users(email, created_at) VALUES ('a@x.test', 'x')");
  } catch (err) {
    sameEmail = err;
  }
  assert.equal(isUniqueViolation(sameEmail), true);
  let sameKey: unknown;
  try {
    run(db, "INSERT INTO users(email, nickname, nickname_key, created_at) VALUES ('b@x.test', 'JISU', 'jisu', 'x')");
  } catch (err) {
    sameKey = err;
  }
  assert.equal(isUniqueViolation(sameKey), true);
  assert.equal(isUniqueViolation(new Error('다른 오류')), false);
  // 별칭이 아직 없는(NULL) 사용자는 여러 명이어도 된다.
  run(db, "INSERT INTO users(email, created_at) VALUES ('c@x.test', 'x')");
  run(db, "INSERT INTO users(email, created_at) VALUES ('d@x.test', 'x')");
  assert.equal(countOf(db, 'users'), 3);
});

test("threads.tag CHECK는 'chat'을 거부한다", () => {
  const db = openDb(':memory:');
  run(db, BOOK);
  assert.throws(
    () => run(db, "INSERT INTO threads(book_id, tag, title, body, created_at) VALUES (1, 'chat', 't', 'b', 'x')"),
    /CHECK/,
  );
  run(db, "INSERT INTO threads(book_id, tag, title, body, created_at) VALUES (1, 'question', 't', 'b', 'x')");
  assert.equal(countOf(db, 'threads'), 1);
});

test('transaction: 성공하면 반환값, 예외면 롤백', () => {
  const db = openDb(':memory:');
  const value = transaction(db, () => {
    run(db, BOOK);
    return 42;
  });
  assert.equal(value, 42);
  assert.equal(countOf(db, 'books'), 1);
  assert.throws(
    () =>
      transaction(db, () => {
        run(db, BOOK);
        throw new Error('boom');
      }),
    /boom/,
  );
  assert.equal(countOf(db, 'books'), 1);
  assert.equal(db.isTransaction, false);
});

test('one·all은 일반 객체를 돌려준다 (node:sqlite 행은 프로토타입이 없어 deepEqual·hasOwnProperty에서 함정이 된다)', () => {
  const db = openDb(':memory:');
  run(db, BOOK);
  const row = one<{ id: number }>(db, 'SELECT id FROM books');
  assert.equal(Object.getPrototypeOf(row), Object.prototype);
  assert.deepEqual(row, { id: 1 });
  assert.deepEqual(all(db, 'SELECT id FROM books'), [{ id: 1 }]);
  assert.equal(one(db, 'SELECT id FROM books WHERE id = 99'), undefined);
});

test('run은 changes와 lastInsertRowid를 숫자로 돌려준다', () => {
  const db = openDb(':memory:');
  const result = run(db, BOOK);
  assert.deepEqual(result, { changes: 1, lastInsertRowid: 1 });
});

test('openDb는 없는 부모 폴더를 만든다', () => {
  const file = path.join(tmpRoot, 'a', 'b', 'c', 'reading.db');
  const db = openDb(file);
  db.close();
  assert.equal(fs.existsSync(file), true);
});

test('쓰기 불가 폴더면 DATA_DIR 안내가 있는 오류', { skip: process.getuid?.() === 0 }, () => {
  const dir = path.join(tmpRoot, 'readonly');
  fs.mkdirSync(dir);
  fs.chmodSync(dir, 0o555);
  try {
    assert.throws(() => openDb(path.join(dir, 'reading.db')), /DATA_DIR/);
  } finally {
    fs.chmodSync(dir, 0o755);
  }
});

test('스포일러 표시: 컬럼 기본값은 0(모두 펼침)이고, 시드는 소피의 세계에만 켠다', () => {
  const db = openDb(':memory:');
  migrate(db);
  seedIfEmpty(db, new Date('2027-01-10T03:00:00.000Z'));
  assert.deepEqual(
    all<{ title: string; spoiler_guard: number }>(db, 'SELECT title, spoiler_guard FROM books ORDER BY id'),
    [{ title: '자유론', spoiler_guard: 0 }, { title: '소피의 세계', spoiler_guard: 1 }],
  );
  assert.equal(one<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM threads WHERE has_spoiler = 1')?.n, 0);
});

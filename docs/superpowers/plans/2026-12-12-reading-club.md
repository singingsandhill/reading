# 훕라 리딩클럽 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `https://datedate.site/reading/`에서 도는 철학 고전 리딩클럽 웹앱(책 중심 진도·문장·토론)과 Docker/Nginx 배포 파일을 만들고, 타입 체크·빌드·API 시나리오·브라우저·Docker로 검증한다.

**Architecture:** Hono 한 프로세스가 `/reading/api/*`, 빌드된 SPA, SPA 폴백을 서빙하고 저장소는 `node:sqlite`(WAL)다. 서버는 `tsc`로 `dist/`에 컴파일하고, 개발·테스트는 Node의 타입 제거 실행을 쓴다. 서버·웹이 `shared/`의 타입과 상수를 공유한다.

**Tech Stack:** Node 22(`node:sqlite`, `node:test`), Hono 5 + `@hono/node-server` 2, TypeScript 7, React 19 + React Router 7, Vite 8 + `@tailwindcss/vite`(Tailwind 4), Pretendard + Hahmlet(자체 호스팅), Docker/Compose/Nginx.

**Spec:** `docs/superpowers/specs/2026-12-12-reading-club-design.md` (이하 "설계 문서"). API 계약은 §7, 시드 원문은 §13.

## Global Constraints

- Node `>=22.13`(`node:sqlite` 플래그 없이). 로컬 22.23.3, Docker `node:22-alpine`(22.24.0 확인). 서버에서 `DatabaseSync`, `PRAGMA journal_mode = WAL;`, `PRAGMA foreign_keys = ON;`.
- `PORT=8080`, `BASE_PATH=/reading`: Hono `app.basePath(BASE_PATH)`, Vite `base: '/reading/'`, 라우터 `basename="/reading"`.
- 세션 쿠키 `rc_session`, `Path=/reading/; HttpOnly; SameSite=Lax`, `NODE_ENV=production`이면 `Secure`. LocalStorage 키는 `rc_` 접두사.
- 사용자 입력은 순수 텍스트로만 렌더링(`dangerouslySetInnerHTML` 금지). `index.html`에 `<meta name="robots" content="noindex, nofollow">`.
- `POST /reading/api/auth/login`: `X-Real-IP`/`X-Forwarded-For` 기준 분당 15회 메모리 제한.
- 이메일은 `trim().toLowerCase()`. 별칭 1~20자. **공개 API 응답에 다른 사용자의 `email`을 넣지 않는다.** 로그인 상태가 아니어도 읽기 가능, 글 작성·좋아요는 로그인 필요.
- 토론 태그는 `#책토론`, `#질문·발제`, `#읽다막힌부분`만.
- Docker: `NODE_OPTIONS="--max-old-space-size=192"`, `mem_limit: 256m`, 외부 네트워크 `calendar_default`, `expose: ["8080"]`, 호스트 포트 없음, `./data:/data`. Nginx는 URL rewrite 없음.
- 런타임 의존성은 `hono`, `@hono/node-server`뿐. 나머지는 devDependencies.
- 지울 수 있는 TypeScript 문법만 쓴다(`enum`, `namespace`, 생성자 매개변수 프로퍼티 금지). 상대 경로 import는 `.ts` 확장자, 타입은 `import type`.
- **커밋하지 않는다**(사용자가 요청할 때만). 각 작업의 끝은 "체크포인트"(해당 테스트 통과 + `npm run typecheck` 깨끗)로 대신한다.
- 라이브러리 메이저가 기억보다 새롭다(Hono 5, Vite 8, TS 7). API는 `node_modules`의 타입 정의와 실제 실행으로 확인한다. 최신판이 안 맞으면 직전 메이저로 고정하고 이유를 최종 보고에 적는다.
- 화면 문구는 한국어, 사용자 입장의 평이한 말. 버튼은 동작 그대로("저장"), 오류는 무엇이 잘못됐고 어떻게 고치는지.

**공통 명령:** 단일 테스트 파일 `npm run test:file -- <path>` / 전체 `npm test` / `npm run typecheck`. 응답 코드: 생성 201, 그 외 성공 200, 삭제는 `{ ok: true }`.

## Review Focus

1. 휴대폰 키보드가 첫 글자를 대문자로 바꾸거나 앞뒤 공백을 붙인 이메일(` Jisu@Gmail.COM `)이 같은 계정으로 로그인돼야 한다. → Task 7
2. 한글 조합 방식(NFC/NFD)·전각 문자·공백만 다른 별칭이 중복 검사를 빠져나가거나 20자 계산이 어긋나면 사칭과 표시 깨짐이 생긴다. → Task 4, 7
3. 숫자가 아니거나 없는 ID, 범위 밖 장 번호, 쓰레기 `before`/`limit`는 500이 아니라 404/400이어야 한다. → Task 4, 8~11
4. 만료되거나 깨진 세션 쿠키는 `/auth/me`에서 200 `{ user: null }`, 쓰기에서 401 `login_required`로 처리되고 화면은 로그인 창으로 돌아와야 한다. → Task 7, 17
5. 긴 URL·붙여 쓴 긴 문자열·Windows 줄바꿈(CRLF)·보이지 않는 문자가 섞인 붙여넣기가 저장 때 변형되거나 모바일 레이아웃을 깨뜨리면 안 된다. → Task 4, 22

## File Structure

| 경로 | 책임 |
|---|---|
| `shared/constants.ts`, `api-types.ts`, `progress.ts` | 글자 수 제한·태그·표시 이름, 서버·웹 공용 요청/응답 타입, `percentOf` (환경 중립, DOM/Node 타입 없음) |
| `server/config.ts` | 환경변수 → `Config` |
| `server/db.ts`, `schema.ts` | DB 열기·PRAGMA·트랜잭션·질의 헬퍼, 마이그레이션 |
| `server/seed.ts` | 최초 기동 시 시드 |
| `server/errors.ts`, `validate.ts`, `time.ts` | `ApiError`, 입력 정리·검증, KST 날짜 |
| `server/rate-limit.ts` | 고정 창 제한기, `clientIp` |
| `server/guards.ts` | 보안 헤더, no-store, JSON 전용, 본문 제한, 에러 핸들러 |
| `server/auth.ts`, `queries.ts` | 세션·로그인·관리자 부트스트랩·권한 미들웨어, 공유 질의 |
| `server/routes/{auth,users,books,progress,quotes,threads,admin-books,admin-members}.ts` | 엔드포인트 |
| `server/static.ts`, `app.ts`, `index.ts` | SPA 서빙, `createApp` 조립, 기동·종료 |
| `server/testing.ts` | 테스트 하니스(`makeApp`, `TestClient`) |
| `scripts/smoke.mjs` | 빌드한 서버 시나리오 검증 |
| `web/src/lib/*` | 순수 함수(테스트 대상) |
| `web/src/{api.ts,hooks.ts,auth.tsx}`, `components/`, `pages/` | API 클라이언트, 데이터 훅, 인증 컨텍스트, UI |
| `Dockerfile`, `compose.yaml`, `.env.example`, `.dockerignore`, `deploy/nginx-reading.conf`, `README.md` | 배포·안내 |

---

### Task 1: 툴체인, 설정, 공유 상수·타입

**Files:**
- Create: `package.json`, `tsconfig.json`, `shared/tsconfig.json`, `server/tsconfig.json`, `server/tsconfig.build.json`, `web/tsconfig.json`, `web/src/vite-env.d.ts`, `shared/constants.ts`, `shared/progress.ts`, `shared/api-types.ts`, `shared/constants.test.ts`, `server/config.ts`, `server/config.test.ts`
- Modify: `.gitignore` (추가: `/dist`, `/web/dist`, `/data`, `*.db`, `*.db-shm`, `*.db-wal`)

**Interfaces:**
- Produces `shared/constants.ts`:
```ts
export const LIMITS = {
  nickname: { min: 1, max: 20 }, email: { max: 254 }, quoteText: { min: 1, max: 1000 }, quotePage: { max: 20 },
  quoteThought: { max: 300 }, pageNote: { max: 50 }, threadTitle: { min: 1, max: 100 }, threadBody: { min: 1, max: 3000 },
  commentBody: { min: 1, max: 1000 }, bookTitle: { min: 1, max: 100 }, bookAuthor: { min: 1, max: 100 },
  meetingText: { max: 200 }, meetingPlace: { max: 200 }, url: { max: 500 }, chapterTitle: { min: 1, max: 100 },
  chapterPart: { max: 30 }, chapterCount: { max: 200 }, adminKey: { max: 200 },
} as const;
export const THREAD_TAGS = ['discussion', 'question', 'stuck'] as const;
export type ThreadTag = (typeof THREAD_TAGS)[number];
export const THREAD_TAG_LABELS: Record<ThreadTag, string> = { discussion: '#책토론', question: '#질문·발제', stuck: '#읽다막힌부분' };
export const EXCERPT_LENGTH = 120;
```
- Produces `shared/progress.ts`: `export function percentOf(chapterNo: number, total: number): number` (`total <= 0`이면 0, 아니면 `Math.round(chapterNo / total * 100)`).
- Produces `shared/api-types.ts` (서버·웹 계약, 이름을 바꾸지 않는다):
```ts
import type { ThreadTag } from './constants.ts';
export type Role = 'member' | 'admin';
export interface ApiErrorBody { error: { code: string; message: string } }
export interface MeUser { id: number; email: string; nickname: string | null; role: Role }
export interface AuthState { user: MeUser | null; needsNickname: boolean }
export interface Chapter { chapterNo: number; title: string; part: string | null }
export interface BookSummary { id: number; title: string; author: string; meetingText: string; meetingDate: string | null; meetingPlace: string; sortOrder: number; chapterCount: number; participantCount: number; quoteCount: number; threadCount: number; myChapterNo: number | null; myPercent: number | null }
export interface BooksResponse { books: BookSummary[]; nextMeetingBookId: number | null; signupFormUrl: string }
export interface MyProgress { chapterNo: number; pageNote: string | null; updatedAt: string }
export interface BookDetail extends Omit<BookSummary, 'myChapterNo' | 'myPercent'> { yes24Url: string | null; youtubeUrl: string | null; chapters: Chapter[]; myProgress: MyProgress | null }
export interface ProgressEntry { nickname: string; chapterNo: number; chapterTitle: string | null; percent: number; pageNote: string | null; updatedAt: string; isMe: boolean }
export interface LikeState { likeCount: number; likedByMe: boolean }
export interface QuoteItem extends LikeState { id: number; nickname: string; isStaff: boolean; isMine: boolean; chapterNo: number | null; page: string | null; text: string; thought: string | null; createdAt: string }
export interface Page<T> { items: T[]; nextBefore: number | null }
export interface ThreadListItem extends LikeState { id: number; nickname: string; isStaff: boolean; isMine: boolean; tag: ThreadTag; title: string; excerpt: string; chapterNo: number | null; isPinned: boolean; createdAt: string; commentCount: number }
export interface CommentItem { id: number; nickname: string; isStaff: boolean; isMine: boolean; body: string; createdAt: string }
export interface ThreadDetail extends Omit<ThreadListItem, 'excerpt'> { bookId: number; body: string; comments: CommentItem[] }
export interface NewQuote { text: string; chapterNo?: number | null; page?: string | null; thought?: string | null }
export interface NewThread { tag: ThreadTag; title: string; body: string; chapterNo?: number | null }
export interface ActivityBook { book: { id: number; title: string }; progress: ProgressEntry | null; quotes: QuoteItem[]; threads: ThreadListItem[]; comments: { id: number; threadId: number; threadTitle: string; body: string; createdAt: string }[] }
export interface ActivityResponse { books: ActivityBook[] }
export interface AdminMember { id: number; email: string; nickname: string | null; role: Role; createdAt: string; lastLoginAt: string | null; isEnvAdmin: boolean }
export interface PendingAdmin { id: number; email: string; createdAt: string; isEnvAdmin: boolean }
export interface AdminMembersResponse { members: AdminMember[]; pendingAdmins: PendingAdmin[] }
export interface AdminBookInput { title: string; author: string; meetingText: string; meetingDate: string | null; meetingPlace: string; yes24Url: string | null; youtubeUrl: string | null; sortOrder: number; chapters: { title: string; part: string | null }[] }
```
- Produces `server/config.ts`:
```ts
export interface Config { nodeEnv: string; isProduction: boolean; port: number; host: string; basePath: string /* '' 또는 '/reading', 끝 슬래시 없음 */;
  dataDir: string; dbPath: string; webDist: string; adminEmails: ReadonlySet<string>; adminLoginKey: string | null; sessionDays: number; signupFormUrl: string }
export function loadConfig(env?: Record<string, string | undefined>): Config;   // 기본 process.env
export function normalizeBasePath(input: string | undefined): string;           // undefined → '/reading'
```

- [ ] **Step 1: 의존성 설치.** `package.json`: `"type": "module"`, `"private": true`, `"engines": { "node": ">=22.13" }`, scripts: `dev:server`(`node --env-file-if-exists=.env --disable-warning=ExperimentalWarning --watch server/index.ts`), `dev:web`(`vite web`), `build`(`npm run build:web && npm run build:server`), `build:web`(`vite build web`), `build:server`(`tsc -p server/tsconfig.build.json`), `start`(`node --disable-warning=ExperimentalWarning dist/server/index.js`), `typecheck`(`tsc --noEmit -p shared && tsc --noEmit -p server && tsc --noEmit -p web`), `test`(`node --test --disable-warning=ExperimentalWarning "server/**/*.test.ts" "shared/**/*.test.ts" "web/src/**/*.test.ts"`), `test:file`(`node --test --disable-warning=ExperimentalWarning`), `smoke`(`node scripts/smoke.mjs`). dependencies: `hono`, `@hono/node-server`. devDependencies: `typescript`, `@types/node`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `react`, `react-dom`, `react-router-dom`, `@types/react`, `@types/react-dom`, `pretendard`, `@fontsource-variable/hahmlet`. `npm install` 후 설치된 메이저와 peer 경고 여부를 기록한다.
- [ ] **Step 2: tsconfig 작성.** 루트 `tsconfig.json`은 `files: []`와 공통 옵션만(`target ES2023`, `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `verbatimModuleSyntax`, `isolatedModules`, `erasableSyntaxOnly`, `allowImportingTsExtensions`, `rewriteRelativeImportExtensions`, `skipLibCheck`). `server/tsconfig.json`: `module/moduleResolution NodeNext`, `lib ES2023`, `types ["node"]`, `noEmit`, include `./**/*.ts` + `../shared/**/*.ts`. `server/tsconfig.build.json`: 위를 확장, `noEmit false`, `rootDir ".."`, `outDir "../dist"`, 테스트·`testing.ts` 제외(결과 `dist/server/index.js`, `dist/shared/*.js`). `shared/tsconfig.json`: `lib ES2023`, `types []`, `*.test.ts` 제외. `web/tsconfig.json`: `module ESNext`, `moduleResolution Bundler`, `lib [ES2023, DOM, DOM.Iterable]`, `jsx react-jsx`, `types ["vite/client", "node"]`, include `./src`, `./vite.config.ts`, `../shared/**/*.ts`(테스트 제외). `web/src/vite-env.d.ts`에 `/// <reference types="vite/client" />`.
- [ ] **Step 3: 실패하는 테스트를 쓴다.**
```ts
// shared/constants.test.ts
test('THREAD_TAG_LABELS가 세 태그의 표시 이름을 정확히 가진다', () => {
  assert.deepEqual(THREAD_TAGS.map((t) => THREAD_TAG_LABELS[t]), ['#책토론', '#질문·발제', '#읽다막힌부분']);
});
test('percentOf', () => { assert.equal(percentOf(3, 5), 60); assert.equal(percentOf(15, 35), 43); assert.equal(percentOf(0, 5), 0); assert.equal(percentOf(1, 0), 0); assert.equal(percentOf(35, 35), 100); });
// server/config.test.ts
test('기본값', () => { const c = loadConfig({}); assert.equal(c.port, 8080); assert.equal(c.host, '0.0.0.0'); assert.equal(c.basePath, '/reading');
  assert.equal(c.sessionDays, 60); assert.equal(c.isProduction, false); assert.equal(c.adminLoginKey, null); assert.equal(c.signupFormUrl, 'https://forms.gle/2vp2rajPZM7z6Juh9'); });
test('ADMIN_EMAILS는 쉼표로 나누고 공백 제거·소문자·빈 항목 무시', () => assert.deepEqual([...loadConfig({ ADMIN_EMAILS: ' Admin1@Example.com, ,admin2@example.com,' }).adminEmails], ['admin1@example.com', 'admin2@example.com']));
test('normalizeBasePath', () => { for (const [i, o] of [['/reading/', '/reading'], ['reading', '/reading'], ['', ''], ['/', ''], ['/a/b/', '/a/b']] as const) assert.equal(normalizeBasePath(i), o); assert.equal(normalizeBasePath(undefined), '/reading'); });
test('NODE_ENV=production이면 isProduction', () => assert.equal(loadConfig({ NODE_ENV: 'production' }).isProduction, true));
test('잘못된 PORT/SESSION_DAYS는 예외', () => { for (const p of ['abc', '0', '70000']) assert.throws(() => loadConfig({ PORT: p })); assert.throws(() => loadConfig({ SESSION_DAYS: '0' })); });
test('dbPath는 DATA_DIR/reading.db, ADMIN_LOGIN_KEY는 공백 제거 후 빈 값이면 null', () => { const c = loadConfig({ DATA_DIR: '/data', ADMIN_LOGIN_KEY: '  ' }); assert.equal(c.dbPath, '/data/reading.db'); assert.equal(c.adminLoginKey, null); });
```
- [ ] **Step 4: 실행해 실패를 확인.** `npm run test:file -- shared/constants.test.ts server/config.test.ts` → 모듈이 없어서 FAIL. 이 단계에서 타입 제거 실행·`.ts` import가 Node 22.23에서 실제로 되는지도 확인된다.
- [ ] **Step 5: 구현.** 위 Interfaces 그대로. `loadConfig`: `DATA_DIR` 기본 `./data`(절대 경로로 변환), `WEB_DIST` 기본 `./web/dist`(절대 경로), `SIGNUP_FORM_URL` 기본값은 위 링크, `HOST` 기본 `0.0.0.0`.
- [ ] **Step 6: 체크포인트.** 두 테스트 파일 PASS, `npm run typecheck` 오류 없음(TS 7이 `rewriteRelativeImportExtensions`·`erasableSyntaxOnly`를 거부하면 거부하지 않는 가장 가까운 버전으로 고정하고 기록).

---

### Task 2: DB 계층과 스키마

**Files:**
- Create: `server/db.ts`, `server/schema.ts`, `server/db.test.ts`

**Interfaces:**
- Produces:
```ts
// schema.ts
export const SCHEMA_VERSION: number;           // 1
export function migrate(db: Db): void;         // PRAGMA user_version 기준, 멱등
// db.ts
export type Db = import('node:sqlite').DatabaseSync;
export function openDb(file: string): Db;      // ':memory:' 허용. 부모 폴더 생성, 쓰기 불가면 DATA_DIR 안내가 담긴 Error, PRAGMA(foreign_keys ON, busy_timeout 5000, 파일이면 journal_mode WAL + synchronous NORMAL), migrate 실행
export function transaction<T>(db: Db, fn: () => T): T;   // BEGIN IMMEDIATE → COMMIT, 예외면 ROLLBACK 후 다시 던짐
export function one<T>(db: Db, sql: string, ...params: SQLInputValue[]): T | undefined;
export function all<T>(db: Db, sql: string, ...params: SQLInputValue[]): T[];
export function run(db: Db, sql: string, ...params: SQLInputValue[]): { changes: number; lastInsertRowid: number };
export function isUniqueViolation(err: unknown): boolean;  // 메시지에 'UNIQUE constraint failed'
```
- 테이블은 설계 문서 §6 그대로(`users.nickname_key UNIQUE`, `threads.tag CHECK`, `chapters` PK `(book_id, chapter_no)`, 모든 FK는 §6의 ON DELETE 규칙).

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
test('메모리 DB에 11개 테이블이 모두 있다', () => { /* sqlite_master에 users, admin_emails, sessions, books, chapters, progress, quotes, threads, comments, quote_likes, thread_likes */ });
test('foreign_keys가 켜져 있다', () => assert.equal(one<{ foreign_keys: number }>(db, 'PRAGMA foreign_keys')?.foreign_keys, 1));
test('파일 DB는 WAL', () => assert.equal(one<{ journal_mode: string }>(fileDb, 'PRAGMA journal_mode')?.journal_mode, 'wal'));
test('migrate는 멱등이고 user_version = SCHEMA_VERSION', () => { migrate(db); migrate(db); assert.equal(one<{ user_version: number }>(db, 'PRAGMA user_version')?.user_version, SCHEMA_VERSION); });
test('없는 사용자의 progress 삽입은 FK 위반으로 던진다', () => assert.throws(() => run(db, "INSERT INTO progress(user_id, book_id, chapter_no, updated_at) VALUES (999, 999, 0, 'x')")));
test('email·nickname_key 유일성은 isUniqueViolation으로 식별된다', () => { /* 같은 email 두 번 → throws, isUniqueViolation(err) === true */ });
test("threads.tag CHECK는 'chat'을 거부한다", () => { /* throws */ });
test('transaction: 성공하면 반환값, 예외면 롤백', () => { /* 삽입 후 throw → count 0; 정상 → 값 반환 */ });
test('openDb는 없는 부모 폴더를 만든다', () => { /* os.tmpdir() 아래 중첩 경로 */ });
test('쓰기 불가 폴더면 DATA_DIR 안내가 있는 오류', { skip: process.getuid?.() === 0 }, () => { /* chmod 0o555 폴더 → assert.throws(() => openDb(path), /DATA_DIR/) */ });
```
- [ ] **Step 2: 실행해 실패 확인.** `npm run test:file -- server/db.test.ts` → FAIL.
- [ ] **Step 3: 구현.** 시각 컬럼은 TEXT(ISO), 기본값 `strftime('%Y-%m-%dT%H:%M:%fZ','now')`(앱은 항상 주입한 시계 값을 명시해 넣는다). 인덱스: `sessions(user_id)`, `progress(book_id)`, `quotes(book_id, id DESC)`, `threads(book_id, is_pinned DESC, id DESC)`, `comments(thread_id, id)`.
- [ ] **Step 4: 체크포인트.** 테스트 PASS, `npm run typecheck`.

---

### Task 3: 시드 데이터

**Files:**
- Create: `server/seed.ts`, `server/seed.test.ts`

**Interfaces:**
- Consumes: `Db`, `transaction`, `run`, `one` (Task 2).
- Produces: `export function seedIfEmpty(db: Db, now?: Date): boolean` — `books`가 비어 있을 때만 한 트랜잭션으로 설계 문서 §13을 적재하고 `true`, 아니면 `false`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 기대값은 설계 문서 §13의 문자열을 **테스트에 그대로 적는다**(구현 상수를 import하지 않는다).
```ts
test('빈 DB에 책 2권: sort_order 순서와 메타', () => {
  /* [0]: title '자유론', author '존 스튜어트 밀 (박문재 역 / 현대지성)', meeting_text '2027-01-16(토) 10:00 ~ 12:00', meeting_date '2027-01-16',
     meeting_place '서초구 효령로60길 23-11 서전빌딩 1층 (모임비 없음)', yes24_url 'https://www.yes24.com/product/goods/61158900', youtube_url 'https://youtu.be/qWIT6dlHrys'
     [1]: title '소피의 세계', author '요슈타인 가아더 (장영은 역 / 현암사)', meeting_text '2027-02-13(토) 1~2부 / 3월 중 3부 (설 연휴 2/6~2/9 집중 독서 구간)', meeting_date '2027-02-13',
     meeting_place '서초구 효령로60길 23-11 서전빌딩 1층', yes24_url 'https://www.yes24.com/product/goods/23670224', youtube_url 'https://www.youtube.com/watch?v=stC_Y3WF5Pc' */ });
test('자유론 목차 5장은 원문 그대로, 묶음 없음', () => assert.deepEqual(titles(1), ['제1장 서론', '제2장 사상과 토론의 자유', '제3장 인류의 복리를 위해 필수적인 개성', '제4장 사회가 개인에 대해 가지는 권한의 한계', '제5장 적용']));
test('소피의 세계 목차 35장: 1부 14 / 2부 10 / 3부 11, 제목은 Yes24 목차', () => {
  /* length 35; [0] '제1장 에덴동산' part '1부'; [13] '제14장 두 문화권' '1부'; [14] '제15장 중세' '2부'; [23] '제24장 계몽주의' '2부';
     [24] '제25장 칸트' '3부'; [34] '제35장 빅뱅' '3부'; 가운데 '제2장 마술사의 모자', '제13장 우편엽서', '제32장 우리들의 시대', '제33장 가든파티', '제34장 대위법' */ });
test('고정 발제 2개: question 태그, is_pinned 1, author_id NULL', () => {
  /* book1: title '"내 생각이 틀렸다고 확신하는 사람들 앞에서도, 나는 말할 자유가 있을까?"', body '틀린 의견도 보호해야 한다는 밀의 논증에 대해 어떻게 생각하시나요?'
     book2: title '"너는 누구니?", "세계는 어디에서 생겨났을까?"', body '소피가 받은 첫 편지의 질문에 여러분이라면 어떻게 답하시겠어요?' */ });
test('두 번째 호출은 false이고 개수가 변하지 않는다', () => { assert.equal(seedIfEmpty(db), true); assert.equal(seedIfEmpty(db), false); /* books 2, threads 2 */ });
test('이미 책이 있으면 시드하지 않는다', () => { /* 책 1권 직접 삽입 → false, threads 0 */ });
```
- [ ] **Step 2: 실행해 실패 확인** → FAIL.
- [ ] **Step 3: 구현.** 소피의 세계 제목은 `제{N}장 {이름}` 형식으로 저장하고 `part`는 `1부`/`2부`/`3부`. 시드 시각은 `now`(기본 `new Date()`).
- [ ] **Step 4: 체크포인트.** 테스트 PASS, typecheck.

---

### Task 4: 오류, 입력 검증, 시간 도우미

**Files:**
- Create: `server/errors.ts`, `server/validate.ts`, `server/time.ts`, `server/validate.test.ts`, `server/time.test.ts`

**Interfaces:**
- Produces:
```ts
// errors.ts
export class ApiError extends Error { status: number; code: string; headers: Record<string, string>; constructor(status: number, code: string, message: string, headers?: Record<string, string>) }
export const E: {
  validation(message: string): ApiError;            // 400 validation
  invalidEmail(): ApiError;                         // 400 invalid_email
  invalidJson(): ApiError;                          // 400 invalid_json
  loginRequired(): ApiError;                        // 401 login_required
  nicknameRequired(): ApiError;                     // 403 nickname_required
  forbidden(message?: string): ApiError;            // 403 forbidden
  notFound(message: string): ApiError;              // 404 not_found
  conflict(code: string, message: string): ApiError; // 409
  tooMany(retryAfterSec: number): ApiError;         // 429 rate_limited + Retry-After
};
export function toErrorBody(e: ApiError): ApiErrorBody;
// validate.ts  (모두 실패 시 ApiError 400 validation, 메시지는 한국어이며 항목 이름 포함)
export function parseEmail(v: unknown): string;                                   // trim+lowercase, 정규식 ^[^\s@]+@[^\s@]+\.[^\s@]+$, ≤254, 아니면 invalid_email
export function cleanLine(v: unknown, label: string, o: { min?: number; max: number }): string;   // NFC, 제어·제로폭·방향 문자 제거, 공백 연속은 한 칸, trim, 글자 수는 grapheme 기준
export function cleanText(v: unknown, label: string, o: { min?: number; max: number }): string;   // 여러 줄: CRLF→LF, 탭·개행 외 제어·제로폭 제거, 3줄 이상 빈 줄은 2줄로, trim, grapheme 기준
export function optionalLine(v: unknown, label: string, max: number): string | null;            // 없음/''/null → null
export function optionalText(v: unknown, label: string, max: number): string | null;
export function nicknameKey(nickname: string): string;                            // NFKC → 소문자 → 모든 공백 제거
export function parseNickname(v: unknown): { nickname: string; key: string };    // cleanLine 1~20 + key
export function parseId(v: string | undefined): number | null;                    // 양의 안전 정수 문자열만
export function parseIntegerField(v: unknown, label: string, o: { min: number; max: number }): number;  // JSON 정수만(문자열·소수 거부)
export function optionalChapterNo(v: unknown, chapterCount: number): number | null;  // undefined/null → null, 아니면 1..chapterCount 정수
export function parseHttpUrl(v: unknown, label: string): string | null;          // 없음/'' → null, http(s)만, 계정정보 포함 거부, ≤500
export function parseMeetingDate(v: unknown): string | null;                      // null/'' → null, 실제 달력에 있는 YYYY-MM-DD
export function parsePaging(q: Record<string, string | undefined>): { limit: number; before: number | null };  // limit 기본 100·최대 200(쓰레기는 기본값), before 쓰레기는 400
export async function readJsonObject(c: { req: { json(): Promise<unknown> } }): Promise<Record<string, unknown>>;  // 파싱 실패·객체 아님 → invalidJson
// time.ts
export type Clock = () => Date;
export function toIso(d: Date): string;          // d.toISOString()
export function kstDate(d: Date): string;        // 'YYYY-MM-DD' (Asia/Seoul)
export function addDays(d: Date, days: number): Date;
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
test('parseEmail은 공백·대소문자를 정규화한다 [RF1]', () => assert.equal(parseEmail(' Jisu@Gmail.COM '), 'jisu@gmail.com'));
test('parseEmail은 잘못된 값을 invalid_email로 거부', () => { for (const bad of ['', 'a', 'a@b', 'a b@c.com', '@c.com', 'x'.repeat(250) + '@a.co', 5, null]) assert.throws(() => parseEmail(bad), (e: any) => e.code === 'invalid_email' && e.status === 400); });
test('cleanLine은 NFD 한글을 NFC로 바꾸고 길이를 글자(grapheme) 단위로 센다 [RF2]', () => {
  const nfd = '한글'.normalize('NFD'); assert.equal(cleanLine(nfd, '별칭', { min: 1, max: 2 }), '한글');
  assert.equal(cleanLine('👨‍👩‍👧', '별칭', { min: 1, max: 1 }), '👨‍👩‍👧'); });
test('cleanLine은 제로폭·방향 제어 문자를 지우고 공백을 정리한다 [RF5]', () => assert.equal(cleanLine('  a‮b​c \t d ', '제목', { max: 20 }), 'abc d'));
test('cleanLine은 비었거나 길면 400이고 메시지에 항목 이름이 있다', () => { assert.throws(() => cleanLine('   ', '별칭', { min: 1, max: 20 }), /별칭/); assert.throws(() => cleanLine('가'.repeat(21), '별칭', { min: 1, max: 20 }), /20/); });
test('cleanText는 CRLF를 LF로, 빈 줄 3개 이상을 2개로, 제어 문자는 제거 [RF5]', () => assert.equal(cleanText('a\r\nb\u0007\n\n\n\nc', '본문', { max: 100 }), 'a\nb\n\nc'));
test('cleanText는 긴 URL 한 줄을 그대로 보존 [RF5]', () => { const u = 'https://example.com/' + 'a'.repeat(300); assert.equal(cleanText(u, '본문', { max: 1000 }), u); });
test('nicknameKey는 전각·대소문자·공백 차이를 같은 키로 [RF2]', () => { assert.equal(nicknameKey('Ｊｉｓｕ'), 'jisu'); assert.equal(nicknameKey('j i s u'), 'jisu'); assert.equal(nicknameKey('홍 길동'), nicknameKey('홍길동')); assert.equal(nicknameKey('한글'.normalize('NFD')), nicknameKey('한글')); });
test('parseId [RF3]', () => { assert.equal(parseId('12'), 12); for (const bad of ['abc', '0', '-1', '1.5', '', undefined, '99999999999999999999', '1e3', ' 3']) assert.equal(parseId(bad as string | undefined), null); });
test('parseIntegerField는 정수만 받는다 [RF3]', () => { assert.equal(parseIntegerField(3, '장', { min: 0, max: 5 }), 3); for (const bad of ['3', 1.5, -1, 6, null, NaN]) assert.throws(() => parseIntegerField(bad, '장', { min: 0, max: 5 })); });
test('optionalChapterNo [RF3]', () => { assert.equal(optionalChapterNo(undefined, 5), null); assert.equal(optionalChapterNo(null, 5), null); assert.equal(optionalChapterNo(5, 5), 5); assert.throws(() => optionalChapterNo(6, 5)); assert.throws(() => optionalChapterNo(0, 5)); });
test('parseHttpUrl은 http(s)만 허용', () => { assert.equal(parseHttpUrl('https://www.yes24.com/product/goods/61158900', 'Yes24 링크'), 'https://www.yes24.com/product/goods/61158900'); assert.equal(parseHttpUrl('', 'x'), null); for (const bad of ['javascript:alert(1)', 'ftp://x.y', '//evil.com', 'https://u:p@x.y', 'not a url', 'https://x.y/' + 'a'.repeat(500)]) assert.throws(() => parseHttpUrl(bad, 'x')); });
test('parseMeetingDate', () => { assert.equal(parseMeetingDate('2027-01-16'), '2027-01-16'); assert.equal(parseMeetingDate(''), null); for (const bad of ['2027-13-40', '2027-02-30', '27-1-1', 'abc']) assert.throws(() => parseMeetingDate(bad)); });
test('parsePaging [RF3]', () => { assert.deepEqual(parsePaging({}), { limit: 100, before: null }); assert.equal(parsePaging({ limit: '500' }).limit, 200); assert.equal(parsePaging({ limit: '-5' }).limit, 100); assert.equal(parsePaging({ limit: 'abc' }).limit, 100); assert.equal(parsePaging({ before: '7' }).before, 7); assert.throws(() => parsePaging({ before: 'zzz' }), (e: any) => e.status === 400); });
// time.test.ts
test('kstDate 경계', () => { assert.equal(kstDate(new Date('2027-01-15T14:59:59Z')), '2027-01-15'); assert.equal(kstDate(new Date('2027-01-15T15:00:00Z')), '2027-01-16'); });
test('addDays', () => assert.equal(toIso(addDays(new Date('2027-01-01T00:00:00Z'), 61)), '2027-03-03T00:00:00.000Z'));
```
- [ ] **Step 2: 실행해 실패 확인.** `npm run test:file -- server/validate.test.ts server/time.test.ts` → FAIL.
- [ ] **Step 3: 구현.** grapheme 개수는 `Intl.Segmenter(undefined, { granularity: 'grapheme' })` 하나를 재사용. 제거 대상 문자 클래스: `[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏  ‪-‮⁠-⁩﻿]` (`cleanText`는 `\n`·`\t` 유지). `ApiError`는 생성자 매개변수 프로퍼티를 쓰지 않고 필드를 직접 선언한다.
- [ ] **Step 4: 체크포인트.** PASS, typecheck.

---

### Task 5: 로그인 속도 제한기와 클라이언트 IP

**Files:**
- Create: `server/rate-limit.ts`, `server/rate-limit.test.ts`

**Interfaces:**
- Produces:
```ts
export interface RateLimiter { hit(key: string): { allowed: boolean; remaining: number; retryAfterSec: number }; sweep(): void; size(): number }
export function createRateLimiter(o: { limit: number; windowMs: number; now?: () => number; maxKeys?: number }): RateLimiter;   // 고정 창, maxKeys 기본 10_000(넘으면 만료분 정리 후 가장 오래된 키 제거)
export const LOGIN_RATE: { limit: 15; windowMs: 60_000 };
export function clientIp(headers: { get(name: string): string | null }, socketAddress?: string): string;   // x-real-ip → x-forwarded-for 첫 값 → 소켓 → 'unknown'
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
test('15번은 허용, 16번째는 거부하고 retryAfterSec이 1~60', () => { /* 가짜 시계 고정, hit 15회 allowed, 16회째 allowed false, 1 <= retryAfterSec <= 60 */ });
test('창이 지나면 다시 허용', () => { /* now += 60_001 → allowed true, remaining 14 */ });
test('키별로 독립', () => { /* a 소진 후 b 허용 */ });
test('sweep은 만료 키를 지운다', () => { /* size 3 → 시간 경과 → sweep → 0 */ });
test('maxKeys를 넘으면 가장 오래된 키를 밀어낸다', () => { /* maxKeys 3, 키 4개 → size() <= 3 */ });
test('clientIp 우선순위와 정리', () => {
  /* x-real-ip '1.2.3.4' 우선; 없으면 x-forwarded-for ' 5.6.7.8 , 9.9.9.9' → '5.6.7.8'; 둘 다 없으면 소켓 '::ffff:10.0.0.1' → '10.0.0.1'; 전부 없으면 'unknown'; 64자 초과 값은 잘라낸다 */ });
```
- [ ] **Step 2: 실행해 실패 확인** → FAIL.
- [ ] **Step 3: 구현** (`Map` 삽입 순서를 이용한 정리, 타이머는 만들지 않는다 — 주기 정리는 Task 14의 기동 코드가 `sweep()`을 호출).
- [ ] **Step 4: 체크포인트.** PASS, typecheck.

---

### Task 6: 앱 껍데기와 테스트 하니스

**Files:**
- Create: `server/guards.ts`, `server/app.ts`, `server/testing.ts`, `server/app.test.ts`

**Interfaces:**
- Consumes: `Config`(Task 1), `Db`·`openDb`(Task 2), `ApiError`·`E`·`toErrorBody`(Task 4), `Clock`(Task 4), `RateLimiter`·`createRateLimiter`·`LOGIN_RATE`(Task 5).
- Produces:
```ts
// guards.ts  — Hono 미들웨어/핸들러
export function securityHeaders(config: Config): MiddlewareHandler;   // CSP(default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'), X-Content-Type-Options nosniff, Referrer-Policy strict-origin-when-cross-origin, X-Robots-Tag 'noindex, nofollow', X-Frame-Options DENY
export const noStore: MiddlewareHandler;                                // Cache-Control: no-store
export const jsonOnly: MiddlewareHandler;                               // POST/PUT/PATCH에 본문이 있는데 content-type이 application/json이 아니면 415 unsupported_media_type
export const payloadLimit: MiddlewareHandler;                           // 64KB 초과 → 413 payload_too_large
export function errorHandler(err: Error, c: Context): Response;       // ApiError → { error:{code,message} }(+headers), 그 외 500 { error:{code:'internal', message:'서버에 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요'} } (스택 비노출)
// app.ts
export interface AppDeps { db: Db; config: Config; clock: Clock; loginLimiter: RateLimiter; accessLog?: boolean }
export type AppEnv = { Variables: { user: SessionUser | null } };       // SessionUser는 Task 7의 auth.ts, 이 작업에서는 타입만 임시 선언해 두고 Task 7에서 이동
export function createApp(deps: Pick<AppDeps, 'db' | 'config'> & Partial<AppDeps>): Hono<AppEnv>;   // 기본 clock = () => new Date(), loginLimiter = createRateLimiter(LOGIN_RATE)
// testing.ts (테스트 전용, 빌드에서 제외)
export interface TestRes { status: number; headers: Headers; json: any; text: string }
export class TestClient { cookie: string | null; request(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<TestRes>;
  get(path: string, headers?: Record<string, string>): Promise<TestRes>; post(path: string, body?: unknown, headers?: Record<string, string>): Promise<TestRes>;
  put(...): Promise<TestRes>; patch(...): Promise<TestRes>; del(path: string, headers?: Record<string, string>): Promise<TestRes> }   // path는 /reading/api 기준 상대, Set-Cookie를 저장해 다음 요청에 보낸다
export interface TestCtx { app: Hono<AppEnv>; db: Db; config: Config; setNow(d: Date): void; client(): TestClient; loginAs(email: string, nickname?: string): Promise<TestClient> }
export function makeApp(o?: { env?: Record<string, string>; seed?: boolean; now?: Date }): TestCtx;   // 기본: 메모리 DB, ADMIN_EMAILS 'admin1@example.com', now 2027-01-10T03:00:00Z, seed false
export function expectNoEmails(res: TestRes, emails: string[]): void;   // res.text에 해당 이메일 문자열이 없음을 단언
```
- 라우트 마운트 규칙: 루트 앱 → `basePath(config.basePath)` 아래 `/api` 그룹(미들웨어 순서: `noStore` → `payloadLimit` → `jsonOnly` → [Task 7에서 세션 미들웨어] → 라우트 → 마지막에 `all('*')` JSON 404). `config.basePath !== ''`이면 `GET <basePath>`는 `<basePath>/`로 301. `securityHeaders`는 모든 응답에 적용. `onError`는 `errorHandler`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
test('GET /reading/api/health → 200 { ok: true }', async () => { /* ctx.client().get('/health') */ });
test('알 수 없는 API 경로는 JSON 404', async () => { /* get('/nope') → 404, json.error.code 'not_found' */ });
test('모든 응답에 보안 헤더, API는 no-store', async () => {
  /* x-content-type-options 'nosniff'; x-robots-tag 'noindex, nofollow'; referrer-policy 'strict-origin-when-cross-origin';
     content-security-policy 가 "frame-src https://www.youtube-nocookie.com", "object-src 'none'", "frame-ancestors 'none'" 포함; cache-control 'no-store' */ });
test('/reading → 301 /reading/', async () => { /* app.request('/reading') → status 301, location '/reading/' */ });
test('jsonOnly: text/plain 본문은 415, 본문 없는 POST와 application/json은 통과', async () => { /* 작은 Hono 앱에 jsonOnly만 붙여 검증 */ });
test('payloadLimit: 64KB 초과는 413 payload_too_large', async () => { /* 작은 Hono 앱 */ });
test('errorHandler: ApiError는 그대로, 일반 Error는 500 internal이며 스택·원문 비노출', async () => { /* 작은 Hono 앱 */ });
```
- [ ] **Step 2: 실행해 실패 확인.** `npm run test:file -- server/app.test.ts` → FAIL.
- [ ] **Step 3: 구현.** Hono 5의 `secureHeaders`·`bodyLimit`·`logger` 옵션 이름은 설치된 타입 정의로 확인한다. `accessLog`가 참일 때만 `logger()`를 붙인다(테스트·기본은 조용히).
- [ ] **Step 4: 체크포인트.** PASS, typecheck.

---

### Task 7: 인증, 세션, 관리자 부트스트랩, 별칭

**Files:**
- Create: `server/auth.ts`, `server/routes/auth.ts`, `server/routes/users.ts`, `server/auth.test.ts`, `server/users.test.ts`
- Modify: `server/app.ts`(세션 미들웨어·라우트 마운트, `SessionUser` 타입을 `auth.ts`로 이동), `server/testing.ts`(`loginAs` 실제 구현)

**Interfaces:**
- Consumes: Task 2 `Db`·`run`·`one`·`transaction`·`isUniqueViolation`, Task 4 검증기·`E`, Task 5 `clientIp`·`RateLimiter`, `AppDeps`·`AppEnv`.
- Produces:
```ts
// auth.ts
export const SESSION_COOKIE = 'rc_session';
export interface SessionUser { id: number; email: string; nickname: string | null; role: Role }
export function hashToken(token: string): string;                                   // SHA-256 hex
export function createSession(db: Db, userId: number, now: Date, ttlDays: number): string;   // 32바이트 난수 base64url, DB에는 해시만
export function findSessionUser(db: Db, token: string | undefined, now: Date): SessionUser | null;   // 없음·만료·형식 불량 → null, role은 요청마다 users에서 읽음
export function deleteSession(db: Db, token: string): void;
export function purgeExpiredSessions(db: Db, now: Date): number;
export function isEnvAdmin(config: Config, email: string): boolean;
export function loginOrCreateUser(db: Db, config: Config, email: string, now: Date): SessionUser;   // 없으면 가입(nickname NULL), env·admin_emails에 있으면 admin 부여, last_login_at 갱신
export function applyAdminBootstrap(db: Db, config: Config): number;               // 기동 시: ADMIN_EMAILS에 있는 기존 회원 승격, 승격 수 반환
export function sessionMiddleware(deps: AppDeps): MiddlewareHandler<AppEnv>;       // c.set('user', SessionUser | null)
export const requireUser: MiddlewareHandler<AppEnv>;      // 401 login_required
export const requireWriter: MiddlewareHandler<AppEnv>;    // 401 → 403 nickname_required
export const requireAdmin: MiddlewareHandler<AppEnv>;     // 401 → 403 forbidden
export function toMeUser(u: SessionUser): MeUser;
// routes — 팩토리, app.ts가 /auth, /users 로 마운트
export function authRoutes(deps: AppDeps): Hono<AppEnv>;    // POST /login, POST /logout, GET /me
export function usersRoutes(deps: AppDeps): Hono<AppEnv>;   // PATCH /me/nickname  (GET /me/activity는 Task 13)
```
- 로그인 응답 `{ user: MeUser, needsNickname: boolean }`, `/me`는 `AuthState`, 닉네임 저장 응답 `{ user, needsNickname: false }`. 쿠키: 이름 `rc_session`, `Path=<basePath>/`, `HttpOnly`, `SameSite=Lax`, 운영(`isProduction`)일 때만 `Secure`, `Max-Age = sessionDays일`. `ADMIN_LOGIN_KEY`가 설정돼 있고 로그인 대상이 관리자(role이 admin이거나 부여 대상)이면 `adminKey`가 필요하다: 없으면 401 `admin_key_required`, 틀리면 401 `admin_key_invalid`(상수 시간 비교), 이때 세션·계정 변경을 남기지 않는다. 로그인 제한은 `clientIp` 기준 `loginLimiter`(초과 시 `E.tooMany`).

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
// auth.test.ts  (ctx = makeApp())
test('새 이메일로 로그인하면 가입되고 needsNickname이 true', async () => { /* post('/auth/login',{email:'member1@example.com'}) → 200, user.nickname null, role 'member', needsNickname true */ });
test('쿠키 속성: rc_session, Path=/reading/, HttpOnly, SameSite=Lax, 개발에선 Secure 없음, production이면 Secure', async () => { /* set-cookie 정규식(대소문자 무시) */ });
test('공백·대문자가 다른 이메일은 같은 계정 [RF1]', async () => { /* ' Jisu@Gmail.COM ' 과 'jisu@gmail.com' → 같은 user.id, user.email 'jisu@gmail.com', users 행 1개 */ });
test('잘못된 이메일 → 400 invalid_email', async () => {});
test('ADMIN_EMAILS 이메일은 role admin + needsNickname true', async () => { /* 'admin1@example.com' → role 'admin', needsNickname true */ });
test('나중에 ADMIN_EMAILS에 추가된 기존 회원은 applyAdminBootstrap으로 승격', async () => {});
test('me: 쿠키 없으면 200 { user: null, needsNickname: false }', async () => {});
test('me: 로그인 후 본인 정보(email 포함)', async () => {});
test('logout은 세션을 지우고 쿠키를 만료, 이후 me는 user null', async () => { /* sessions 행 0 */ });
test('만료된 세션과 깨진 쿠키는 익명 취급 [RF4]', async () => { /* setNow(+61일) → me user null; 쿠키 'rc_session=garbage' → 200 user null; 쓰기(PUT 진도 등 인증 필요 라우트) → 401 login_required */ });
test('로그인 제한: 같은 X-Real-IP 15회 허용, 16회째 429 + Retry-After, 다른 IP는 정상', async () => {});
test('X-Real-IP가 없으면 X-Forwarded-For 첫 값을 키로 쓴다', async () => {});
test('ADMIN_LOGIN_KEY 설정 시 관리자는 키 필요, 일반 회원은 영향 없음', async () => { /* env {ADMIN_LOGIN_KEY:'k-12345'}: 키 없음 401 admin_key_required, 틀림 401 admin_key_invalid(세션 0개), 맞음 200; member1 은 키 없이 200 */ });
test('ADMIN_LOGIN_KEY 미설정이면 관리자도 키 없이 로그인', async () => {});
test('text/plain 로그인 본문은 415', async () => {});
// users.test.ts
test('닉네임 저장은 로그인 필요 → 401', async () => {});
test('저장하면 me.needsNickname이 false', async () => { /* PATCH /users/me/nickname {nickname:'  책벌레  '} → user.nickname '책벌레', needsNickname false */ });
test('NFD 한글 별칭은 NFC로 저장 [RF2]', async () => { /* '한글'.normalize('NFD') → 저장값 '한글' */ });
test('빈 값·공백뿐·21자는 400, 이모지 가족 이모지는 1자로 20자까지 허용 [RF2]', async () => {});
test('케이스·전각·공백만 다른 별칭은 409 nickname_taken [RF2]', async () => { /* 'Jisu' 저장 후 다른 사용자가 'ｊｉｓｕ', 'j i s u', 'JISU' → 409 */ });
test('본인이 같은 별칭의 표기만 바꾸는 것은 허용', async () => { /* 'jisu' → 'Jisu' 200 */ });
test('별칭 경쟁(사전 확인과 쓰기 사이)에서도 UNIQUE 위반이 500이 아니라 409', async () => { /* 같은 키를 DB에 직접 선삽입한 상태에서 저장 시도 */ });
```
- [ ] **Step 2: 실행해 실패 확인.** `npm run test:file -- server/auth.test.ts server/users.test.ts` → FAIL.
- [ ] **Step 3: 구현.** 가입은 `INSERT ... ON CONFLICT(email) DO NOTHING` 후 SELECT(동시 로그인 경쟁 안전). 로그인 절차: 제한 확인 → 이메일 정규화 → 대상이 관리자인지 판단 → 키 검사 → 트랜잭션으로 가입/승격/세션 생성. `PATCH nickname`은 `requireUser`(별칭 없는 사용자가 호출해야 하므로 `requireWriter` 아님). 이메일은 로그에 남기지 않는다.
- [ ] **Step 4: 체크포인트.** 두 파일 PASS, `npm test` 전체 PASS, typecheck.

---

### Task 8: 도서 조회와 관리자 도서 관리

**Files:**
- Create: `server/queries.ts`, `server/routes/books.ts`, `server/routes/admin-books.ts`, `server/books.test.ts`
- Modify: `server/app.ts`(마운트: `/books`, `/admin`)

**Interfaces:**
- Consumes: Task 3 시드, Task 4 검증기·`kstDate`, Task 7 `requireAdmin`·세션 사용자.
- Produces:
```ts
// queries.ts
export interface BookRow { id: number; title: string; author: string; meeting_text: string; meeting_date: string | null; meeting_place: string; yes24_url: string | null; youtube_url: string | null; sort_order: number }
export function requireBook(db: Db, idParam: string | undefined): BookRow;      // 숫자 아님·없음 → 404 not_found '책을 찾을 수 없어요'
export function chapterCount(db: Db, bookId: number): number;
export function chapterTitleOf(db: Db, bookId: number, chapterNo: number | null): string | null;
export function toBookDetail(db: Db, book: BookRow, me: SessionUser | null): BookDetail;
// routes
export function booksRoutes(deps: AppDeps): Hono<AppEnv>;        // GET / → BooksResponse, GET /:bookId → BookDetail   (마운트 /books)
export function adminBooksRoutes(deps: AppDeps): Hono<AppEnv>;   // POST /books → 201 BookDetail, PUT /books/:bookId → BookDetail (마운트 /admin, requireAdmin)
```
- `nextMeetingBookId`: `meeting_date >= kstDate(clock())`인 첫 책(`sort_order, id` 순), 없으면 `null`. `participantCount` = `progress` 행 수. 책 입력 검증은 `LIMITS`(제목 1~100, 저자 1~100, 모임 일시·장소 ≤200, URL ≤500, 장 ≤200개, 장 제목 1~100, 묶음 ≤30).
- 장 목록 교체(PUT): 한 트랜잭션에서 `chapters` 전체 교체(번호는 입력 순서 1..N), `progress.chapter_no > N` → N, `quotes`·`threads`의 `chapter_no > N` → NULL.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** (`makeApp({ seed: true })`)
```ts
test('GET /books(익명): 시드 2권, 순서·집계·내 진도 null·신청 링크', async () => { /* books[0] {title:'자유론', chapterCount:5, participantCount:0, quoteCount:0, threadCount:1, myChapterNo:null, myPercent:null}, books[1].chapterCount 35, signupFormUrl 'https://forms.gle/2vp2rajPZM7z6Juh9' */ });
test('nextMeetingBookId는 KST 날짜 기준 경계를 지킨다', async () => {
  /* setNow('2026-12-12T00:00:00Z') → 자유론 id; '2027-01-16T01:00:00Z'(KST 10시) → 자유론; '2027-01-16T14:59:00Z' → 자유론;
     '2027-01-16T15:00:00Z'(KST 1/17 0시) → 소피의 세계 id; '2027-02-13T15:00:00Z' → null */ });
test('GET /books/:id: 장 5개·링크·myProgress null', async () => { /* chapters[2] {chapterNo:3, title:'제3장 인류의 복리를 위해 필수적인 개성', part:null}, yes24Url, youtubeUrl */ });
test('잘못된 책 ID는 404 [RF3]', async () => { for (const id of ['abc', '0', '999999', '1.5', '-1']) /* get('/books/'+id) → 404 not_found */ });
test('공개 응답에 이메일이 없다', async () => { /* 사용자 2명이 있는 상태에서 /books, /books/1 에 expectNoEmails */ });
test('POST /admin/books: 익명 401, 일반 회원 403', async () => {});
test('관리자가 책을 등록: 장·묶음이 순서대로 번호가 매겨진다', async () => { /* chapters [{title:'서문',part:null},{title:'본문',part:'1부'}] → chapterNo 1,2 */ });
test('잘못된 입력은 400 [RF3]', async () => { /* javascript: URL, meetingDate '2027-13-40', 빈 제목, 장 201개 */ });
test('PUT으로 장을 줄이면 진도는 마지막 장으로, 초과 장 태그는 비워진다', async () => { /* 5장 책, 진도 5·문장 chapterNo 5·토론 chapterNo 4 → 장 3개로 PUT → 진도 3, 문장 null, 토론 null */ });
test('PUT 없는 책은 404, meetingDate는 null 허용', async () => {});
```
- [ ] **Step 2: 실행해 실패 확인** → FAIL.
- [ ] **Step 3: 구현.** 집계는 서브쿼리 `COUNT(*)` 사용. `requireBook`은 이후 작업(진도·문장·토론)에서 재사용한다.
- [ ] **Step 4: 체크포인트.** PASS, 전체 `npm test`, typecheck.

---

### Task 9: 읽기 진도

**Files:**
- Create: `server/routes/progress.ts`, `server/progress.test.ts`
- Modify: `server/app.ts`(마운트 `/books`)

**Interfaces:**
- Consumes: `requireBook`, `chapterCount`, `chapterTitleOf`(Task 8), `requireWriter`(Task 7), `percentOf`(Task 1), `parseIntegerField`·`optionalLine`(Task 4).
- Produces: `progressRoutes(deps): Hono<AppEnv>` — `GET /:bookId/progress` → `{ entries: ProgressEntry[] }`(본인 먼저, 나머지는 `updatedAt` 내림차순), `PUT /:bookId/progress` body `{ chapterNo: number; pageNote?: string | null }` → `ProgressEntry`(isMe true). 공개 응답에 `userId`·`email` 없음.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
test('익명 목록은 비어 있다', async () => {});
test('PUT: 익명 401, 별칭 없는 로그인 403 nickname_required', async () => {});
test('자유론 3장이면 60%이고 장 제목·쪽수 메모가 저장된다', async () => { /* PUT {chapterNo:3,pageNote:'p.123'} → percent 60, chapterTitle '제3장 인류의 복리를 위해 필수적인 개성', pageNote 'p.123', isMe true */ });
test('소피의 세계 15장은 43%', async () => {});
test('뒤로 돌아가기(3→1)와 0(시작 전)이 가능', async () => { /* percent 20, 0 */ });
test('범위 밖·정수 아님은 400 [RF3]', async () => { for (const bad of [6, -1, 1.5, '3', null]) /* body.chapterNo = bad */ });
test('pageNote는 앞뒤 공백 제거, 비면 null, 50자 초과 400', async () => {});
test('목록: 본인 먼저, 나머지는 최근 갱신순, 키는 nickname·chapterNo·chapterTitle·percent·pageNote·updatedAt·isMe뿐', async () => { /* Object.keys 검사, expectNoEmails */ });
test('책 목록의 participantCount·myChapterNo·myPercent에 반영', async () => {});
test('없는 책은 404 [RF3]', async () => {});
```
- [ ] **Step 2: 실행해 실패 확인** → FAIL.
- [ ] **Step 3: 구현.** `INSERT ... ON CONFLICT(user_id, book_id) DO UPDATE`.
- [ ] **Step 4: 체크포인트.** PASS, 전체 `npm test`, typecheck.

---

### Task 10: 인상 깊은 문장과 좋아요

**Files:**
- Create: `server/routes/quotes.ts`, `server/quotes.test.ts`
- Modify: `server/app.ts`(마운트 `/`)

**Interfaces:**
- Consumes: Task 8~9 헬퍼, `cleanText`·`optionalLine`·`optionalChapterNo`·`parsePaging`·`readJsonObject`(Task 4), `requireWriter`·`requireUser`·세션 사용자.
- Produces: `quotesRoutes(deps): Hono<AppEnv>` — `GET /books/:bookId/quotes?chapter=&before=&limit=` → `Page<QuoteItem>`(최신순, `nextBefore`), `POST /books/:bookId/quotes` body `NewQuote` → 201 `QuoteItem`, `DELETE /quotes/:quoteId`(작성자·관리자), `PUT|DELETE /quotes/:quoteId/like` → `LikeState`(멱등, 로그인+별칭).
- 제한: 문장 1~1000, 쪽수 ≤20, 한 줄 생각 ≤300, 장 번호는 책의 장 수 범위. 익명 조회 시 `likedByMe`·`isMine` false.
- 좋아요는 `requireWriter`(별칭 필수), 읽기는 공개. 공통 질의에서 작성자 표시는 `users.nickname`(NULL이면 목록에서 제외)와 `role = 'admin'` → `isStaff`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
test('작성: 익명 401, 별칭 없음 403, 정상 201과 본문 필드', async () => { /* {id, nickname, isStaff:false, isMine:true, chapterNo:2, page:'45', text, thought, likeCount:0, likedByMe:false, createdAt} */ });
test('검증 [RF3][RF5]', async () => { /* text 빈 값·1001자, chapterNo 99, page 21자, thought 301자 → 400 */ });
test('CRLF·제로폭 문자는 정리되어 저장 [RF5]', async () => { /* 'a\r\n​b' → 'a\nb' */ });
test('목록은 최신순이고 페이지네이션', async () => { /* 5개 작성, limit=2 → items 2개, nextBefore = 마지막 id; before=nextBefore → 다음 2개; 끝에서 nextBefore null */ });
test('limit·before 쓰레기 처리 [RF3]', async () => { /* limit=500 → 200으로 제한, limit=abc → 기본 100, before=zzz → 400 */ });
test('?chapter=3 필터', async () => {});
test('삭제: 작성자 200, 다른 회원 403, 관리자 200, 없는 문장 404', async () => {});
test('좋아요는 멱등: PUT 2번 → likeCount 1, DELETE → 0, 익명 401, 없는 문장 404', async () => {});
test('문장을 지우면 좋아요도 함께 지워진다', async () => {});
test('익명 조회: likedByMe·isMine false, 사용자 id·email 없음', async () => { /* expectNoEmails, Object.keys에 userId 없음 */ });
test('책 목록 quoteCount에 반영', async () => {});
```
- [ ] **Step 2: 실행해 실패 확인** → FAIL.
- [ ] **Step 3: 구현.** 좋아요 수·내 좋아요는 상관 서브쿼리. `ORDER BY q.id DESC LIMIT limit+1`로 `nextBefore` 판단.
- [ ] **Step 4: 체크포인트.** PASS, 전체 `npm test`, typecheck.

---

### Task 11: 책 토론, 댓글, 고정, 좋아요

**Files:**
- Create: `server/routes/threads.ts`, `server/threads.test.ts`
- Modify: `server/app.ts`(마운트 `/`)

**Interfaces:**
- Consumes: Task 10과 같은 헬퍼, `THREAD_TAGS`·`EXCERPT_LENGTH`(Task 1), `requireAdmin`.
- Produces: `threadsRoutes(deps): Hono<AppEnv>` —
  `GET /books/:bookId/threads?tag=&before=&limit=` → `Page<ThreadListItem>`(고정 글 먼저·그다음 최신순, 고정 글은 `before` 없는 첫 페이지에만, `excerpt`는 본문의 줄바꿈을 공백으로 바꿔 120자 + 넘으면 `…`),
  `POST /books/:bookId/threads` body `NewThread` → 201 `ThreadListItem`,
  `GET /threads/:threadId` → `ThreadDetail`(댓글 오래된 순),
  `DELETE /threads/:threadId`(작성자·관리자), `PATCH /threads/:threadId/pin` body `{ pinned: boolean }`(관리자) → `ThreadListItem`,
  `PUT|DELETE /threads/:threadId/like` → `LikeState`,
  `POST /threads/:threadId/comments` body `{ body }` → 201 `CommentItem`, `DELETE /comments/:commentId`(작성자·관리자).
- 시드 발제는 `nickname: '운영진'`, `isStaff: true`, `isMine: false`. 제한: 제목 1~100, 본문 1~3000, 댓글 1~1000, 태그는 `THREAD_TAGS`만.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** (`seed: true`)
```ts
test('익명 목록의 첫 글은 시드 고정 발제', async () => { /* nickname '운영진', isStaff true, tag 'question', isPinned true, title '"내 생각이 틀렸다고 확신하는 사람들 앞에서도, 나는 말할 자유가 있을까?"' */ });
test('작성: 태그는 세 가지만, 제목·본문 필수, 장 번호 선택', async () => { /* tag 'chat' → 400; 정상 201 */ });
test('고정 글이 먼저, 그다음 최신순', async () => {});
test('excerpt는 120자에서 …로 자르고 줄바꿈은 공백', async () => { /* 300자 본문 → excerpt 길이 121, '…'로 끝; 짧은 글은 그대로 */ });
test('?tag=stuck 필터와 페이지네이션(고정 글은 첫 페이지에만)', async () => {});
test('GET /threads/:id는 전문과 댓글(오래된 순), bookId 포함, 이메일·사용자 id 없음', async () => {});
test('댓글: 익명 401, 별칭 없음 403, 정상 201, 1001자 400, commentCount 증가', async () => {});
test('스레드 삭제: 작성자·관리자만, 댓글·좋아요 연쇄 삭제, 다른 회원 403, 없는 글 404 [RF3]', async () => {});
test('댓글 삭제: 작성자·관리자만', async () => {});
test('고정: 일반 회원 403, 관리자 PATCH로 고정/해제되고 목록 순서가 바뀐다', async () => {});
test('좋아요 멱등', async () => {});
test('잘못된 ID·쓰레기 쿼리는 404/400 [RF3]', async () => { /* /threads/abc → 404, before=zzz → 400 */ });
test('책 목록 threadCount에 반영(시드 1 + 작성분)', async () => {});
```
- [ ] **Step 2: 실행해 실패 확인** → FAIL.
- [ ] **Step 3: 구현.** 작성자 JOIN은 `LEFT JOIN users`(시드는 `author_id` NULL → `'운영진'`).
- [ ] **Step 4: 체크포인트.** PASS, 전체 `npm test`, typecheck.

---

### Task 12: 관리자 권한 관리

**Files:**
- Create: `server/routes/admin-members.ts`, `server/admin-members.test.ts`
- Modify: `server/app.ts`(마운트 `/admin`)

**Interfaces:**
- Consumes: `requireAdmin`, `isEnvAdmin`, `parseEmail`, `transaction`.
- Produces: `adminMembersRoutes(deps): Hono<AppEnv>` —
  `GET /members` → `AdminMembersResponse`(회원은 이메일 포함, `isEnvAdmin` 표시, 사전 등록 대기는 `admin_emails` 중 해당 이메일의 회원이 아직 없는 것),
  `POST /admins` body `{ email }` → `{ status: 'promoted' | 'pending' }`,
  `DELETE /admins/:userId` → `{ ok: true }`,
  `DELETE /pending-admins/:id` → `{ ok: true }`.
- 규칙: `ADMIN_EMAILS` 관리자는 해제 409 `env_admin`, 해제하면 관리자 수가 0이 되는 경우 409 `last_admin`(둘 다 해당하면 `env_admin` 우선), 해제 시 `admin_emails`의 같은 이메일 행도 삭제.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
test('GET /members: 일반 회원 403, 관리자는 이메일·role·isEnvAdmin 포함 목록과 대기 목록', async () => {});
test('POST /admins: 기존 회원은 즉시 승격(promoted)', async () => {});
test('POST /admins: 없는 이메일은 pending, 그 사람이 로그인하면 admin이고 needsNickname true', async () => { /* ' New@Example.com ' → 정규화되어 pending */ });
test('잘못된 이메일은 400 invalid_email', async () => {});
test('DELETE /admins/:userId는 member로 내리고, 그 사람의 기존 세션도 즉시 권한을 잃는다', async () => {});
test('마지막 관리자는 해제 불가 409 last_admin', async () => { /* ADMIN_EMAILS 비운 환경에서 관리자 1명 */ });
test('ADMIN_EMAILS 관리자는 다른 관리자가 있어도 해제 409 env_admin', async () => {});
test('다른 관리자가 있으면 본인 해제 가능', async () => {});
test('사전 등록 삭제 후 로그인하면 일반 회원', async () => {});
test('해제된 사전 등록 출신 관리자는 다음 로그인에서 다시 승격되지 않는다', async () => {});
test('없는 사용자·등록 삭제는 404 [RF3]', async () => {});
```
- [ ] **Step 2: 실행해 실패 확인** → FAIL.
- [ ] **Step 3: 구현.** 해제 판단과 갱신은 한 트랜잭션.
- [ ] **Step 4: 체크포인트.** PASS, 전체 `npm test`, typecheck.

---

### Task 13: 마이페이지 활동

**Files:**
- Modify: `server/routes/users.ts`(`GET /me/activity` 추가), `server/users.test.ts`

**Interfaces:**
- Produces: `GET /users/me/activity` → `ActivityResponse`(모든 책을 `sort_order` 순으로, 책마다 내 `progress`(없으면 null)·내 문장·내 토론·내 댓글(`threadId`, `threadTitle` 포함)). `requireUser`(별칭 없어도 조회 가능).

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
test('익명 401', async () => {});
test('내 기록만 책별로 묶여 나온다', async () => { /* 두 사용자가 각자 진도·문장·토론·댓글 → 내 것만; 기록 없는 책은 progress null, 빈 배열 */ });
test('다른 회원의 이메일이 없다', async () => { /* expectNoEmails */ });
```
- [ ] **Step 2~4:** 실행해 실패 확인 → 구현 → PASS, 전체 `npm test`, typecheck.

---

### Task 14: 정적 SPA 서빙과 서버 진입점

**Files:**
- Create: `server/static.ts`, `server/static.test.ts`, `server/index.ts`
- Modify: `server/app.ts`(API 뒤에 정적 라우트 마운트)

**Interfaces:**
- Consumes: `Config.webDist`, `Config.basePath`.
- Produces: `staticRoutes(opts: { webDist: string }): Hono<AppEnv>` — `GET`/`HEAD`:
  1) `assets/` 아래 파일 → `Cache-Control: public, max-age=31536000, immutable`, 2) 그 밖의 파일 → `public, max-age=3600`, 3) 확장자가 없는 경로 → `index.html`(200, `Cache-Control: no-cache`, SPA 폴백), 4) 확장자가 있는데 없는 파일 → 404(HTML 아님), 5) `ETag`(크기+mtime)와 `If-None-Match` → 304, 6) 경로 이탈(`..`, `%2e%2e`, 널 문자, 점 파일) → 404, 7) `index.html`이 없으면 503 텍스트 '웹 화면이 아직 빌드되지 않았어요. npm run build를 실행하세요'. MIME 지도: html, js, mjs, css, json, svg, png, jpg, webp, ico, woff2, woff, txt, map. 파일은 스트리밍.
- `server/index.ts`: `loadConfig` → `openDb(config.dbPath)` → `seedIfEmpty` → `applyAdminBootstrap` → `purgeExpiredSessions` → `createApp({ accessLog: true })` → `serve({ fetch, port, hostname })`; 6시간마다 `purgeExpiredSessions`와 `loginLimiter.sweep()`(둘 다 `unref`); `SIGTERM`/`SIGINT`에서 서버 닫기 → DB 닫기 → 종료(8초 뒤 강제). 시작 로그는 포트·basePath·DB 경로만(이메일 없음).

- [ ] **Step 1: 실패하는 테스트를 쓴다.** (임시 폴더에 `index.html`, `assets/app-abc123.js`, `favicon.svg` 생성)
```ts
test('/reading/ 는 index.html, no-cache, text/html', async () => {});
test('/reading/books/1 같은 SPA 경로는 index.html로 폴백', async () => {});
test('/reading/assets/app-abc123.js 는 immutable 캐시와 JS MIME', async () => {});
test('없는 확장자 경로는 404이고 HTML이 아니다', async () => { /* /reading/assets/missing.js */ });
test('ETag로 304', async () => {});
test('경로 이탈 시도는 404 [RF3]', async () => { for (const p of ['/reading/..%2f..%2fetc/passwd', '/reading/%2e%2e/%2e%2e/etc/passwd', '/reading/assets/%00', '/reading/.env']) /* → 404, 파일 내용 없음 */ });
test('HEAD 요청은 본문 없이 같은 헤더', async () => {});
test('index.html이 없으면 503 안내', async () => {});
test('basePath 밖(/, /other)은 404', async () => {});
test('API 404는 JSON, 정적 폴백이 가로채지 않는다', async () => { /* /reading/api/nope → JSON 404 */ });
```
- [ ] **Step 2: 실행해 실패 확인** → FAIL.
- [ ] **Step 3: 구현.** 경로는 `decodeURIComponent` 실패 시 404, `path.resolve(webDist, '.' + decoded)`가 `webDist + path.sep`로 시작할 때만 읽는다. `index.html`은 요청마다 읽어도 작으므로 캐시하지 않는다(재빌드 즉시 반영).
- [ ] **Step 4: 체크포인트.** `npm test` 전체 PASS, typecheck. 수동 확인: 임시 `DATA_DIR`·`PORT=18080`으로 `node --disable-warning=ExperimentalWarning server/index.ts` 기동 후 `curl -s localhost:18080/reading/api/health` → `{"ok":true}`, `curl -s localhost:18080/reading/api/books | head -c 200`에 `자유론`, SIGTERM으로 정상 종료(로그에 종료 메시지, `data/reading.db-wal` 정리).

---

### Task 15: 서버 프로덕션 빌드와 시나리오 스모크 스크립트

**Files:**
- Create: `scripts/smoke.mjs`

**Interfaces:**
- Produces: `node scripts/smoke.mjs` — `dist/server/index.js`를 임시 `DATA_DIR`(os.tmpdir 아래)·빈 포트·`NODE_ENV=production`·`ADMIN_EMAILS=admin1@example.com`으로 자식 프로세스로 기동하고, `/reading/api/health`가 응답할 때까지 기다린 뒤 HTTP로 아래 점검을 순서대로 실행해 ✔/✘ 표를 출력한다. 하나라도 실패하면 종료 코드 1, 마지막에 서버를 종료하고 임시 폴더를 지운다. 쿠키는 스크립트가 `Set-Cookie`를 직접 보관해 전달한다.
- 점검 목록(이름 고정):
  1. `관리자 로그인: role=admin, needsNickname=true`(+ `Set-Cookie`에 `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/reading/`)
  2. `별칭 저장 후 needsNickname=false`
  3. `일반 회원 로그인·별칭 저장`(다른 이메일 `member1@example.com`)
  4. `공개 API(books, progress, quotes, threads, comments) 어디에도 타인 이메일이 없다`(응답 전체를 문자열 검색, 본인 `me` 응답만 본인 이메일 포함)
  5. `도서 조회: 2권, 자유론 5장 / 소피의 세계 35장`
  6. `진도 업데이트: 자유론 3장 → 60%`
  7. `문장 등록 → 목록에 보임`
  8. `책 토론 등록 → 댓글 등록 → 상세에서 댓글 확인`
  9. `고정 발제(시드)가 토론 목록 맨 위`
  10. `로그인 16번째 요청은 429`
  11. `웹 빌드가 있으면 /reading/ 응답에 noindex 메타가 있고 /reading/books/1이 같은 HTML`(없으면 건너뜀 표시)

- [ ] **Step 1: 스크립트 작성.** 위 이름 그대로 결과 행을 출력(`console.table` 또는 정렬된 텍스트).
- [ ] **Step 2: 서버 빌드.** `npm run build:server` → `dist/server/index.js`, `dist/shared/constants.js`가 생기고 `dist`에 테스트 파일이 없는지 확인(`find dist -name '*.test.*'` 결과 없음).
- [ ] **Step 3: 실행.** `npm run smoke` → 점검 1~10 ✔, 11은 건너뜀(웹 빌드 전), 종료 코드 0.
- [ ] **Step 4: 체크포인트.** 백엔드 완료: `npm test`·`npm run typecheck`·`npm run smoke` 통과.

---

### Task 16: 웹 순수 함수

**Files:**
- Create: `web/src/lib/spoiler.ts`, `youtube.ts`, `url.ts`, `chapters.ts`, `format.ts` 와 각각의 `*.test.ts`

**Interfaces:**
- Consumes: `Chapter`(Task 1), `percentOf`(Task 1, `chapters.ts`에서 재수출).
- Produces:
```ts
export function isSpoiler(itemChapterNo: number | null, myChapterNo: number): boolean;        // spoiler.ts
export function parseYouTubeId(url: string | null | undefined): string | null;                // youtube.ts
export function safeHttpUrl(url: string | null | undefined): string | null;                   // url.ts, 정규화된 href 또는 null
export function chapterLabel(chapters: Chapter[], chapterNo: number | null): string | null;   // chapters.ts, 없으면 null
export function groupByPart(chapters: Chapter[]): { part: string | null; chapters: Chapter[] }[];
export function parseChapterText(text: string): { title: string; part: string | null }[];
export function chaptersToText(chapters: { title: string; part: string | null }[]): string;
export { percentOf } from '../../../shared/progress.ts';
export function formatKst(iso: string): string;                // 'YYYY-MM-DD HH:mm' (KST)   format.ts
export function timeAgo(iso: string, now: Date): string;       // '방금 전' / 'N분 전' / 'N시간 전' / 'N일 전' / 7일 이상이면 formatKst 날짜 부분
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
test('isSpoiler', () => { assert.equal(isSpoiler(null, 0), false); assert.equal(isSpoiler(3, 3), false); assert.equal(isSpoiler(4, 3), true); assert.equal(isSpoiler(1, 0), true); assert.equal(isSpoiler(2, 5), false); });
test('parseYouTubeId: 시드 URL과 변형', () => {
  assert.equal(parseYouTubeId('https://youtu.be/qWIT6dlHrys'), 'qWIT6dlHrys');
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=stC_Y3WF5Pc'), 'stC_Y3WF5Pc');
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=stC_Y3WF5Pc&t=30s'), 'stC_Y3WF5Pc');
  assert.equal(parseYouTubeId('https://m.youtube.com/watch?v=abcDEF12345'), 'abcDEF12345');
  assert.equal(parseYouTubeId('https://youtube.com/embed/stC_Y3WF5Pc'), 'stC_Y3WF5Pc');
  assert.equal(parseYouTubeId('https://www.youtube.com/shorts/abcDEF12345'), 'abcDEF12345'); });
test('parseYouTubeId: 위험·잘못된 입력은 null', () => { for (const bad of ['https://evil.example/watch?v=stC_Y3WF5Pc', 'https://youtube.com.evil.example/watch?v=abcDEF12345', 'not a url', 'https://youtu.be/<script>', '', null, undefined]) assert.equal(parseYouTubeId(bad), null); });
test('safeHttpUrl', () => { assert.equal(safeHttpUrl('https://www.yes24.com/product/goods/61158900'), 'https://www.yes24.com/product/goods/61158900'); for (const bad of ['javascript:alert(1)', '//evil.com', 'data:text/html,x', 'ftp://a.b', '', null]) assert.equal(safeHttpUrl(bad), null); });
test('parseChapterText: ## 줄은 묶음, 빈 줄 무시', () => assert.deepEqual(parseChapterText('## 1부\n제1장 에덴동산\n\n  제2장 마술사의 모자 \n## 2부\n제15장 중세'), [{ title: '제1장 에덴동산', part: '1부' }, { title: '제2장 마술사의 모자', part: '1부' }, { title: '제15장 중세', part: '2부' }]));
test('묶음 없는 목차와 왕복 변환', () => { const a = parseChapterText('제1장 서론\n제2장 적용'); assert.deepEqual(a, [{ title: '제1장 서론', part: null }, { title: '제2장 적용', part: null }]); assert.deepEqual(parseChapterText(chaptersToText(a)), a); const b = [{ title: 'x', part: '1부' }, { title: 'y', part: '1부' }, { title: 'z', part: '2부' }]; assert.deepEqual(parseChapterText(chaptersToText(b)), b); });
test('groupByPart는 연속된 같은 묶음끼리 묶는다', () => {});
test('chapterLabel은 제목을 돌려주고 null·범위 밖이면 null', () => {});
test('formatKst', () => assert.equal(formatKst('2027-01-15T15:30:00.000Z'), '2027-01-16 00:30'));
test('timeAgo', () => { const now = new Date('2027-01-10T03:00:00Z'); assert.equal(timeAgo('2027-01-10T02:59:40Z', now), '방금 전'); assert.equal(timeAgo('2027-01-10T02:55:00Z', now), '5분 전'); assert.equal(timeAgo('2027-01-10T00:00:00Z', now), '3시간 전'); assert.equal(timeAgo('2027-01-08T03:00:00Z', now), '2일 전'); assert.equal(timeAgo('2026-12-01T00:00:00Z', now), '2026-12-01'); });
```
- [ ] **Step 2: 실행해 실패 확인.** `npm run test:file -- web/src/lib/*.test.ts` → FAIL.
- [ ] **Step 3: 구현.** 순수 함수만(DOM·`import.meta.env` 금지, 그래야 Node에서 테스트된다). `parseYouTubeId`는 호스트를 정확히 비교(`youtu.be`, `youtube.com`, `www.youtube.com`, `m.youtube.com`)하고 ID는 `/^[\w-]{11}$/`.
- [ ] **Step 4: 체크포인트.** PASS, 전체 `npm test`, `npm run typecheck`.

---

### Task 17: 웹 껍데기: 디자인 토큰, 인증, 대화상자, 라우팅

**Files:**
- Create: `web/index.html`, `web/vite.config.ts`, `web/public/favicon.svg`, `web/src/main.tsx`, `App.tsx`, `styles.css`, `api.ts`, `hooks.ts`, `auth.tsx`, `components/{Dialog,LoginDialog,NicknameDialog,Header,Layout,ProgressBar,Toast,EmptyState}.tsx`, `pages/NotFoundPage.tsx`

**Interfaces:**
- Consumes: `shared/api-types.ts`, `web/src/lib/*`(Task 16).
- Produces:
```ts
// api.ts
export class ApiClientError extends Error { status: number; code: string }
export function api<T>(path: string, o?: { method?: string; body?: unknown; signal?: AbortSignal }): Promise<T>;   // `${import.meta.env.BASE_URL}api${path}`, credentials 'same-origin', JSON; 오류 본문을 ApiClientError로
// hooks.ts
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[]): { data: T | undefined; error: ApiClientError | null; loading: boolean; reload: () => void };   // 이전 요청 취소, 오래된 응답 무시
// auth.tsx
export interface AuthContextValue { user: MeUser | null; needsNickname: boolean; ready: boolean; version: number;   // version은 로그인·로그아웃·별칭 저장 때 증가
  requireLogin(): Promise<boolean>;                  // 이미 로그인이면 true, 아니면 LoginDialog를 열고 성공 시 true/닫으면 false
  login(email: string, adminKey?: string): Promise<void>; logout(): Promise<void>; saveNickname(nickname: string): Promise<void>; refresh(): Promise<void> }
export function AuthProvider(props: { children: ReactNode }): JSX.Element;   // 마운트 시 GET /auth/me, LoginDialog·NicknameDialog 렌더
export function useAuth(): AuthContextValue;
// components
export function Dialog(props: { open: boolean; onClose?: () => void; dismissible: boolean; title: string; children: ReactNode; testId?: string }): JSX.Element;   // 네이티브 <dialog>.showModal(), dismissible false면 Esc(cancel)·바깥 클릭 무시
export function ProgressBar(props: { percent: number; color: string; label: string }): JSX.Element;   // role="progressbar", 형광펜 선
```
- `data-testid`(QA에서 사용, 이름 고정): `login-dialog`, `nickname-dialog`, `book-card`, `chapter-option`, `progress-member`, `quote-card`, `thread-row`, `spoiler-shield`, `toast`.
- 책 색: `MARKERS = ['#FFE14D', '#FF9FC1', '#8EE3C8', '#9AD7FF']`, `markerFor(bookId) = MARKERS[(bookId - 1) % 4]`(자유론 노랑, 소피의 세계 분홍).
- 고정 문구: 로그인 창 제목 `이메일로 시작하기`, 안내 `이메일만 입력하면 바로 시작돼요. 비밀번호는 없어요.`, 버튼 `시작하기`; 별칭 창 제목 `별칭을 정해 주세요`, 안내 `모임에서 이 이름으로 보여요. 1~20자예요.`, 버튼 `저장`; 관리자 키가 필요하면 `운영진 키` 입력칸이 나타난다(`admin_key_required` 응답 때).

**디자인 계획(구현 전에 읽고 검토한다):**
- 대상: 외대 동문(중장년 포함)이 모바일로 연다. 읽기 쉬운 크기(본문 17px, 대비 4.5:1 이상, 눌러야 하는 곳은 48px 이상)가 우선.
- 팔레트: 종이 `#FAFBF7`, 먹 `#17202A`, 먹 연함 `#55616B`, 원고지 초록 `#2E7D6B`(버튼·링크·포커스), 형광펜 노랑 `#FFE14D`, 형광펜 분홍 `#FF9FC1`. 보조: 격자선 `#CFE0D8`, 오류 `#B3261E`.
- 글꼴: 본문·UI는 Pretendard Variable(`pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css`), 책 제목·홈 배너·문장 인용은 Hahmlet Variable(`@fontsource-variable/hahmlet`). 둘 다 자체 호스팅이라 CSP `font-src 'self'`로 충분.
- 레이아웃: 모바일 한 열(좌우 20px), 본문 폭 최대 44rem. 도서 상세는 `lg` 이상에서 왼쪽 레일(안내+진도, sticky) + 오른쪽 피드의 두 열. 카드 반복 대신 1px 격자선으로 나눈 평평한 구역. 정렬은 왼쪽.
- 기억에 남는 한 곳: 홈 배너의 `너는 누구니?`를 원고지 칸(글자당 한 칸, 띄어쓰기도 한 칸)에 쓰고, 그 아래 형광펜 선이 한 번 그어진다(`prefers-reduced-motion`이면 정지). 움직임은 이것 하나뿐.
- 형광펜: 진행률 바는 형광펜 선(트랙은 격자선 색), 인상 깊은 문장은 형광펜 밑줄(`linear-gradient`로 글자 아래 40%, `box-decoration-break: clone`). 색은 `markerFor(bookId)`.
- **검토 항목(구현 전 스스로 점검, 해당되면 고치고 보고에 적는다):** 크림+세리프+테라코타인가 / 검정 바탕+산성 녹색인가 / 같은 둥근 카드 반복과 회색 그림자인가 / 소제목 위 작은 영문 대문자 라벨, 가운뎃점으로 이은 메타 문자열, `→`가 붙은 버튼, 모노스페이스 라벨이 있는가 / 제목의 한 단어만 색·굵기로 강조하는가 / 번호 매기기가 순서 있는 내용(장 목록)에만 쓰였는가.

- [ ] **Step 1: 설정과 기반.** `web/vite.config.ts`: `base`는 `${(process.env.BASE_PATH ?? '/reading').replace(/\/+$/, '')}/`, 플러그인 `react()`·`tailwindcss()`, `server.proxy: { '/reading/api': 'http://127.0.0.1:8080' }`, `build: { outDir: 'dist', emptyOutDir: true }`. `web/index.html`: `lang="ko"`, viewport, `<meta name="robots" content="noindex, nofollow">`, 제목 `훕라 리딩클럽`, 파비콘. `styles.css`: `@import "tailwindcss"` + `@theme`에 위 토큰, 글꼴 import, `overflow-wrap: anywhere`를 본문 컨테이너에 적용, 포커스 링, `prefers-reduced-motion` 처리. 라우터 `basename`은 `import.meta.env.BASE_URL`에서 끝 슬래시를 뺀 값.
- [ ] **Step 2: API 클라이언트·훅·인증 구현.** 인증 컨텍스트는 `needsNickname`이 참이면 닫을 수 없는 별칭 창을, `requireLogin()` 호출 시 로그인 창을 연다. 로그인 창은 이메일 한 칸이며 서버가 `admin_key_required`를 돌려주면 키 칸을 추가로 보여 준다. 쓰기 요청이 401 `login_required`를 받으면(만료) `refresh()` 후 로그인 창으로 돌아간다 [RF4].
- [ ] **Step 3: Header·Layout·라우트 골격.** 헤더: 왼쪽 `훕라 리딩클럽`(홈 링크), 오른쪽 로그인 상태에 따라 `로그인` 또는 별칭(마이페이지 링크). 관리자에게만 `운영` 링크. 라우트: `/`, `/books/:bookId`, `/books/:bookId/threads/:threadId`, `/me`, `/admin`, `*`는 NotFound(이 작업에서는 페이지를 자리표시자로 두고 다음 작업들이 채운다).
- [ ] **Step 4: 빌드 확인.** `npm run typecheck`, `npm run build:web` 성공, `web/dist/index.html`에 `noindex` 메타 포함, 번들에 `dangerouslySetInnerHTML` 없음(`grep -r dangerouslySetInnerHTML web/src` 결과 없음).
- [ ] **Step 5: 브라우저 확인.** 임시 `DATA_DIR`로 서버를 띄우고(`npm run build` 후 `npm start`) Playwright로 `http://localhost:8080/reading/` 열기: 콘솔 오류·CSP 위반 없음, `로그인` 클릭 → `login-dialog` 보임, `admin1@example.com` 로그인 → `nickname-dialog`가 뜨고 Esc·바깥 클릭으로 닫히지 않음, 별칭 저장 → 닫히고 헤더에 별칭 표시, 새로고침해도 로그인 유지(쿠키 `Path=/reading/`).

---

### Task 18: 홈 화면

**Files:**
- Create: `web/src/pages/HomePage.tsx`, `web/src/components/{Hero,BookRow,MeetingSummary}.tsx`
- Modify: `web/src/App.tsx`

**Interfaces:**
- Consumes: `GET /books` → `BooksResponse`, `useResource`, `useAuth().version`, `markerFor`, `ProgressBar`, `safeHttpUrl`.
- Produces: `HomePage()`; `Hero()`(원고지 칸 + 형광펜 선 + `철학 고전 2권 함께 읽기`·`2027년 1월~3월`), `MeetingSummary(props: { book: BookSummary | null; signupFormUrl: string })`(다음 모임의 `meetingText`·`meetingPlace`, 신청 버튼 `1월 모임 신청하기`가 `signupFormUrl`로 새 탭(`rel="noopener noreferrer"`), `nextMeetingBookId`가 없으면 `예정된 모임이 없어요`), `BookRow(props: { book: BookSummary })`(`data-testid="book-card"`, 전체가 `/books/:id` 링크, 책 제목은 Hahmlet에 책 색 형광펜 띠, 내 진행률 바(로그인했고 진도가 있을 때), `참여 N명`·`문장 N`·`토론 N`).

- [ ] **Step 1: 구현.** 로딩·오류·빈 상태(책이 없을 때 `아직 등록된 책이 없어요`)를 모두 둔다. 로그인 상태가 바뀌면(`version`) 다시 불러온다.
- [ ] **Step 2: 확인.** `npm run typecheck`, `npm run build:web`.
- [ ] **Step 3: 브라우저 확인(데스크톱 1280×800, 모바일 390×844).** 익명: 원고지 칸 7개(`너 는 ␣ 누 구 니 ?`)와 선, `book-card` 2개(순서 자유론→소피의 세계), 다음 모임이 자유론(현재 날짜 2026-12-12 기준), 신청 링크 `href`가 `https://forms.gle/2vp2rajPZM7z6Juh9`, 가로 스크롤 없음. 로그인 후 진도를 넣은 책 카드에 진행률 바 표시. 스크린샷을 남겨 검토 항목(디자인 계획의 점검표)을 다시 대조한다.

---

### Task 19: 도서 상세 ① 안내와 읽기 진도

**Files:**
- Create: `web/src/pages/BookPage.tsx`, `web/src/components/{BookInfo,YouTubeCard,ChapterPicker,MemberProgress,ProgressSection}.tsx`
- Modify: `web/src/App.tsx`

**Interfaces:**
- Consumes: `GET /books/:id` → `BookDetail`, `GET /books/:id/progress` → `{ entries: ProgressEntry[] }`, `PUT /books/:id/progress`, `useAuth().requireLogin`, `groupByPart`, `chapterLabel`, `percentOf`, `parseYouTubeId`, `safeHttpUrl`.
- Produces: `BookPage()`(1단 `BookInfo`, 2단 `ProgressSection`, 3단 피드는 Task 20이 채울 자리 `<FeedSection book={...} myChapterNo={...} />`), `YouTubeCard(props: { url: string | null })`(영상 ID가 있으면 눌렀을 때만 `https://www.youtube-nocookie.com/embed/<id>` iframe 로드, `referrerpolicy="strict-origin-when-cross-origin"`, `allowfullscreen`, 항상 `YouTube에서 보기` 링크 병기; ID를 못 뽑으면 링크 카드만), `ChapterPicker(props: { chapters: Chapter[]; value: number; onPick(chapterNo: number): void; busy: boolean })`(부 단위 `<details>`, 현재 장이 든 부는 펼침, 각 장은 `chapter-option` 버튼, 선택·읽은 장 표시는 책 색 형광펜, 맨 위 `아직 시작 전` 선택지), `MemberProgress(props: { entries: ProgressEntry[]; color: string })`(`progress-member` 행: 별칭, 현재 장 제목, `%`, 바, 쪽수 메모), `ProgressSection`(버튼 `여기까지 읽었어요`, 쪽수 메모 입력 `쪽수 메모(선택)`, 저장 성공 시 토스트 `진도를 저장했어요`).

- [ ] **Step 1: 구현.** 비로그인에서 장을 누르면 `requireLogin()` 후 원래 동작을 이어서 수행. 저장 중에는 버튼 비활성(중복 클릭 방지 [RF5]). 도서 없음(404)이면 `책을 찾을 수 없어요` + 홈 링크. 데스크톱(`lg`)에서 안내+진도가 왼쪽 sticky 레일, 모바일은 위에서 아래로.
- [ ] **Step 2: 확인.** `npm run typecheck`, `npm run build:web`.
- [ ] **Step 3: 브라우저 확인.** `/reading/books/2`: 35장이 `1부 14 / 2부 10 / 3부 11`로 묶여 보이고 현재 장이 든 부만 펼쳐짐, 익명으로 장을 누르면 로그인 창 → 로그인 후 같은 동작 수행, 15장 선택 시 `43%`와 내 `progress-member` 행 표시, 유튜브 카드는 클릭 전 iframe 없음·클릭 후 iframe `src`가 `youtube-nocookie.com`, `/reading/books/999`는 안내 화면, 콘솔 오류·CSP 위반 없음.

---

### Task 20: 도서 상세 ② 문장 서랍·책 토론·스포일러 실드, 토론 상세

**Files:**
- Create: `web/src/components/{FeedSection,QuotesPanel,QuoteCard,QuoteComposer,ThreadsPanel,ThreadRow,ThreadComposer,SpoilerShield,LikeButton,TagFilter}.tsx`, `web/src/pages/ThreadPage.tsx`
- Modify: `web/src/pages/BookPage.tsx`, `web/src/App.tsx`

**Interfaces:**
- Consumes: Task 10~11의 API, `isSpoiler`, `chapterLabel`, `timeAgo`, `THREAD_TAG_LABELS`, `markerFor`, `useAuth`.
- Produces: `FeedSection(props: { book: BookDetail; myChapterNo: number })`(탭 `문장 서랍` / `책 토론`, 선택은 `?tab=quotes|threads`로 URL에 유지), `SpoilerShield(props: { active: boolean; children: ReactNode })`(`active`면 자식을 `filter: blur`로 덮고 `aria-hidden`, 버튼 `스포일러 주의 · 내용 보기`(`data-testid="spoiler-shield"`), 누르면 그 항목만 해제), `QuoteCard`(문장은 Hahmlet + 책 색 형광펜 밑줄, 별칭·`제N장` 라벨·쪽수·좋아요, 한 줄 생각, 내 글·관리자에게 삭제), `ThreadRow`(고정 글은 `고정`과 `운영진` 표시, 태그 라벨, 제목, 발췌, 댓글·좋아요 수, 장 태그 있으면 스포일러 실드), `QuoteComposer`·`ThreadComposer`(익명이면 입력창 대신 `로그인하고 남기기` 버튼, 글자 수 안내, 제출 중 비활성), `ThreadPage()`(`/books/:bookId/threads/:threadId`: 전문·댓글·댓글 작성·삭제·고정(관리자)·좋아요, `← 책으로` 링크, 가려야 하는 글이면 본문·댓글 전체를 실드로 덮음).
- 스포일러 규칙: 항목의 `chapterNo`가 있고 `chapterNo > myChapterNo`(익명·진도 없음은 0)일 때만 가린다. 장 태그가 없는 글은 가리지 않는다. 해제 상태는 메모리(React 상태)에만 둔다.
- 고정 문구: 작성 버튼 `문장 남기기`, `토론 올리기`, `댓글 남기기`; 빈 상태 `아직 남긴 문장이 없어요. 첫 문장을 남겨 보세요`, `아직 토론이 없어요. 읽다가 궁금한 점을 올려 보세요`.

- [ ] **Step 1: 구현.** 목록은 `before` 커서로 `더 보기`. 작성·삭제·좋아요 후 해당 목록만 다시 불러온다. 좋아요는 낙관적 갱신 없이 응답으로 갱신. 쓰기에서 401을 받으면 `refresh()` 후 로그인 창 [RF4]. 입력은 모두 텍스트로만 렌더링하고 줄바꿈은 `white-space: pre-wrap`.
- [ ] **Step 2: 확인.** `npm run typecheck`, `npm run build:web`.
- [ ] **Step 3: 브라우저 확인.** 사용자 A가 자유론 1장까지 진도, 사용자 B가 3장·5장에 태그한 문장과 토론을 작성한 상태에서 A 화면: 3장·5장 항목은 `spoiler-shield`로 가려지고 1장 이하·태그 없는 항목은 보임, 버튼을 누르면 그 항목만 해제, A가 진도를 3장으로 올리면(화면 새로고침 없이 `version` 갱신) 3장 항목의 가림이 사라지고 5장은 유지, 익명 방문자는 장 태그 글이 모두 가려짐, 고정 발제가 `책 토론` 맨 위, 토론 상세에서 댓글 작성, 관리자 계정으로 고정 해제·다시 고정, 같은 문장 `문장 남기기` 더블 클릭해도 한 건만 생성.

---

### Task 21: 마이페이지와 운영 화면

**Files:**
- Create: `web/src/pages/{MePage,AdminPage}.tsx`, `web/src/components/{AdminBooks,AdminBookForm,AdminMembers}.tsx`
- Modify: `web/src/App.tsx`

**Interfaces:**
- Consumes: `GET /users/me/activity`, `PATCH /users/me/nickname`, `POST /auth/logout`, `GET /admin/members`, `POST /admin/admins`, `DELETE /admin/admins/:userId`, `DELETE /admin/pending-admins/:id`, `POST /admin/books`, `PUT /admin/books/:bookId`, `parseChapterText`, `chaptersToText`, `safeHttpUrl`.
- Produces: `MePage()`(별칭 수정, `가입 이메일`(읽기 전용), 도서별 내 진도·문장·토론·댓글, `로그아웃`; 익명이면 로그인 안내), `AdminPage()`(관리자 아니면 `운영진만 볼 수 있어요`; 탭 `도서` / `관리자`), `AdminBookForm(props: { book?: BookDetail; onSaved(): void })`(필드: 제목, 저자, 모임 일시(표시 문구), 모임 날짜(선택, 날짜 입력), 모임 장소, Yes24 링크, 유튜브 링크, 정렬 순서, 표준 목차 텍스트 영역 — 한 줄에 한 장, `## 1부` 줄은 묶음 제목, 입력칸 아래에 이 규칙 안내), `AdminMembers()`(회원 표: 별칭·이메일·권한·마지막 로그인, 권한 부여/해제 버튼, `isEnvAdmin`이면 해제 버튼 비활성과 안내 `서버 설정(ADMIN_EMAILS)으로 지정된 관리자예요`; 사전 등록 입력 `이메일로 운영진 미리 등록`과 대기 목록·삭제).

- [ ] **Step 1: 구현.** 서버 오류 코드 `last_admin`·`env_admin`·`nickname_taken`은 사용자 말로 풀어서 보여 준다(예: `마지막 관리자는 해제할 수 없어요`). 본인을 해제해 권한을 잃으면 `refresh()` 후 홈으로.
- [ ] **Step 2: 확인.** `npm run typecheck`, `npm run build:web`.
- [ ] **Step 3: 브라우저 확인.** 마이페이지에서 별칭 변경·중복 시 안내, 이메일은 본인 것만 읽기 전용, 로그아웃 후 헤더가 `로그인`으로, 관리자 계정으로 새 책 등록(장 3줄 + `## 1부` 묶음)·수정(장 줄이기), 일반 회원은 `/admin`에서 안내만, 사전 등록한 이메일로 로그인하면 관리자가 되고(키 설정 없음) 마지막 관리자 해제 시도에서 안내 문구.

---

### Task 22: 브라우저 품질 점검(모바일·데스크톱·접근성)

**Files:**
- Modify: 점검에서 발견된 파일(대부분 `web/src/**`)

- [ ] **Step 1: 전체 흐름 한 바퀴.** 임시 DB로 서버를 띄우고 사용자 3명(관리자 1, 회원 2)으로 홈 → 도서 상세 → 진도 → 문장 → 토론·댓글 → 마이페이지 → 운영을 지난다. 각 화면을 모바일 390×844와 데스크톱 1280×800 스크린샷으로 확인한다.
- [ ] **Step 2: 점검 항목(전부 확인하고 결과를 기록).**
  - 콘솔에 오류·CSP 위반 없음(모든 화면). 네트워크 요청이 같은 출처와 (유튜브 클릭 시) `youtube-nocookie.com`뿐.
  - [RF5] 줄바꿈 없는 200자 문자열과 500자짜리 URL을 문장·토론·댓글·별칭 근처에 넣어도 `document.documentElement.scrollWidth <= window.innerWidth`(가로 스크롤 없음), CRLF가 섞인 붙여넣기가 줄바꿈 그대로 보임.
  - [RF4] 세션 쿠키를 지우고(`document.cookie`로는 HttpOnly라 안 되므로 Playwright 컨텍스트에서 쿠키 삭제) 문장 남기기 → 로그인 창이 뜨고, 로그인 후 입력해 둔 내용이 남아 있는지(사라지면 사라진다고 안내하거나 보존하도록 수정).
  - 키보드만으로 로그인→진도→문장 작성 가능, 포커스 링 보임, 대화상자 안에서 Tab이 갇힘, 별칭 창은 Esc로 안 닫히고 로그인 창은 닫힘.
  - `prefers-reduced-motion: reduce` 에뮬레이션에서 홈 형광펜 선이 정지 상태로 완성되어 보임.
  - 본문 대비 4.5:1 이상(먹/종이, 초록 버튼 글자 포함)과 눌러야 하는 요소 높이 48px 이상을 눈대중이 아니라 계산값/요소 크기로 확인.
  - 디자인 계획의 검토 항목을 스크린샷과 대조해 기본값으로 흐른 곳이 있으면 고친다.
- [ ] **Step 3: 수정 후 재확인.** `npm run typecheck`, `npm test`, `npm run build`, 고친 화면을 다시 스크린샷으로 확인.

---

### Task 23: Docker, Compose, Nginx 배포 파일과 검증

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `compose.yaml`, `.env.example`, `deploy/nginx-reading.conf`
- Modify: `README.md`

**Interfaces:**
- Produces: 설계 문서 §10 그대로.
  - `Dockerfile`: `node:22-alpine` 3단계(`build`: `npm ci` + `npm run build` / `prod-deps`: `npm ci --omit=dev` / 런타임: `node_modules`, `dist`, `web/dist`, `package.json` 복사). `ENV NODE_ENV=production NODE_OPTIONS=--max-old-space-size=192 PORT=8080 BASE_PATH=/reading DATA_DIR=/data WEB_DIST=/app/web/dist`, `/data`를 `node:node` 소유로 만들고 `USER node`, `EXPOSE 8080`, `HEALTHCHECK`(`wget -q -O /dev/null http://127.0.0.1:8080/reading/api/health`), `CMD ["node", "--disable-warning=ExperimentalWarning", "dist/server/index.js"]`.
  - `compose.yaml`: 서비스·컨테이너 이름 `reading-club`, `build: .`, `restart: unless-stopped`, `init: true`, `mem_limit: 256m`, `expose: ["8080"]`(ports 없음), `volumes: ["./data:/data"]`, `environment`(`NODE_ENV`, `NODE_OPTIONS: --max-old-space-size=192`, `ADMIN_EMAILS: ${ADMIN_EMAILS:-}`, `ADMIN_LOGIN_KEY: ${ADMIN_LOGIN_KEY:-}`, `SIGNUP_FORM_URL: ${SIGNUP_FORM_URL:-}` 빈 값이면 앱 기본값 사용), 로그 `json-file` 10m×3, 네트워크 `default`가 `external: true, name: calendar_default`. `./data` 권한 안내(`mkdir -p data && sudo chown 1000:1000 data`) 주석.
  - `.env.example`: `ADMIN_EMAILS=admin1@example.com,admin2@example.com`, `ADMIN_LOGIN_KEY=`(설명: 비워 두면 이메일만으로 관리자 로그인, 설정하면 관리자 로그인에 키 필요), `SIGNUP_FORM_URL=`, 나머지(PORT 등)는 주석으로 기본값만 안내.
  - `deploy/nginx-reading.conf`: 설계 문서 §10의 location 조각(변수 + `resolver 127.0.0.11 valid=10s ipv6=off`, `proxy_pass $reading_upstream;`(URI 없음), `Host $host`, `X-Real-IP $remote_addr`, `X-Forwarded-For $remote_addr`, `X-Forwarded-Proto $scheme`, `client_max_body_size 64k`, `proxy_read_timeout 30s`, `location = /reading { return 301 /reading/; }`)과 한국어 주석(왜 변수를 쓰는지, CDN 앞단이 있으면 `real_ip` 설정 필요).

- [ ] **Step 1: 파일 작성.** `.dockerignore`: `node_modules`, `dist`, `web/dist`, `data`, `.git`, `.env*`, `docs`, `*.md`(README 제외 필요 없음), `scripts`.
- [ ] **Step 2: 이미지 빌드.** `docker build -t reading-club:test .` 성공, `docker image ls reading-club:test`로 크기 기록, 이미지 안에 테스트 파일·`.env`·`data`가 없음(`docker run --rm reading-club:test sh -c 'find /app -name "*.test.*" -o -name ".env*" | head'` 비어 있음).
- [ ] **Step 3: Compose 기동.** 로컬에 `calendar_default`가 없으면 `docker network create calendar_default`(이 작업에서 만들었음을 기억해 끝에 지운다), `mkdir -p data`, `ADMIN_EMAILS=admin1@example.com docker compose up -d --build`, `docker compose ps`가 healthy, `docker compose exec reading-club id`가 `uid=1000(node)`, `docker stats --no-stream reading-club`의 메모리 한도가 `256MiB`와 사용량 기록, `docker compose config`에 `ports`가 없음, 호스트에서는 접근 불가(`curl -m 2 localhost:8080`이 실패)이고 같은 네트워크의 컨테이너에서는 `http://reading-club:8080/reading/api/health`가 `{"ok":true}`. `/mnt/d`(Windows 드라이브) 바인드 마운트에서 SQLite WAL이 오류를 내면 그 사실을 기록하고 이름 있는 볼륨으로 바꿔 기능 검증을 이어간다(실서버 Linux 디스크에서는 해당 없음).
- [ ] **Step 4: Nginx 검증.** `nginx:alpine` 컨테이너를 같은 네트워크에 띄우고(호스트 포트 18080 공개, 이 테스트 전용) `server { listen 80; include /etc/nginx/reading.conf; }` 래퍼에 `deploy/nginx-reading.conf`를 마운트: `nginx -t` 통과, `curl -si localhost:18080/reading` → 301 `/reading/`, `curl -s localhost:18080/reading/api/health` → `{"ok":true}`, `curl -s localhost:18080/reading/ | grep noindex` 성공(경로 재작성 없이 전달됨), `curl -s -o /dev/null -w '%{http_code}' -H 'X-Real-IP: 9.9.9.9' ...`로 로그인 요청 16번째가 429이고 nginx가 클라이언트의 `X-Forwarded-For` 위조값을 덮어쓰는지(서버 로그 아닌 응답 동작)를 확인. 그다음 `docker compose stop reading-club` 후 nginx 컨테이너를 재시작해도 **뜬다**(요청은 502), `docker compose start reading-club` 후 요청이 다시 200. 리터럴 `proxy_pass http://reading-club:8080;`로 바꾼 대조군에서는 같은 상황에 nginx가 `host not found in upstream`으로 못 뜨는 것을 한 번 확인해 변수 방식의 이유를 기록한다.
- [ ] **Step 5: 정리.** 이 작업에서 만든 컨테이너·이미지·네트워크(`calendar_default` 포함)·`data/`를 지운다. 이미 있던 것은 건드리지 않는다. README에 실행(개발·프로덕션)·환경변수·배포(`docker compose up -d --build`, nginx 조각 붙이기, `data` 권한)·테스트 명령을 간결히 적는다.
- [ ] **Step 6: 체크포인트.** 위 확인 결과를 최종 보고에 쓸 수 있게 기록.

---

### Task 24: 최종 검증과 보고

**Files:**
- 변경 없음(문제가 나오면 해당 파일 수정)

- [ ] **Step 1: 깨끗한 상태에서 전부 실행.** `rm -rf dist web/dist` 후 `npm run typecheck` → 오류 0, `npm test` → 실패 0(통과 개수 기록), `npm run build` → 오류 0(번들 크기 기록).
- [ ] **Step 2: 스모크.** `npm run smoke` → 점검 1~11 모두 ✔(이번에는 11도 실행), 종료 코드 0. 출력표를 보고에 그대로 쓴다.
- [ ] **Step 3: 요구사항 대조.** 설계 문서 §3(제약)·§7(API)·§8(화면)·§9(보안)·§12(제 판단)를 한 줄씩 대조해 빠진 것을 고치고, 시드 문자열은 `scripts/smoke.mjs`·`server/seed.test.ts`가 원문과 일치함을 확인.
- [ ] **Step 4: 정리.** 임시 파일·로컬 DB(`data/`)·남은 프로세스 정리, `git status`로 의도한 파일만 있는지 확인(`data/`·`dist/`·`web/dist/`·`node_modules/`는 무시됨). 커밋은 하지 않고 사용자에게 제안한다.
- [ ] **Step 5: 보고.** 사용자 요청 3번 항목(관리자 로그인 `role`/`needsNickname`, 별칭 저장 후 `email` 비노출, 도서→진도→문장→토론·댓글 흐름)의 실제 결과, 타입 체크·빌드 결과, Docker·nginx 검증 결과(못 한 것이 있으면 이유), 제 판단 목록과 설계 문서 대비 달라진 점, 라이브러리 버전 고정 여부, 위험(이메일만 로그인과 `ADMIN_LOGIN_KEY` 권장, `data/` 권한)을 한국어로 간결하게 쓴다.

---

## Self-Review

- **설계 문서 대비 커버리지:** §3 제약 → Task 1·6·7·14·17·23. §6 모델 → Task 2. §7 API → Task 7~13(각 엔드포인트가 한 작업에 대응). §8 화면 → Task 17~22. §9 보안 → Task 6(헤더·JSON 전용·본문 제한)·7(세션·키·제한)·4(정리)·17·22. §10 배포 → Task 23. §11 검증 → Task 15·22·23·24. §12 제 판단 14개 → 좋아요(10·11), 별칭 중복(7), 비로그인 가림(20), 시드 작성자(3·11), 장 제목(3), 라벨(3), `meeting_date`(8), 삭제만(10·11), env 관리자(12), 별칭 필수(7), 발췌(11), 세션·비루트(7·23), 장 목록 수정(8), `.gitignore`(1).
- **타입 일관성:** `AppDeps`·`AppEnv`·`SessionUser`·`requireUser/Writer/Admin`·`requireBook`·`percentOf`·`markerFor`·`useResource`·`useAuth` 이름과 시그니처가 정의 작업과 사용 작업에서 같다. `ProgressEntry`는 진도 목록, 진도 PUT 응답, `ActivityBook.progress`에서 같은 모양. 응답 코드 규칙(생성 201, 삭제 `{ ok: true }`)은 "공통 명령"에 한 번만 적었다.
- **Review Focus:** 다섯 항목 각각에 테스트가 걸려 있다 — RF1(Task 7), RF2(Task 4·7), RF3(Task 4·8~12·14), RF4(Task 7, 화면은 17·22), RF5(Task 4·10, 화면은 22).
- **비율:** 코드 블록은 계약(`shared/api-types.ts`, 시그니처)과 테스트 단언에 한정했고 구현 본문은 쓰지 않았다.

import { createHash, randomBytes } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { MeUser } from '../shared/api-types.ts';
import type { Config } from './config.ts';
import { one, run, type Db } from './db.ts';
import { E } from './errors.ts';
import { addDays, toIso } from './time.ts';
import type { AppDeps, AppEnv, SessionUser } from './types.ts';

export type { SessionUser } from './types.ts';

export const SESSION_COOKIE = 'rc_session';

/** 32바이트 난수를 base64url로 쓴 길이(43자). 형식이 다르면 DB를 조회하지 않고 익명으로 본다. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** 새 세션을 만들고 원본 토큰을 돌려준다. DB에는 해시만 저장한다. */
export function createSession(db: Db, userId: number, now: Date, ttlDays: number): string {
  const token = randomBytes(32).toString('base64url');
  run(
    db,
    'INSERT INTO sessions(token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    hashToken(token),
    userId,
    toIso(now),
    toIso(addDays(now, ttlDays)),
  );
  return token;
}

/** 없는·만료된·형식이 틀린 토큰은 null. `role`은 매번 users에서 읽어 권한 변경이 바로 반영된다. */
export function findSessionUser(db: Db, token: string | undefined, now: Date): SessionUser | null {
  if (token === undefined || !TOKEN_PATTERN.test(token)) return null;
  return (
    one<SessionUser>(
      db,
      `SELECT u.id, u.email, u.nickname, u.role
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ?`,
      hashToken(token),
      toIso(now),
    ) ?? null
  );
}

export function deleteSession(db: Db, token: string): void {
  run(db, 'DELETE FROM sessions WHERE token_hash = ?', hashToken(token));
}

export function purgeExpiredSessions(db: Db, now: Date): number {
  return run(db, 'DELETE FROM sessions WHERE expires_at <= ?', toIso(now)).changes;
}

/** `ADMIN_EMAILS` 환경변수로 지정된 관리자인지(화면에서 해제할 수 없다). */
export function isEnvAdmin(config: Config, email: string): boolean {
  return config.adminEmails.has(email);
}

/** 이 이메일이 로그인하면 관리자가 되는지: 환경변수, 사전 등록, 이미 관리자인 회원 중 하나. */
export function wouldBeAdmin(db: Db, config: Config, email: string): boolean {
  if (isEnvAdmin(config, email)) return true;
  return (
    one<{ found: number }>(
      db,
      `SELECT 1 AS found FROM admin_emails WHERE email = ?
       UNION ALL
       SELECT 1 FROM users WHERE email = ? AND role = 'admin'`,
      email,
      email,
    ) !== undefined
  );
}

const USER_COLUMNS = 'id, email, nickname, role';

/**
 * 가입하거나 기존 계정을 찾고, 관리자 대상이면 승격하며, 마지막 로그인 시각을 갱신한다.
 * 한 번에 여러 문장을 쓰므로 호출하는 쪽이 `transaction()` 안에서 부른다(세션 생성과 같은 트랜잭션).
 */
export function loginOrCreateUser(db: Db, config: Config, email: string, now: Date): SessionUser {
  const stamp = toIso(now);
  const admin = wouldBeAdmin(db, config, email);
  run(
    db,
    `INSERT INTO users(email, role, created_at, last_login_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(email) DO NOTHING`,
    email,
    admin ? 'admin' : 'member',
    stamp,
    stamp,
  );
  if (admin) run(db, "UPDATE users SET role = 'admin' WHERE email = ? AND role != 'admin'", email);
  run(db, 'UPDATE users SET last_login_at = ? WHERE email = ?', stamp, email);
  const user = one<SessionUser>(db, `SELECT ${USER_COLUMNS} FROM users WHERE email = ?`, email);
  if (user === undefined) throw new Error('로그인 처리 중 사용자를 찾을 수 없어요');
  return user;
}

/** 기동 시: `ADMIN_EMAILS`에 있는 기존 회원을 관리자로 올린다. 승격한 사람 수를 돌려준다. */
export function applyAdminBootstrap(db: Db, config: Config): number {
  let promoted = 0;
  for (const email of config.adminEmails) {
    promoted += run(db, "UPDATE users SET role = 'admin' WHERE email = ? AND role != 'admin'", email).changes;
  }
  return promoted;
}

export function toMeUser(user: SessionUser): MeUser {
  return { id: user.id, email: user.email, nickname: user.nickname, role: user.role };
}

/** 요청마다 쿠키의 세션을 찾아 `c.var.user`에 넣는다(없으면 null). */
export function sessionMiddleware(deps: AppDeps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set('user', findSessionUser(deps.db, getCookie(c, SESSION_COOKIE), deps.clock()));
    await next();
  };
}

/** `require*` 미들웨어 뒤의 핸들러에서 로그인 사용자를 꺼낸다. */
export function mustUser(c: Context<AppEnv>): SessionUser {
  const user = c.get('user');
  if (user === null || user === undefined) throw E.loginRequired();
  return user;
}

/** 로그인만 필요: 401 login_required. */
export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  mustUser(c);
  await next();
};

/** 글 작성·좋아요: 로그인(401)과 별칭(403 nickname_required)이 모두 필요. 팝업은 UX일 뿐 강제는 여기서 한다. */
export const requireWriter: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (mustUser(c).nickname === null) throw E.nicknameRequired();
  await next();
};

/** 운영진 전용: 401, 관리자가 아니면 403 forbidden. */
export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (mustUser(c).role !== 'admin') throw E.forbidden('운영진만 할 수 있어요');
  await next();
};

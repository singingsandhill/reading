import { createHash, timingSafeEqual } from 'node:crypto';
import { getConnInfo } from '@hono/node-server/conninfo';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { CookieOptions } from 'hono/utils/cookie';
import type { AuthState } from '../../shared/api-types.ts';
import { LIMITS } from '../../shared/constants.ts';
import {
  createSession,
  deleteSession,
  loginOrCreateUser,
  SESSION_COOKIE,
  toMeUser,
  wouldBeAdmin,
} from '../auth.ts';
import type { Config } from '../config.ts';
import { transaction } from '../db.ts';
import { ApiError, E } from '../errors.ts';
import { clientIp } from '../rate-limit.ts';
import type { AppDeps, AppEnv } from '../types.ts';
import { parseEmail, readJsonObject } from '../validate.ts';

function cookieOptions(config: Config): CookieOptions {
  return {
    path: `${config.basePath}/`,
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.isProduction,
  };
}

function socketAddress(c: Context): string | undefined {
  try {
    return getConnInfo(c).remote.address;
  } catch {
    return undefined; // 테스트처럼 실제 소켓이 없는 경우
  }
}

/** 길이가 달라도 같은 시간이 걸리도록 해시한 뒤 상수 시간으로 비교한다. */
function safeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest();
  const right = createHash('sha256').update(b).digest();
  return timingSafeEqual(left, right);
}

export function authRoutes(deps: AppDeps): Hono<AppEnv> {
  const { db, config } = deps;
  const app = new Hono<AppEnv>();

  app.post('/login', async (c) => {
    // 형식이 틀린 요청도 한도에 포함한다(계정 만들기·키 대입 시도를 막는다).
    const limit = deps.loginLimiter.hit(clientIp(c.req.raw.headers, socketAddress(c)));
    if (!limit.allowed) throw E.tooMany(limit.retryAfterSec);

    const body = await readJsonObject(c);
    const email = parseEmail(body.email);

    // 관리자 키는 계정·세션을 만들기 전에 확인한다: 실패해도 아무것도 남지 않는다.
    if (config.adminLoginKey !== null && wouldBeAdmin(db, config, email)) {
      const key = body.adminKey;
      if (key === undefined || key === null || key === '') {
        throw new ApiError(401, 'admin_key_required', '운영진 키를 입력해 주세요');
      }
      if (typeof key !== 'string' || key.length > LIMITS.adminKey.max || !safeEqual(key, config.adminLoginKey)) {
        throw new ApiError(401, 'admin_key_invalid', '운영진 키가 맞지 않아요');
      }
    }

    const now = deps.clock();
    const { user, token } = transaction(db, () => {
      const loggedIn = loginOrCreateUser(db, config, email, now);
      return { user: loggedIn, token: createSession(db, loggedIn.id, now, config.sessionDays) };
    });
    setCookie(c, SESSION_COOKIE, token, { ...cookieOptions(config), maxAge: config.sessionDays * 24 * 60 * 60 });
    const state: AuthState = { user: toMeUser(user), needsNickname: user.nickname === null };
    return c.json(state);
  });

  app.post('/logout', (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token !== undefined) deleteSession(db, token);
    deleteCookie(c, SESSION_COOKIE, cookieOptions(config));
    return c.json({ ok: true });
  });

  app.get('/me', (c) => {
    const user = c.get('user');
    const state: AuthState = {
      user: user === null || user === undefined ? null : toMeUser(user),
      needsNickname: user !== null && user !== undefined && user.nickname === null,
    };
    return c.json(state);
  });

  return app;
}

import type { Role } from '../shared/api-types.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import type { RateLimiter } from './rate-limit.ts';
import type { Clock } from './time.ts';

/** 요청마다 DB에서 읽은 로그인 사용자. `role`도 매번 읽으므로 권한 변경이 바로 반영된다. */
export interface SessionUser {
  id: number;
  email: string;
  nickname: string | null;
  role: Role;
}

export interface AppDeps {
  db: Db;
  config: Config;
  clock: Clock;
  loginLimiter: RateLimiter;
  /** 요청 로그(메서드·경로·상태·시간)를 stdout에 남긴다. 이메일은 경로에 없으므로 남지 않는다. */
  accessLog?: boolean;
}

export type AppEnv = { Variables: { user: SessionUser | null } };

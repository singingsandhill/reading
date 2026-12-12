import type { Server } from 'node:http';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { applyAdminBootstrap, purgeExpiredSessions } from './auth.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db.ts';
import { createRateLimiter, LOGIN_RATE } from './rate-limit.ts';
import { seedIfEmpty } from './seed.ts';

/** 서버 진입점: 설정 → DB(+시드·관리자 부트스트랩) → 앱 → 기동. SIGTERM/SIGINT에서 깨끗이 종료한다. */

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const FORCE_EXIT_MS = 8_000;

const config = loadConfig();
const db = openDb(config.dbPath);
const seeded = seedIfEmpty(db);
const promoted = applyAdminBootstrap(db, config);
purgeExpiredSessions(db, new Date());

const loginLimiter = createRateLimiter(LOGIN_RATE);
const app = createApp({ db, config, loginLimiter, accessLog: true });

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  // 이메일 같은 개인정보는 로그에 남기지 않는다.
  console.log(
    `reading-club: http://${info.address}:${info.port}${config.basePath}/ ` +
      `(db=${config.dbPath}, 시드=${seeded ? '적재' : '건너뜀'}, 관리자 승격=${promoted}명, ` +
      `관리자 키=${config.adminLoginKey === null ? '미설정' : '설정됨'})`,
  );
});

// 만료된 세션과 로그인 제한 기록을 주기적으로 정리해 메모리·DB 크기를 일정하게 유지한다.
const janitor = setInterval(() => {
  purgeExpiredSessions(db, new Date());
  loginLimiter.sweep();
}, SIX_HOURS_MS);
janitor.unref();

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`reading-club: ${signal} 받음, 종료합니다`);
  clearInterval(janitor);
  const force = setTimeout(() => {
    console.error('reading-club: 정상 종료 시간 초과, 강제 종료');
    process.exit(1);
  }, FORCE_EXIT_MS);
  force.unref();
  server.close(() => {
    db.close(); // WAL을 체크포인트하고 닫는다
    process.exit(0);
  });
  (server as Server).closeIdleConnections?.();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { sessionMiddleware } from './auth.ts';
import { E } from './errors.ts';
import { errorHandler, jsonOnly, noStore, payloadLimit, securityHeaders } from './guards.ts';
import { createRateLimiter, LOGIN_RATE } from './rate-limit.ts';
import { adminBooksRoutes } from './routes/admin-books.ts';
import { adminMembersRoutes } from './routes/admin-members.ts';
import { authRoutes } from './routes/auth.ts';
import { booksRoutes } from './routes/books.ts';
import { progressRoutes } from './routes/progress.ts';
import { quotesRoutes } from './routes/quotes.ts';
import { threadsRoutes } from './routes/threads.ts';
import { staticRoutes } from './static.ts';
import { usersRoutes } from './routes/users.ts';
import type { AppDeps, AppEnv } from './types.ts';

export type { AppDeps, AppEnv, SessionUser } from './types.ts';

/**
 * 앱 조립. 루트 앱에 보안 헤더·오류 처리를 걸고, `config.basePath` 아래에 `/api` 그룹을 만든다.
 * 테스트에서도 같은 함수를 쓰므로 시계·제한기를 주입할 수 있다.
 */
export function createApp(partial: Pick<AppDeps, 'db' | 'config'> & Partial<AppDeps>): Hono<AppEnv> {
  const deps: AppDeps = {
    db: partial.db,
    config: partial.config,
    clock: partial.clock ?? (() => new Date()),
    loginLimiter: partial.loginLimiter ?? createRateLimiter(LOGIN_RATE),
    accessLog: partial.accessLog ?? false,
  };
  const { basePath } = deps.config;

  const root = new Hono<AppEnv>();
  if (deps.accessLog) root.use(logger());
  root.use(securityHeaders());
  root.onError(errorHandler);
  if (basePath !== '') root.get(basePath, (c) => c.redirect(`${basePath}/`, 301));

  const app = root.basePath(basePath);

  const api = new Hono<AppEnv>();
  api.use(noStore, payloadLimit, jsonOnly);
  api.use(sessionMiddleware(deps));
  api.get('/health', (c) => c.json({ ok: true }));
  api.route('/auth', authRoutes(deps));
  api.route('/users', usersRoutes(deps));
  api.route('/books', booksRoutes(deps));
  api.route('/books', progressRoutes(deps));
  api.route('/', quotesRoutes(deps));
  api.route('/', threadsRoutes(deps));
  api.route('/admin', adminBooksRoutes(deps));
  api.route('/admin', adminMembersRoutes(deps));
  // 이후 작업에서 도서·진도·문장·토론·운영 라우트가 이 줄 위에 붙는다.
  api.all('*', () => {
    throw E.notFound('요청한 API를 찾을 수 없어요');
  });
  app.route('/api', api);
  // 정적 화면은 API 뒤에 붙는다(API의 JSON 404를 SPA 폴백이 가로채지 않도록).
  app.route('/', staticRoutes({ webDist: deps.config.webDist, basePath }));

  return root;
}

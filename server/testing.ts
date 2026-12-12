/** 테스트 전용 하니스(빌드에서 제외). 메모리 DB와 주입한 시계로 앱을 만들고, 쿠키를 기억하는 클라이언트를 제공한다. */
import assert from 'node:assert/strict';
import type { Hono } from 'hono';
import { createApp, type AppEnv } from './app.ts';
import { loadConfig, type Config } from './config.ts';
import { openDb, type Db } from './db.ts';
import { seedIfEmpty } from './seed.ts';

export interface TestRes {
  status: number;
  headers: Headers;
  // 테스트에서 응답 모양을 자유롭게 검사하려고 any로 둔다.
  // biome-ignore lint: test helper
  json: any;
  text: string;
}

const SESSION_COOKIE_NAME = 'rc_session';

export class TestClient {
  /** `rc_session=<토큰>` 형태. 로그아웃·만료 응답을 받으면 null. 직접 넣어 깨진 쿠키를 시험할 수도 있다. */
  cookie: string | null = null;
  app: Hono<AppEnv>;

  constructor(app: Hono<AppEnv>) {
    this.app = app;
  }

  /** `path`는 `/reading/api` 기준 상대 경로. `/reading`으로 시작하면 그대로 쓴다. */
  async request(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<TestRes> {
    const url = path.startsWith('/reading') ? path : `/reading/api${path}`;
    const sent: Record<string, string> = { ...headers };
    const init: RequestInit = { method, headers: sent };
    if (body !== undefined) {
      init.body = JSON.stringify(body);
      sent['content-type'] ??= 'application/json';
    }
    if (this.cookie !== null) sent.cookie = this.cookie;
    const res = await this.app.request(url, init);
    this.remember(res);
    const text = await res.text();
    let json: unknown;
    try {
      json = text === '' ? undefined : JSON.parse(text);
    } catch {
      json = undefined;
    }
    return { status: res.status, headers: res.headers, json, text };
  }

  get(path: string, headers?: Record<string, string>) {
    return this.request('GET', path, undefined, headers);
  }
  post(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.request('POST', path, body, headers);
  }
  put(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.request('PUT', path, body, headers);
  }
  patch(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.request('PATCH', path, body, headers);
  }
  del(path: string, headers?: Record<string, string>) {
    return this.request('DELETE', path, undefined, headers);
  }

  private remember(res: Response): void {
    for (const header of res.headers.getSetCookie()) {
      const [pair = '', ...attributes] = header.split(';').map((part) => part.trim());
      const eq = pair.indexOf('=');
      if (pair.slice(0, eq) !== SESSION_COOKIE_NAME) continue;
      const value = pair.slice(eq + 1);
      const expired = value === '' || attributes.some((attribute) => /^max-age=0$/i.test(attribute));
      this.cookie = expired ? null : `${SESSION_COOKIE_NAME}=${value}`;
    }
  }
}

export interface TestCtx {
  app: Hono<AppEnv>;
  db: Db;
  config: Config;
  /** 이후 요청부터 서버 시계를 바꾼다. */
  setNow(date: Date): void;
  client(): TestClient;
  /** 로그인하고(필요하면 별칭까지 저장한) 클라이언트를 돌려준다. */
  loginAs(email: string, nickname?: string): Promise<TestClient>;
}

export function makeApp(options: { env?: Record<string, string>; seed?: boolean; now?: Date } = {}): TestCtx {
  let now = options.now ?? new Date('2027-01-10T03:00:00Z');
  const config = loadConfig({ ADMIN_EMAILS: 'admin1@example.com', ...options.env });
  const db = openDb(':memory:');
  if (options.seed === true) seedIfEmpty(db, now);
  const app = createApp({ db, config, clock: () => now });

  return {
    app,
    db,
    config,
    setNow: (date) => {
      now = date;
    },
    client: () => new TestClient(app),
    loginAs: async (email, nickname) => {
      const client = new TestClient(app);
      const login = await client.post('/auth/login', { email });
      assert.equal(login.status, 200, `로그인 실패: ${login.text}`);
      if (nickname !== undefined) {
        const saved = await client.patch('/users/me/nickname', { nickname });
        assert.equal(saved.status, 200, `별칭 저장 실패: ${saved.text}`);
      }
      return client;
    },
  };
}

/** 응답 본문 어디에도 주어진 이메일이 들어 있지 않음을 단언한다(프라이버시 회귀 방지). */
export function expectNoEmails(res: TestRes, emails: string[]): void {
  const haystack = res.text.toLowerCase();
  for (const email of emails) {
    assert.ok(!haystack.includes(email.toLowerCase()), `응답에 이메일이 노출됨: ${email}`);
  }
}

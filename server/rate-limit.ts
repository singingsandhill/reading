/** 고정 창 방식의 메모리 속도 제한기. 로그인 요청(`POST /auth/login`)에 쓴다. */

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** 거부됐을 때 다시 시도할 수 있기까지 남은 초(허용이면 0). */
  retryAfterSec: number;
}

export interface RateLimiter {
  hit(key: string): RateLimitResult;
  /** 창이 끝난 키를 지운다(주기적으로 불러 메모리 상한을 지킨다). */
  sweep(): void;
  size(): number;
}

/** 분당 15회. */
export const LOGIN_RATE = { limit: 15, windowMs: 60_000 } as const;

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
  /** 동시에 기억하는 키 수의 상한(기본 10,000). 넘으면 만료분을 정리하고, 그래도 넘으면 가장 오래된 키부터 지운다. */
  maxKeys?: number;
}): RateLimiter {
  const { limit, windowMs } = options;
  const now = options.now ?? Date.now;
  const maxKeys = options.maxKeys ?? 10_000;
  const entries = new Map<string, { count: number; resetAt: number }>();

  function sweep(): void {
    const current = now();
    for (const [key, entry] of entries) {
      if (entry.resetAt <= current) entries.delete(key);
    }
  }

  function makeRoom(): void {
    if (entries.size < maxKeys) return;
    sweep();
    while (entries.size >= maxKeys) {
      const oldest = entries.keys().next();
      if (oldest.done) break;
      entries.delete(oldest.value);
    }
  }

  function hit(key: string): RateLimitResult {
    const current = now();
    let entry = entries.get(key);
    if (entry !== undefined && entry.resetAt <= current) {
      entries.delete(key);
      entry = undefined;
    }
    if (entry === undefined) {
      makeRoom();
      entry = { count: 0, resetAt: current + windowMs };
      entries.set(key, entry);
    }
    entry.count = Math.min(entry.count + 1, limit + 1);
    const allowed = entry.count <= limit;
    return {
      allowed,
      remaining: Math.max(0, limit - entry.count),
      retryAfterSec: allowed ? 0 : Math.max(1, Math.ceil((entry.resetAt - current) / 1000)),
    };
  }

  return { hit, sweep, size: () => entries.size };
}

const MAX_IP_LENGTH = 64;

function tidy(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  let text = value.trim();
  if (text === '') return undefined;
  if (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(text)) text = text.slice(7); // IPv4 매핑 주소
  return text.slice(0, MAX_IP_LENGTH);
}

/**
 * 요청한 쪽의 IP. 프록시(nginx)가 넘겨 준 `X-Real-IP`를 먼저, 없으면 `X-Forwarded-For`의 첫 값,
 * 그것도 없으면 소켓 주소. 호스트 포트를 열지 않고 nginx 뒤에서만 도는 배포를 전제로 한다.
 */
export function clientIp(headers: { get(name: string): string | null }, socketAddress?: string): string {
  return (
    tidy(headers.get('x-real-ip')) ??
    tidy(headers.get('x-forwarded-for')?.split(',')[0]) ??
    tidy(socketAddress) ??
    'unknown'
  );
}

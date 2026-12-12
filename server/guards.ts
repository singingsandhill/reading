import type { Context, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ApiError, toErrorBody } from './errors.ts';

export const MAX_BODY_BYTES = 64 * 1024;

/**
 * 모든 응답에 붙는 보안 헤더. HSTS는 보내지 않는다: 이 앱은 도메인(datedate.site)의 하위 경로일 뿐이라
 * `includeSubDomains`가 붙은 HSTS를 여기서 걸면 도메인 전체에 영향을 준다(필요하면 nginx에서 설정).
 * `Referrer-Policy`는 유튜브 임베드가 Referer를 요구해서 `no-referrer`가 아닌 값을 쓴다.
 */
export function securityHeaders(): MiddlewareHandler {
  const secure = secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      frameSrc: ['https://www.youtube-nocookie.com'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
    referrerPolicy: 'strict-origin-when-cross-origin',
    xFrameOptions: 'DENY',
    strictTransportSecurity: false,
  });
  return async (c, next) => {
    await secure(c, next);
    c.header('X-Robots-Tag', 'noindex, nofollow');
  };
}

/** API 응답은 캐시하지 않는다(사용자별 내용이 섞이지 않게). */
export const noStore: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
};

function isJson(contentType: string | undefined): boolean {
  return contentType !== undefined && /^application\/json\s*(;|$)/i.test(contentType.trim());
}

/**
 * 본문을 보내는 쓰기 요청은 `application/json`만 받는다. 다른 사이트의 폼 전송(urlencoded·multipart·text/plain)은
 * 이 형식을 만들 수 없으므로 SameSite=Lax와 함께 CSRF를 막는다. 본문 없는 요청(로그아웃, 좋아요)은 그대로 통과.
 */
export const jsonOnly: MiddlewareHandler = async (c, next) => {
  const method = c.req.method;
  if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
    const contentType = c.req.header('content-type');
    const length = c.req.header('content-length');
    const hasBody = (length !== undefined && length !== '0') || c.req.header('transfer-encoding') !== undefined;
    if ((contentType !== undefined || hasBody) && !isJson(contentType)) {
      throw new ApiError(415, 'unsupported_media_type', 'JSON 형식으로만 보낼 수 있어요');
    }
  }
  await next();
};

export const payloadLimit: MiddlewareHandler = bodyLimit({
  maxSize: MAX_BODY_BYTES,
  onError: (c) =>
    c.json(
      { error: { code: 'payload_too_large', message: '보낸 내용이 너무 커요 (최대 64KB)' } },
      413,
    ),
});

/** ApiError는 그대로 응답하고, 그 밖의 오류는 내용을 숨긴 500으로 바꾼다(스택·SQL이 새지 않게). */
export function errorHandler(error: Error, c: Context): Response {
  if (error instanceof ApiError) {
    for (const [name, value] of Object.entries(error.headers)) c.header(name, value);
    return c.json(toErrorBody(error), error.status as ContentfulStatusCode);
  }
  if (error instanceof HTTPException) {
    return c.json(
      { error: { code: 'http_error', message: error.message || '요청을 처리할 수 없어요' } },
      error.status as ContentfulStatusCode,
    );
  }
  console.error(error);
  return c.json(
    { error: { code: 'internal', message: '서버에 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요' } },
    500,
  );
}

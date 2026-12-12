import type { ApiErrorBody } from '../shared/api-types.ts';

/** 응답으로 그대로 내보내는 오류. 메시지는 사용자에게 보이는 한국어 문장이다. */
export class ApiError extends Error {
  status: number;
  code: string;
  headers: Record<string, string>;

  constructor(status: number, code: string, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export const E = {
  validation: (message: string) => new ApiError(400, 'validation', message),
  invalidEmail: () => new ApiError(400, 'invalid_email', '이메일 형식을 확인해 주세요'),
  invalidJson: () => new ApiError(400, 'invalid_json', '보낸 내용을 읽을 수 없어요'),
  loginRequired: () => new ApiError(401, 'login_required', '로그인이 필요해요'),
  nicknameRequired: () => new ApiError(403, 'nickname_required', '별칭을 먼저 정해 주세요'),
  forbidden: (message = '권한이 없어요') => new ApiError(403, 'forbidden', message),
  notFound: (message: string) => new ApiError(404, 'not_found', message),
  conflict: (code: string, message: string) => new ApiError(409, code, message),
  tooMany: (retryAfterSec: number) =>
    new ApiError(429, 'rate_limited', '요청이 너무 많아요. 잠시 뒤에 다시 시도해 주세요', {
      'Retry-After': String(retryAfterSec),
    }),
};

export function toErrorBody(error: ApiError): ApiErrorBody {
  return { error: { code: error.code, message: error.message } };
}

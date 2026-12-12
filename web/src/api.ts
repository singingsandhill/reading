import type { ApiErrorBody } from '../../shared/api-types.ts';

/** 서버가 보낸 오류(`{ error: { code, message } }`) 또는 네트워크 오류(status 0). message는 사용자에게 보여 줄 한국어 문장이다. */
export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

const API_BASE = `${import.meta.env.BASE_URL}api`;

let onLoginRequired: (() => void) | null = null;

/** 세션이 끝난 상태에서 쓰기 요청이 401(login_required)을 받았을 때 호출할 함수를 등록한다(로그인 창으로 돌아가기). */
export function setLoginRequiredHandler(handler: (() => void) | null): void {
  onLoginRequired = handler;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
      credentials: 'same-origin',
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiClientError(0, 'network', '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
  }
  const text = await response.text();
  const json = text === '' ? undefined : parseJson(text);
  if (!response.ok) {
    const error = (json as ApiErrorBody | undefined)?.error;
    const code = error?.code ?? 'unknown';
    if (response.status === 401 && code === 'login_required') onLoginRequired?.();
    throw new ApiClientError(response.status, code, error?.message ?? '요청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  }
  return json as T;
}

/** 화면에 보여 줄 오류 문장. */
export function messageOf(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  return '문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.';
}

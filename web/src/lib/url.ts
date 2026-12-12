/**
 * 링크로 렌더링해도 안전한 주소만 돌려준다: http(s)만 허용하고 `javascript:`·`data:`·상대 주소는 null.
 * 서버도 같은 규칙으로 검증하지만, 화면에서도 한 번 더 걸러 `href`에 위험한 값이 들어가지 않게 한다.
 */
export function safeHttpUrl(url: string | null | undefined): string | null {
  if (url === null || url === undefined || url.trim() === '') return null;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

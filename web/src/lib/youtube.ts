const VIDEO_ID = /^[\w-]{11}$/;
const WATCH_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com']);

/**
 * 유튜브 주소에서 영상 ID(11자)를 뽑는다. youtu.be/ID, youtube.com/watch?v=ID, /embed/ID, /shorts/ID, /live/ID를 지원하고
 * 다른 호스트·모양이 이상한 ID는 null(그러면 화면은 링크 카드만 보여 준다).
 */
export function parseYouTubeId(url: string | null | undefined): string | null {
  if (url === null || url === undefined || url.trim() === '') return null;
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

  const host = parsed.hostname.toLowerCase();
  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/')[1] ?? null;
  } else if (WATCH_HOSTS.has(host)) {
    if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else {
      const [, kind, id] = parsed.pathname.split('/');
      if (kind === 'embed' || kind === 'shorts' || kind === 'live') candidate = id ?? null;
    }
  }
  return candidate !== null && VIDEO_ID.test(candidate) ? candidate : null;
}

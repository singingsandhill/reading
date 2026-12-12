import { useState } from 'react';
import { parseYouTubeId } from '../lib/youtube.ts';
import { safeHttpUrl } from '../lib/url.ts';
import { markerStyle } from './marker.ts';

/**
 * 미리 보기 영상. 영상 ID를 뽑을 수 있으면 눌렀을 때만 `youtube-nocookie.com` 플레이어를 불러온다(눌러 보기 전에는
 * 유튜브로 어떤 요청도 가지 않는다). ID를 못 뽑으면 링크 카드만, 주소가 없거나 위험하면 아무것도 보여 주지 않는다.
 */
export function YouTubeCard({ url, title, color }: { url: string | null; title: string; color: string }) {
  const [playing, setPlaying] = useState(false);
  const videoId = parseYouTubeId(url);
  const href = safeHttpUrl(url);
  if (href === null) return null;

  if (videoId === null) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-12 items-center justify-center rounded-control border-[1.5px] border-ink-soft px-5 py-4 font-bold hover:bg-grid-wash"
      >
        미리 보기 영상 보러 가기<span className="sr-only">, 새 창에서 열려요</span>
      </a>
    );
  }

  return (
    <div>
      <div className="aspect-video overflow-hidden rounded-control border-[1.5px] border-ink-soft bg-grid-wash">
        {playing ? (
          <iframe
            className="h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
            title={`${title} 미리 보기 영상`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="grid h-full w-full place-items-center gap-2 p-4 text-center font-bold"
            aria-label={`${title} 미리 보기 영상 재생`}
          >
            <span
              className="marker grid h-16 w-16 place-items-center rounded-full border-[1.5px] border-ink"
              style={{ ...markerStyle(color), backgroundImage: 'none', backgroundColor: color, margin: 0, padding: 0 }}
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7 translate-x-0.5" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
            <span>미리 보기 영상 재생</span>
          </button>
        )}
      </div>
      <p className="mt-2 text-sm text-ink-soft">
        <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-grid-deep underline underline-offset-4">
          YouTube에서 보기<span className="sr-only">, 새 창에서 열려요</span>
        </a>
      </p>
    </div>
  );
}

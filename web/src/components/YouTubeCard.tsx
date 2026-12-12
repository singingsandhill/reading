import { useState } from 'react';
import { parseYouTubeId } from '../lib/youtube.ts';
import { safeHttpUrl } from '../lib/url.ts';
import { PlayIcon } from './Icon.tsx';

/**
 * 미리 보기 영상. 영상 ID를 뽑을 수 있으면 눌렀을 때만 `youtube-nocookie.com` 플레이어를 불러온다(눌러 보기 전에는
 * 유튜브로 어떤 요청도 가지 않는다). ID를 못 뽑으면 링크 카드만, 주소가 없거나 위험하면 아무것도 보여 주지 않는다.
 */
export function YouTubeCard({ url, title }: { url: string | null; title: string }) {
  const [playing, setPlaying] = useState(false);
  const videoId = parseYouTubeId(url);
  const href = safeHttpUrl(url);
  if (href === null) return null;

  if (videoId === null) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-secondary w-full">
        미리 보기 영상 보러 가기<span className="sr-only">, 새 창에서 열려요</span>
      </a>
    );
  }

  return (
    <div>
      <div className="aspect-video overflow-hidden rounded-md border border-hairline bg-sage">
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
            className="grid h-full w-full place-items-center gap-space-2 p-space-4 text-center"
            aria-label={`${title} 미리 보기 영상 재생`}
          >
            {/* 재생 표시는 금색 책갈피 블록(gold는 채움 전용, 그 위 ink 글자는 7.3:1) */}
            <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-sm bg-gold text-ink">
              <PlayIcon className="h-7 w-7" />
            </span>
            <span className="label">미리 보기 영상 재생</span>
          </button>
        )}
      </div>
      <p className="caption mt-space-2 text-ink-muted">
        <a href={href} target="_blank" rel="noopener noreferrer" className="link">
          YouTube에서 보기<span className="sr-only">, 새 창에서 열려요</span>
        </a>
      </p>
    </div>
  );
}

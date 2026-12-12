import { useState } from 'react';
import type { BookDetail } from '../../../shared/api-types.ts';
import { markerFor } from '../lib/markers.ts';
import { safeHttpUrl } from '../lib/url.ts';
import { markerStyle } from './marker.ts';
import { YouTubeCard } from './YouTubeCard.tsx';

/**
 * 도서 상세 1단: 책 정보, 구매처, 모임 일시·장소, 미리 보기 영상.
 * 좁은 화면에서는 영상 칸(세로 200px 남짓)을 접어 두고 버튼으로 펼친다(진도·토론까지 스크롤을 줄이려고).
 */
export function BookInfo({ book }: { book: BookDetail }) {
  const [videoOpen, setVideoOpen] = useState(false);
  const color = markerFor(book.id);
  const yes24 = safeHttpUrl(book.yes24Url);
  const hasVideo = safeHttpUrl(book.youtubeUrl) !== null;
  return (
    <section id="book-info" aria-labelledby="book-title" className={`scroll-mt-32 grid gap-6 lg:gap-8 ${hasVideo ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-12' : ''}`}>
      <div>
        <h1 id="book-title" className="font-serif text-3xl font-bold leading-snug sm:text-4xl">
          <span className="marker" style={markerStyle(color)}>
            {book.title}
          </span>
        </h1>
        <p className="mt-3 text-lg">{book.author}</p>

        <dl className="mt-5 grid gap-3">
          {book.meetingText !== '' && (
            <div>
              <dt className="font-semibold text-ink-soft">모임 일시</dt>
              <dd className="font-semibold">{book.meetingText}</dd>
            </div>
          )}
          {book.meetingPlace !== '' && (
            <div>
              <dt className="font-semibold text-ink-soft">모임 장소</dt>
              <dd>{book.meetingPlace}</dd>
            </div>
          )}
        </dl>

        <div className="mt-5 flex flex-wrap gap-2">
          {yes24 !== null && (
            <a
              href={yes24}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center rounded-control border-[1.5px] border-grid px-5 font-bold text-grid-deep hover:bg-grid-wash"
            >
              Yes24에서 책 보기<span className="sr-only">, 새 창에서 열려요</span>
            </a>
          )}
          {hasVideo && (
            <button
              type="button"
              aria-expanded={videoOpen}
              aria-controls="book-video"
              onClick={() => setVideoOpen((open) => !open)}
              className="inline-flex min-h-12 items-center rounded-control border-[1.5px] border-ink-soft px-5 font-semibold hover:bg-grid-wash lg:hidden"
            >
              {videoOpen ? '미리 보기 영상 접기' : '미리 보기 영상 보기'}
            </button>
          )}
        </div>
      </div>
      {hasVideo && (
        <div id="book-video" className={videoOpen ? 'lg:block' : 'hidden lg:block'}>
          <YouTubeCard url={book.youtubeUrl} title={book.title} color={color} />
        </div>
      )}
    </section>
  );
}

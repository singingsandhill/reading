import { useState } from 'react';
import type { BookDetail } from '../../../shared/api-types.ts';
import { spineFor } from '../lib/spines.ts';
import { safeHttpUrl } from '../lib/url.ts';
import { YouTubeCard } from './YouTubeCard.tsx';

/**
 * 도서 상세 1단: 책 정보, 구매처, 모임 일시·장소, 미리 보기 영상.
 * 좁은 화면에서는 영상 칸(세로 200px 남짓)을 접어 두고 버튼으로 펼친다(진도·토론까지 스크롤을 줄이려고).
 */
export function BookInfo({ book }: { book: BookDetail }) {
  const [videoOpen, setVideoOpen] = useState(false);
  const yes24 = safeHttpUrl(book.yes24Url);
  const hasVideo = safeHttpUrl(book.youtubeUrl) !== null;
  return (
    <section
      id="book-info"
      aria-labelledby="book-title"
      className={`scroll-mt-40 grid gap-space-6 ${hasVideo ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-space-8' : ''}`}
    >
      <div>
        <div className="flex gap-space-4">
          <span aria-hidden="true" className={`spine spine-${spineFor(book.id)}`} />
          <div className="min-w-0">
            <h1 id="book-title" className="title">
              <span className="mark">『{book.title}』</span>
            </h1>
            <p className="mt-space-2">{book.author}</p>
          </div>
        </div>

        <dl className="mt-space-6 grid gap-space-4">
          {book.meetingText !== '' && (
            <div>
              <dt className="label text-ink-muted">모임 일시</dt>
              <dd className="font-medium">{book.meetingText}</dd>
            </div>
          )}
          {book.meetingPlace !== '' && (
            <div>
              <dt className="label text-ink-muted">모임 장소</dt>
              <dd>{book.meetingPlace}</dd>
            </div>
          )}
        </dl>

        <div className="mt-space-6 flex flex-wrap gap-space-2">
          {yes24 !== null && (
            <a href={yes24} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
              Yes24에서 책 보기<span className="sr-only">, 새 창에서 열려요</span>
            </a>
          )}
          {hasVideo && (
            <button
              type="button"
              aria-expanded={videoOpen}
              aria-controls="book-video"
              onClick={() => setVideoOpen((open) => !open)}
              className="btn btn-secondary lg:hidden"
            >
              {videoOpen ? '미리 보기 영상 접기' : '미리 보기 영상 보기'}
            </button>
          )}
        </div>
      </div>
      {hasVideo && (
        <div id="book-video" className={videoOpen ? 'lg:block' : 'hidden lg:block'}>
          <YouTubeCard url={book.youtubeUrl} title={book.title} />
        </div>
      )}
    </section>
  );
}

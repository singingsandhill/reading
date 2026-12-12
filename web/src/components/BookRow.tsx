import { Link } from 'react-router-dom';
import type { BookSummary } from '../../../shared/api-types.ts';
import { markerFor } from '../lib/markers.ts';
import { markerStyle } from './marker.ts';
import { ProgressBar } from './ProgressBar.tsx';

/**
 * 홈의 책 한 권. 카드가 아니라 전체 폭 행이고, 제목에 그 책의 형광펜 색이 칠해진다. 행 전체가 도서 상세 링크다.
 * 넓은 화면에서는 왼쪽에 책 정보, 오른쪽에 참여 현황과 내 진도를 둔다.
 */
export function BookRow({ book }: { book: BookSummary }) {
  const color = markerFor(book.id);
  return (
    <Link
      to={`/books/${book.id}`}
      data-testid="book-card"
      className="group -mx-3 grid gap-x-12 gap-y-4 border-t border-grid-line px-3 py-7 hover:bg-grid-wash md:grid-cols-[minmax(0,1fr)_17rem]"
    >
      <div>
        <h3 className="font-serif text-3xl font-bold leading-snug">
          <span className="marker" style={markerStyle(color)}>
            {book.title}
          </span>
        </h3>
        <p className="mt-2 text-ink-soft">{book.author}</p>
        {book.meetingText !== '' && <p className="mt-1 text-ink-soft">모임 {book.meetingText}</p>}
      </div>

      <div className="md:pt-1.5">
        <p className="flex flex-wrap gap-x-6 gap-y-0.5 font-semibold md:flex-col">
          <span>참여 {book.participantCount}명</span>
          <span>문장 {book.quoteCount}개</span>
          <span>토론 {book.threadCount}개</span>
        </p>
        {book.myPercent !== null && (
          <div className="mt-4">
            <p className="mb-1 flex justify-between font-semibold">
              <span>내 진도</span>
              <span>{book.myPercent}%</span>
            </p>
            <ProgressBar percent={book.myPercent} color={color} label={`${book.title} 내 진도`} />
          </div>
        )}
      </div>

      <p className="font-bold text-grid-deep underline-offset-4 group-hover:underline md:col-span-2">이 책 열기</p>
    </Link>
  );
}

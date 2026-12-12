import { Link } from 'react-router-dom';
import type { BookSummary } from '../../../shared/api-types.ts';
import { spineFor } from '../lib/spines.ts';
import { ProgressBar } from './ProgressBar.tsx';

/**
 * 홈의 책 한 권 카드. 왼쪽에 그 책의 책등 색 막대, 제목에는 금색 형광펜이 그어진다. 카드 전체가 도서 상세 링크다.
 * 넓은 화면에서는 왼쪽에 책 정보, 오른쪽에 참여 현황과 내 진도를 둔다.
 */
export function BookRow({ book }: { book: BookSummary }) {
  return (
    <Link
      to={`/books/${book.id}`}
      data-testid="book-card"
      className="card group grid gap-space-4 md:grid-cols-[minmax(0,1fr)_17rem] md:gap-space-6"
    >
      <div className="flex gap-space-4">
        <span aria-hidden="true" className={`spine spine-${spineFor(book.id)}`} />
        <div className="min-w-0">
          <h3 className="title">
            <span className="mark">『{book.title}』</span>
          </h3>
          <p className="mt-space-2 text-ink-muted">{book.author}</p>
          {book.meetingText !== '' && <p className="caption text-ink-muted">모임 {book.meetingText}</p>}
        </div>
      </div>

      <div>
        <p className="flex flex-wrap gap-x-space-4 font-medium md:flex-col">
          <span>참여 {book.participantCount}명</span>
          <span>문장 {book.quoteCount}개</span>
          <span>토론 {book.threadCount}개</span>
        </p>
        {book.myPercent !== null && (
          <div className="mt-space-4">
            <p className="mb-space-2 flex justify-between font-medium">
              <span>내 진도</span>
              <span>{book.myPercent}%</span>
            </p>
            <ProgressBar percent={book.myPercent} label={`${book.title} 내 진도`} />
          </div>
        )}
      </div>

      <p className="font-medium text-forest underline-offset-4 group-hover:underline md:col-span-2">이 책 열기</p>
    </Link>
  );
}

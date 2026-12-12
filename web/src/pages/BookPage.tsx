import { Link, useParams } from 'react-router-dom';
import type { BookDetail } from '../../../shared/api-types.ts';
import { api } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { BookInfo } from '../components/BookInfo.tsx';
import { BookSectionNav } from '../components/BookSectionNav.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { FeedSection } from '../components/FeedSection.tsx';
import { ProgressSection } from '../components/ProgressSection.tsx';
import { usePageTitle, useResource } from '../hooks.ts';

export function BookPage() {
  const { bookId } = useParams();
  const { version } = useAuth();
  const book = useResource((signal) => api<BookDetail>(`/books/${bookId}`, { signal }), [bookId, version]);
  usePageTitle(book.data?.title ?? null);

  if (book.error !== null && book.data === undefined) {
    if (book.error.status === 404) {
      return (
        <EmptyState title="책을 찾을 수 없어요" hint="주소를 다시 확인하거나 처음 화면에서 책을 골라 주세요.">
          <Link to="/" className="inline-flex min-h-12 items-center rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep">
            처음으로
          </Link>
        </EmptyState>
      );
    }
    return <ErrorNotice error={book.error} onRetry={book.reload} />;
  }
  if (book.data === undefined) {
    return (
      <p role="status" className="py-10 text-ink-soft">
        책 정보를 불러오는 중…
      </p>
    );
  }

  const data = book.data;
  return (
    <>
      <BookSectionNav quoteCount={data.quoteCount} threadCount={data.threadCount} />
      <p className="mb-2">
        <Link to="/" className="inline-flex min-h-11 items-center font-semibold text-grid-deep underline underline-offset-4">
          처음으로
        </Link>
      </p>
      <BookInfo book={data} />
      <ProgressSection book={data} onChanged={book.reload} />
      <FeedSection book={data} myChapterNo={data.myProgress?.chapterNo ?? 0} />
    </>
  );
}

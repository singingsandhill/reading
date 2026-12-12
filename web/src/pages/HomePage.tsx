import type { BooksResponse } from '../../../shared/api-types.ts';
import { api } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { BookRow } from '../components/BookRow.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Hero } from '../components/Hero.tsx';
import { MeetingSummary } from '../components/MeetingSummary.tsx';
import { useResource } from '../hooks.ts';

export function HomePage() {
  const { version } = useAuth();
  const { data, error, loading, reload } = useResource((signal) => api<BooksResponse>('/books', { signal }), [version]);

  return (
    <>
      <div className="grid gap-space-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-space-8">
        <Hero />
        {data !== undefined && <MeetingSummary books={data.books} nextBookId={data.nextMeetingBookId} signupFormUrl={data.signupFormUrl} />}
      </div>

      {error !== null && <ErrorNotice error={error} onRetry={reload} />}
      {data === undefined && error === null && loading && (
        <p role="status" className="py-space-8 text-ink-muted">
          책 목록을 불러오는 중…
        </p>
      )}

      {data !== undefined && (
        <section aria-labelledby="books-title" className="mt-space-8">
          <h2 id="books-title" className="title">
            함께 읽는 책
          </h2>
          {data.books.length === 0 ? (
            <div className="mt-space-6">
              <EmptyState title="아직 등록된 책이 없어요" hint="운영진이 책을 등록하면 이곳에 보여요." />
            </div>
          ) : (
            <div className="mt-space-6 grid gap-space-6">
              {data.books.map((book) => (
                <BookRow key={book.id} book={book} />
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}

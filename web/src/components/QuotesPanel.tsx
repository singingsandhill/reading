import type { BookDetail, QuoteItem } from '../../../shared/api-types.ts';
import { useAuth } from '../auth.tsx';
import { usePagedList } from '../hooks.ts';
import { EmptyState } from './EmptyState.tsx';
import { ErrorNotice } from './ErrorNotice.tsx';
import { MineToggle, useMineFilter } from './MineToggle.tsx';
import { QuoteCard } from './QuoteCard.tsx';
import { QuoteComposer } from './QuoteComposer.tsx';

/** `문장 서랍` 탭: 문장 작성 + 최신순 목록(더 보기). 로그인했으면 "내 문장만"으로 거를 수 있다. */
export function QuotesPanel({ book, myChapterNo }: { book: BookDetail; myChapterNo: number }) {
  const { version } = useAuth();
  const [mine, setMine] = useMineFilter();
  const list = usePagedList<QuoteItem>(`/books/${book.id}/quotes${mine ? '?mine=1' : ''}`, [version]);

  return (
    <div>
      <QuoteComposer book={book} myChapterNo={myChapterNo} onCreated={list.prepend} />
      <div className="mt-4">
        <MineToggle mine={mine} onChange={setMine} mineLabel="내 문장만" />
      </div>
      {list.error !== null && <ErrorNotice error={list.error} onRetry={list.reload} />}
      {list.items.length === 0 && list.error === null && !list.loading ? (
        <div className="mt-6">
          {mine ? (
            <EmptyState title="이 책에 남긴 내 문장이 아직 없어요" hint="밑줄 친 문장 하나면 충분해요. 모임 날 여기서 바로 꺼내 볼 수 있어요." />
          ) : (
            <EmptyState title="아직 남긴 문장이 없어요" hint="밑줄 친 문장 하나로 첫 페이지를 열어 주세요. 길게 쓰지 않아도 괜찮아요." />
          )}
        </div>
      ) : (
        <ul className="mt-4">
          {list.items.map((quote) => (
            <QuoteCard key={quote.id} quote={quote} book={book} myChapterNo={myChapterNo} onDeleted={list.remove} />
          ))}
        </ul>
      )}
      {list.moreError !== null && <ErrorNotice error={list.moreError} onRetry={() => void list.loadMore()} />}
      {list.hasMore && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => void list.loadMore()}
            disabled={list.moreLoading}
            className="min-h-12 rounded-control border-[1.5px] border-ink-soft px-6 font-semibold disabled:opacity-60"
          >
            {list.moreLoading ? '불러오는 중…' : '더 보기'}
          </button>
        </div>
      )}
    </div>
  );
}

import { useSearchParams } from 'react-router-dom';
import type { BookDetail } from '../../../shared/api-types.ts';
import { QuotesPanel } from './QuotesPanel.tsx';
import { ThreadsPanel } from './ThreadsPanel.tsx';

const TABS = [
  { id: 'quotes', label: '문장 서랍' },
  { id: 'threads', label: '책 토론' },
] as const;

/** 도서 상세 3단: `문장 서랍` / `책 토론` 탭(선택은 `?tab=`으로 주소에 남아 새로고침·공유해도 유지된다). */
export function FeedSection({ book, myChapterNo }: { book: BookDetail; myChapterNo: number }) {
  const [params, setParams] = useSearchParams();
  const active = params.get('tab') === 'threads' ? 'threads' : 'quotes';

  return (
    <section id="feed" aria-labelledby="feed-title" className="mt-12 scroll-mt-32 border-t border-grid-line pt-8">
      <h2 id="feed-title" className="sr-only">
        문장 서랍과 책 토론
      </h2>
      <div role="tablist" aria-label="문장 서랍과 책 토론" className="mb-6 flex gap-2 border-b-[1.5px] border-grid-line">
        {TABS.map((tab) => {
          const selected = active === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              onClick={() =>
                setParams(
                  (previous) => {
                    const next = new URLSearchParams(previous);
                    if (tab.id === 'quotes') next.delete('tab');
                    else next.set('tab', tab.id);
                    return next;
                  },
                  { replace: true },
                )
              }
              className={`-mb-[1.5px] min-h-12 border-b-[3px] px-4 font-serif text-xl font-bold ${
                selected ? 'border-grid text-ink' : 'border-transparent text-ink-soft hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`}>
        {active === 'quotes' ? (
          <QuotesPanel book={book} myChapterNo={myChapterNo} />
        ) : (
          <ThreadsPanel book={book} myChapterNo={myChapterNo} />
        )}
      </div>
    </section>
  );
}

import { useSearchParams } from 'react-router-dom';

/** 섹션으로 부드럽게 이동(움직임을 줄이도록 설정했으면 바로 이동). */
export function scrollToSection(id: string) {
  const target = document.getElementById(id);
  if (target === null) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

/**
 * 도서 상세의 빠른 이동 바(헤더 바로 아래에 붙어 있다). 모바일에서 긴 목차·멤버 현황을 지나 토론까지 스크롤하지 않고
 * 한 번에 `진도 / 문장 / 토론`으로 이동한다. 문장·토론은 탭도 함께 바꾼다(내 글만 보기 등 다른 주소 값은 유지).
 */
export function BookSectionNav({ quoteCount, threadCount }: { quoteCount: number; threadCount: number }) {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'threads' ? 'threads' : 'quotes';

  function openFeed(next: 'quotes' | 'threads') {
    setParams(
      (previous) => {
        const copy = new URLSearchParams(previous);
        if (next === 'quotes') copy.delete('tab');
        else copy.set('tab', next);
        return copy;
      },
      { replace: true },
    );
    // 탭이 바뀐 다음 그려진 위치로 이동한다.
    requestAnimationFrame(() => scrollToSection('feed'));
  }

  const item = 'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-control px-2 font-semibold whitespace-nowrap hover:bg-grid-wash sm:flex-none sm:px-4';
  return (
    <nav aria-label="이 책에서 바로 가기" className="sticky top-[calc(4.25rem+1px)] z-10 -mx-5 -mt-6 mb-3 border-b border-grid-line bg-paper/95 px-3 py-1 backdrop-blur">
      <div className="flex gap-1">
        <button type="button" className={item} onClick={() => scrollToSection('book-info')}>
          책 안내
        </button>
        <button type="button" className={item} onClick={() => scrollToSection('progress')}>
          진도
        </button>
        <button type="button" className={`${item} ${tab === 'quotes' ? 'text-grid-deep' : ''}`} onClick={() => openFeed('quotes')}>
          문장 <span className="text-sm font-normal text-ink-soft">{quoteCount}</span>
        </button>
        <button type="button" className={`${item} ${tab === 'threads' ? 'text-grid-deep' : ''}`} onClick={() => openFeed('threads')}>
          토론 <span className="text-sm font-normal text-ink-soft">{threadCount}</span>
        </button>
      </div>
    </nav>
  );
}

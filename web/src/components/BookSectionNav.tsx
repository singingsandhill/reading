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

  const item = 'btn btn-quiet min-h-11 flex-1 whitespace-nowrap sm:flex-none';
  return (
    <nav
      aria-label="이 책에서 바로 가기"
      className="sticky-below-header z-10 -mx-space-6 -mt-space-6 mb-space-4 border-b border-hairline bg-paper px-space-4 py-space-2"
    >
      <div className="flex gap-space-2">
        <button type="button" className={item} onClick={() => scrollToSection('book-info')}>
          책 안내
        </button>
        <button type="button" className={item} onClick={() => scrollToSection('progress')}>
          진도
        </button>
        <button type="button" className={item} aria-current={tab === 'quotes' ? 'true' : undefined} onClick={() => openFeed('quotes')}>
          문장 <span className="caption font-normal text-ink-muted">{quoteCount}</span>
        </button>
        <button type="button" className={item} aria-current={tab === 'threads' ? 'true' : undefined} onClick={() => openFeed('threads')}>
          토론 <span className="caption font-normal text-ink-muted">{threadCount}</span>
        </button>
      </div>
    </nav>
  );
}

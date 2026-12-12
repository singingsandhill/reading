import { useState, type ReactNode } from 'react';
import { rememberOpened, wasOpened } from '../lib/spoiler.ts';

/**
 * 스포일러 접기. 작성자가 "스포일러 포함"을 고른 글만 `active`가 된다(흐림 처리 없이 한 줄로 접는다).
 * 누르면 바로 펼쳐지고, 같은 탭에서는 `storageKey`로 기억해서 목록 → 상세로 이동해도 다시 접히지 않는다.
 * 접힌 동안에는 내용을 아예 그리지 않는다(스크린 리더·검색에도 새지 않는다).
 */
export function SpoilerShield({
  active,
  storageKey,
  chapterLabel,
  children,
}: {
  active: boolean;
  storageKey: string;
  chapterLabel?: string | null;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(() => wasOpened(storageKey));
  if (!active || opened) return <>{children}</>;

  return (
    <div data-testid="spoiler-fold" className="flex flex-wrap items-center justify-between gap-3 rounded-control border-[1.5px] border-dashed border-ink-soft bg-white px-4 py-3">
      <p className="min-w-0">
        <span className="font-bold">스포일러가 있는 글이에요</span>
        <span className="block text-sm text-ink-soft">
          {chapterLabel !== null && chapterLabel !== undefined ? `${chapterLabel}까지 읽은 뒤에 보면 좋아요` : '작성자가 반전·결말 내용을 표시했어요'}
        </span>
      </p>
      <button
        type="button"
        data-testid="spoiler-open"
        onClick={() => {
          rememberOpened(storageKey);
          setOpened(true);
        }}
        className="inline-flex min-h-12 shrink-0 items-center rounded-control border-[1.5px] border-ink px-4 font-bold hover:bg-grid-wash"
      >
        펼쳐 보기
      </button>
    </div>
  );
}

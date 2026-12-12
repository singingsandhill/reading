/**
 * 글 상단의 "몇 장 기준 글인지" 배지. 가리지 않고 알려 주기만 한다.
 * 내 진도보다 뒷장이면 "아직 안 읽은 장"을 덧붙이고, 작성자가 스포일러를 표시했으면 그 표시도 함께 보여 준다.
 */
export function ChapterBadge({ label, ahead, spoiler }: { label: string | null; ahead: boolean; spoiler?: boolean }) {
  if (label === null && spoiler !== true) return null;
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-sm">
      {label !== null && (
        <span data-testid="chapter-badge" className="inline-flex items-center gap-1 rounded-full border border-grid-line bg-grid-wash px-2.5 py-0.5 font-semibold text-grid-deep">
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            <path d="M2 3.5c2-.8 4-.8 6 .5 2-1.3 4-1.3 6-.5v9c-2-.8-4-.8-6 .5-2-1.3-4-1.3-6-.5z" />
            <path d="M8 4v9" />
          </svg>
          {label} 기준
        </span>
      )}
      {ahead && <span className="rounded-full border border-ink-soft/40 px-2.5 py-0.5 text-ink-soft">아직 안 읽은 장</span>}
      {spoiler === true && <span className="rounded-full border border-danger/50 px-2.5 py-0.5 font-semibold text-danger">스포일러 포함</span>}
    </p>
  );
}

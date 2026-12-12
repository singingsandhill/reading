import { BookIcon } from './Icon.tsx';

/**
 * 글 상단의 "몇 장 기준 글인지" 태그. 가리지 않고 알려 주기만 한다.
 * 내 진도보다 뒷장이면 "아직 안 읽은 장"을 덧붙이고, 작성자가 스포일러를 표시했으면 그 표시도 함께 보여 준다.
 */
export function ChapterBadge({ label, ahead, spoiler }: { label: string | null; ahead: boolean; spoiler?: boolean }) {
  if (label === null && spoiler !== true) return null;
  return (
    <p className="flex flex-wrap items-center gap-space-2">
      {label !== null && (
        <span data-testid="chapter-badge" className="tag">
          <BookIcon className="h-4 w-4" />
          {label} 기준
        </span>
      )}
      {ahead && <span className="tag tag-outline">아직 안 읽은 장</span>}
      {spoiler === true && <span className="tag tag-outline border-ink">스포일러 포함</span>}
    </p>
  );
}

import { useState } from 'react';
import type { ProgressEntry } from '../../../shared/api-types.ts';
import { EmptyState } from './EmptyState.tsx';
import { ProgressBar } from './ProgressBar.tsx';

/** 처음에 보여 줄 멤버 수. 나머지는 "모두 보기"로 펼친다(모바일에서 토론까지의 거리를 줄인다). */
const VISIBLE = 5;

/** 멤버별 진행률 바: 별칭, 현재 장, %를 나란히 비교한다. 본인이 맨 위. 이메일은 받지도 그리지도 않는다. */
export function MemberProgress({ entries, color }: { entries: ProgressEntry[]; color: string }) {
  const [showAll, setShowAll] = useState(false);
  if (entries.length === 0) {
    return <EmptyState title="아직 진도를 남긴 사람이 없어요" hint="읽은 곳을 먼저 체크해서 첫 번째 기록을 남겨 보세요." />;
  }
  const shown = showAll ? entries : entries.slice(0, VISIBLE);
  return (
    <>
      <ul className="grid gap-4">
        {shown.map((entry) => (
          <li key={`${entry.nickname}-${entry.isMe}`} data-testid="progress-member">
            <p className="flex items-baseline justify-between gap-3 font-semibold">
              <span className="min-w-0 truncate">
                {entry.nickname}
                {entry.isMe && <span className="ml-1.5 font-normal text-grid-deep">(나)</span>}
              </span>
              <span>{entry.percent}%</span>
            </p>
            <ProgressBar percent={entry.percent} color={color} label={`${entry.nickname} 진도`} />
            <p className="mt-1 text-sm text-ink-soft">
              {entry.chapterTitle ?? '아직 시작 전'}
              {entry.pageNote !== null && <span className="ml-2">(쪽수 메모: {entry.pageNote})</span>}
            </p>
          </li>
        ))}
      </ul>
      {entries.length > VISIBLE && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
          className="mt-3 inline-flex min-h-12 items-center rounded-control px-3 font-semibold text-grid-deep hover:bg-grid-wash"
        >
          {showAll ? '접기' : `모두 보기 (${entries.length}명)`}
        </button>
      )}
    </>
  );
}

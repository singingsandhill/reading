import { useState } from 'react';
import type { ProgressEntry } from '../../../shared/api-types.ts';
import { EmptyState } from './EmptyState.tsx';
import { ProgressBar } from './ProgressBar.tsx';

/** 처음에 보여 줄 멤버 수. 나머지는 "모두 보기"로 펼친다(모바일에서 토론까지의 거리를 줄인다). */
const VISIBLE = 5;

/** 멤버별 진행률 바: 별칭, 현재 장, %를 나란히 비교한다. 본인이 맨 위. 이메일은 받지도 그리지도 않는다. */
export function MemberProgress({ entries }: { entries: ProgressEntry[] }) {
  const [showAll, setShowAll] = useState(false);
  if (entries.length === 0) {
    return <EmptyState title="아직 진도를 남긴 사람이 없어요" hint="읽은 곳을 먼저 체크해서 첫 번째 기록을 남겨 보세요." />;
  }
  const shown = showAll ? entries : entries.slice(0, VISIBLE);
  return (
    <>
      <ul className="grid gap-space-4">
        {shown.map((entry) => (
          <li key={`${entry.nickname}-${entry.isMe}`} data-testid="progress-member">
            <p className="flex items-baseline justify-between gap-space-4 font-medium">
              <span className="min-w-0 truncate">
                {entry.nickname}
                {entry.isMe && <span className="ml-space-2 font-normal text-forest">(나)</span>}
              </span>
              <span>{entry.percent}%</span>
            </p>
            <div className="mt-space-2">
              <ProgressBar percent={entry.percent} label={`${entry.nickname} 진도`} />
            </div>
            <p className="caption mt-space-2 text-ink-muted">
              {entry.chapterTitle ?? '아직 시작 전'}
              {entry.pageNote !== null && <span className="ml-space-2">(쪽수 메모: {entry.pageNote})</span>}
            </p>
          </li>
        ))}
      </ul>
      {entries.length > VISIBLE && (
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)} className="btn btn-quiet -ml-space-2 mt-space-4">
          {showAll ? '접기' : `모두 보기 (${entries.length}명)`}
        </button>
      )}
    </>
  );
}

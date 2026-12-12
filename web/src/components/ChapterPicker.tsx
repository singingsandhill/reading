import type { Chapter } from '../../../shared/api-types.ts';
import { groupByPart } from '../lib/chapters.ts';
import { CheckIcon, ChevronIcon } from './Icon.tsx';

interface ChapterPickerProps {
  chapters: Chapter[];
  /** 내가 읽은 곳(장 번호, 0이면 시작 전). */
  value: number;
  onPick: (chapterNo: number) => void;
  busy: boolean;
}

function ChapterButton({
  label,
  chapterNo,
  value,
  onPick,
  busy,
}: {
  label: string;
  chapterNo: number;
  value: number;
  onPick: (chapterNo: number) => void;
  busy: boolean;
}) {
  const current = chapterNo === value;
  const done = chapterNo !== 0 && chapterNo < value;
  return (
    <button
      type="button"
      data-testid="chapter-option"
      aria-pressed={current}
      disabled={busy}
      onClick={() => onPick(chapterNo)}
      className={`flex min-h-12 w-full items-center gap-space-4 rounded-sm px-space-4 py-space-2 text-left hover:bg-sage disabled:opacity-60 ${current ? 'bg-sage' : ''}`}
    >
      {/* 지금 읽는 곳은 금색 책갈피 칸(gold는 채움 전용), 다 읽은 곳은 forest 체크, 아직은 빈 칸 */}
      <span
        aria-hidden="true"
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-sm border ${
          current ? 'border-ink bg-gold text-ink' : done ? 'border-forest text-forest' : 'border-ink-muted'
        }`}
      >
        {(done || current) && <CheckIcon className="h-4 w-4" />}
      </span>
      <span className={current ? 'font-medium' : done ? 'text-ink-muted' : ''}>
        {label}
        {current && <span className="sr-only">, 여기까지 읽었어요</span>}
      </span>
    </button>
  );
}

/**
 * 표준 목차에서 읽은 곳을 한 번 눌러 고른다(판본마다 쪽수가 달라서 장 단위로 체크한다).
 * 묶음(1부·2부…)이 있으면 접었다 펼 수 있고, 지금 읽는 곳이 든 묶음이 펼쳐져 있다.
 */
export function ChapterPicker({ chapters, value, onPick, busy }: ChapterPickerProps) {
  const groups = groupByPart(chapters);
  const hasParts = groups.some((group) => group.part !== null);
  const currentGroup = groups.findIndex((group) => group.chapters.some((chapter) => chapter.chapterNo === value));

  return (
    <div role="group" aria-label="읽은 곳 고르기" className="grid gap-space-2">
      <ChapterButton label="아직 시작 전" chapterNo={0} value={value} onPick={onPick} busy={busy} />
      {hasParts
        ? groups.map((group, index) => {
            const readCount = group.chapters.filter((chapter) => chapter.chapterNo <= value).length;
            return (
              <details key={`${group.part}-${index}`} open={index === (currentGroup === -1 ? 0 : currentGroup)} className="group border-t border-hairline">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-space-4 px-space-4 font-medium [&::-webkit-details-marker]:hidden">
                  <span>{group.part ?? '기타'}</span>
                  <span className="flex items-center gap-space-2 font-normal text-ink-muted">
                    {readCount}/{group.chapters.length}
                    {/* 접힌 묶음도 펼칠 수 있다는 표시 */}
                    <ChevronIcon className="transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                {group.chapters.map((chapter) => (
                  <ChapterButton key={chapter.chapterNo} label={chapter.title} chapterNo={chapter.chapterNo} value={value} onPick={onPick} busy={busy} />
                ))}
              </details>
            );
          })
        : chapters.map((chapter) => (
            <ChapterButton key={chapter.chapterNo} label={chapter.title} chapterNo={chapter.chapterNo} value={value} onPick={onPick} busy={busy} />
          ))}
    </div>
  );
}

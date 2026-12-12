import type { Chapter } from '../../../shared/api-types.ts';
import { groupByPart } from '../lib/chapters.ts';
import { markerStyle } from './marker.ts';

interface ChapterPickerProps {
  chapters: Chapter[];
  /** 내가 읽은 곳(장 번호, 0이면 시작 전). */
  value: number;
  onPick: (chapterNo: number) => void;
  busy: boolean;
  color: string;
}

function ChapterButton({
  label,
  chapterNo,
  value,
  onPick,
  busy,
  color,
}: {
  label: string;
  chapterNo: number;
  value: number;
  onPick: (chapterNo: number) => void;
  busy: boolean;
  color: string;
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
      className="flex min-h-12 w-full items-center gap-3 rounded-control px-3 py-2 text-left hover:bg-grid-wash disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px] ${current ? 'border-ink' : done ? 'border-grid' : 'border-ink-soft'}`}
        style={current ? { ...markerStyle(color), backgroundColor: color } : undefined}
      >
        {(done || current) && (
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 8.5l3.2 3L13 4.5" />
          </svg>
        )}
      </span>
      <span className={current ? 'font-bold' : done ? 'text-ink-soft' : ''}>
        <span className={current ? 'marker' : ''} style={current ? markerStyle(color) : undefined}>
          {label}
        </span>
        {current && <span className="sr-only">, 여기까지 읽었어요</span>}
      </span>
    </button>
  );
}

/**
 * 표준 목차에서 읽은 곳을 한 번 눌러 고른다(판본마다 쪽수가 달라서 장 단위로 체크한다).
 * 묶음(1부·2부…)이 있으면 접었다 펼 수 있고, 지금 읽는 곳이 든 묶음이 펼쳐져 있다.
 */
export function ChapterPicker({ chapters, value, onPick, busy, color }: ChapterPickerProps) {
  const groups = groupByPart(chapters);
  const hasParts = groups.some((group) => group.part !== null);
  const currentGroup = groups.findIndex((group) => group.chapters.some((chapter) => chapter.chapterNo === value));

  return (
    <div role="group" aria-label="읽은 곳 고르기" className="grid gap-1">
      <ChapterButton label="아직 시작 전" chapterNo={0} value={value} onPick={onPick} busy={busy} color={color} />
      {hasParts
        ? groups.map((group, index) => {
            const readCount = group.chapters.filter((chapter) => chapter.chapterNo <= value).length;
            return (
              <details key={`${group.part}-${index}`} open={index === (currentGroup === -1 ? 0 : currentGroup)} className="group border-t border-grid-line">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 font-bold [&::-webkit-details-marker]:hidden">
                  <span>{group.part ?? '기타'}</span>
                  <span className="flex items-center gap-2 font-normal text-ink-soft">
                    {readCount}/{group.chapters.length}
                    {/* 접힌 묶음도 펼칠 수 있다는 표시 */}
                    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-5 w-5 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3.5 6l4.5 4.5L12.5 6" />
                    </svg>
                  </span>
                </summary>
                {group.chapters.map((chapter) => (
                  <ChapterButton key={chapter.chapterNo} label={chapter.title} chapterNo={chapter.chapterNo} value={value} onPick={onPick} busy={busy} color={color} />
                ))}
              </details>
            );
          })
        : chapters.map((chapter) => (
            <ChapterButton key={chapter.chapterNo} label={chapter.title} chapterNo={chapter.chapterNo} value={value} onPick={onPick} busy={busy} color={color} />
          ))}
    </div>
  );
}

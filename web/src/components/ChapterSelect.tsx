import type { Chapter } from '../../../shared/api-types.ts';

/** 장 선택 목록(선택 사항). 값은 장 번호 문자열, 비어 있으면 장 태그 없음. */
export function ChapterSelect({
  chapters,
  value,
  onChange,
  label,
}: {
  chapters: Chapter[];
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  if (chapters.length === 0) return null;
  return (
    <label className="grid gap-1.5 font-semibold">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-12 rounded-control border-[1.5px] border-ink-soft bg-white px-3 font-normal"
      >
        <option value="">선택 안 함</option>
        {chapters.map((chapter) => (
          <option key={chapter.chapterNo} value={String(chapter.chapterNo)}>
            {chapter.title}
          </option>
        ))}
      </select>
    </label>
  );
}

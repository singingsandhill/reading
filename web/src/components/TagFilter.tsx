import { THREAD_TAGS, THREAD_TAG_LABELS, type ThreadTag } from '../../../shared/constants.ts';

/** 토론 태그로 거르기. 빈 값은 전체. */
export function TagFilter({ value, onChange }: { value: ThreadTag | ''; onChange: (tag: ThreadTag | '') => void }) {
  const options: { value: ThreadTag | ''; label: string }[] = [
    { value: '', label: '전체' },
    ...THREAD_TAGS.map((tag) => ({ value: tag, label: THREAD_TAG_LABELS[tag] })),
  ];
  return (
    <div role="group" aria-label="태그로 거르기" className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`min-h-12 rounded-control border-[1.5px] px-4 font-semibold ${
            value === option.value ? 'border-grid bg-grid text-white' : 'border-ink-soft hover:bg-grid-wash'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

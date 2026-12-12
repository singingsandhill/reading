import { THREAD_TAGS, THREAD_TAG_LABELS, type ThreadTag } from '../../../shared/constants.ts';
import { CheckIcon } from './Icon.tsx';

/** 토론 태그로 거르기. 빈 값은 전체. 선택된 태그는 sage 바탕·forest 테두리에 체크 아이콘이 붙는다. */
export function TagFilter({ value, onChange }: { value: ThreadTag | ''; onChange: (tag: ThreadTag | '') => void }) {
  const options: { value: ThreadTag | ''; label: string }[] = [
    { value: '', label: '전체' },
    ...THREAD_TAGS.map((tag) => ({ value: tag, label: THREAD_TAG_LABELS[tag] })),
  ];
  return (
    <div role="group" aria-label="태그로 거르기" className="flex flex-wrap gap-space-2">
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)} className="btn btn-secondary">
          {value === option.value && <CheckIcon className="h-4 w-4" />}
          {option.label}
        </button>
      ))}
    </div>
  );
}

import { messageOf } from '../api.ts';

/** 불러오기·저장에 실패했을 때: 무엇이 잘못됐는지와 다시 해볼 수 있는 버튼. */
export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="my-4 rounded-control border-[1.5px] border-danger px-4 py-3">
      <p className="font-semibold text-danger">{messageOf(error)}</p>
      {onRetry !== undefined && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 inline-flex min-h-12 items-center rounded-control border-[1.5px] border-ink-soft px-4 font-semibold"
        >
          다시 불러오기
        </button>
      )}
    </div>
  );
}

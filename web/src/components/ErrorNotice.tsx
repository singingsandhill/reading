import { messageOf } from '../api.ts';

/** 불러오기·저장에 실패했을 때: 무엇이 잘못됐는지와 다시 해볼 수 있는 버튼. 디자인 시스템에 오류색이 없어 clay를 쓴다. */
export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="my-space-4 rounded-md border border-clay bg-paper-raised p-space-4">
      <p className="font-medium text-clay">{messageOf(error)}</p>
      {onRetry !== undefined && (
        <button type="button" onClick={onRetry} className="btn btn-secondary mt-space-2">
          다시 불러오기
        </button>
      )}
    </div>
  );
}

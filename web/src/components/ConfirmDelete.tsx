import { useState } from 'react';

/** 인라인 2단계 삭제 확인("삭제" → "정말 지울까요? 지우기 / 취소"). 브라우저 기본 확인창을 쓰지 않는다. */
export function ConfirmDelete({ label = '삭제', onConfirm }: { label?: string; onConfirm: () => void | Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!asking) {
    return (
      // 조용한 버튼의 안쪽 여백(space-2)만큼 왼쪽으로 당겨, 글자가 카드 본문과 같은 선에서 시작하게 한다.
      <button type="button" onClick={() => setAsking(true)} className="btn btn-quiet -ml-space-2 text-ink-muted">
        {label}
      </button>
    );
  }
  return (
    <span role="group" aria-label="삭제 확인" className="inline-flex flex-wrap items-center gap-space-2">
      <span className="font-medium">정말 지울까요?</span>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setAsking(false);
          }
        }}
        className="btn btn-danger"
      >
        지우기
      </button>
      <button type="button" onClick={() => setAsking(false)} className="btn btn-secondary">
        취소
      </button>
    </span>
  );
}

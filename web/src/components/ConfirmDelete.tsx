import { useState } from 'react';

/** 인라인 2단계 삭제 확인("삭제" → "정말 지울까요? 지우기 / 취소"). 브라우저 기본 확인창을 쓰지 않는다. */
export function ConfirmDelete({ label = '삭제', onConfirm }: { label?: string; onConfirm: () => void | Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="inline-flex min-h-12 items-center rounded-control px-3 font-semibold text-ink-soft hover:bg-grid-wash">
        {label}
      </button>
    );
  }
  return (
    <span role="group" aria-label="삭제 확인" className="inline-flex flex-wrap items-center gap-2">
      <span className="font-semibold">정말 지울까요?</span>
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
        className="inline-flex min-h-12 items-center rounded-control bg-danger px-4 font-bold text-white disabled:opacity-60"
      >
        지우기
      </button>
      <button type="button" onClick={() => setAsking(false)} className="inline-flex min-h-12 items-center rounded-control border-[1.5px] border-ink-soft px-4 font-semibold">
        취소
      </button>
    </span>
  );
}

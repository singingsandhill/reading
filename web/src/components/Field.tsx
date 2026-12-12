import type { ReactNode } from 'react';

/** 입력칸 공통 모양(높이 48px 이상, 먹색 테두리, 흰 바탕). */
export const inputClass = 'min-h-12 rounded-control border-[1.5px] border-ink-soft bg-white px-3 font-normal';

/** 레이블 + 입력 + (선택) 도움말. 레이블이 입력칸을 감싸 접근성 이름이 된다. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 font-semibold">
      {label}
      {children}
      {hint !== undefined && <span className="text-sm font-normal text-ink-soft">{hint}</span>}
    </label>
  );
}

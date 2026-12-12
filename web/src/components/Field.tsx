import type { ReactNode } from 'react';

/** 입력칸 공통 모양(높이 48px 이상, ink-muted 1px 테두리, paper-raised 바탕). 스타일은 styles.css의 .input에 있다. */
export const inputClass = 'input';

/** 레이블 + 입력 + (선택) 도움말. 레이블이 입력칸을 감싸 접근성 이름이 된다. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-space-2">
      <span className="label">{label}</span>
      {children}
      {hint !== undefined && <span className="caption text-ink-muted">{hint}</span>}
    </label>
  );
}

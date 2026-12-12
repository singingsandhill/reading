import type { ReactNode } from 'react';

/** 비어 있는 곳은 분위기가 아니라 다음 행동을 알려 준다. */
export function EmptyState({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="border-y border-hairline py-space-8 text-center">
      <p className="heading">{title}</p>
      {hint !== undefined && <p className="mt-space-2 text-ink-muted">{hint}</p>}
      {children !== undefined && <div className="mt-space-4 flex justify-center">{children}</div>}
    </div>
  );
}

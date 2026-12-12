/**
 * 글쓰기 폼이 닫혀 있을 때 보이는 "입력 칸처럼 생긴 버튼". 빈 버튼 하나보다 무엇을 쓰면 되는지가 먼저 보여서
 * 첫 글의 부담을 낮춘다. 누르면(로그인·별칭이 필요하면 그 창부터) 실제 폼이 열린다.
 */
export function ComposerPrompt({ prompt, action, onOpen }: { prompt: string; action: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="composer-prompt"
      className="group flex min-h-14 w-full items-center justify-between gap-space-4 rounded-md border border-ink-muted bg-paper-raised px-space-4 py-space-2 text-left hover:border-forest"
    >
      <span className="text-ink-muted group-hover:text-ink">{prompt}</span>
      <span className="btn btn-primary min-h-10 shrink-0">{action}</span>
    </button>
  );
}

/** 반전이 있는 책에서만 보이는 "스포일러 포함" 체크. 기본은 꺼져 있다. */
export function SpoilerCheckbox({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-start gap-space-4 rounded-md border border-hairline px-space-4 py-space-2">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-space-2 h-5 w-5 shrink-0 accent-forest" />
      <span>
        <span className="font-medium">스포일러 포함</span>
        <span className="caption block text-ink-muted">반전·결말을 다룬다면 체크해 주세요. 아직 그 장을 안 읽은 사람에게만 접혀서 보여요.</span>
      </span>
    </label>
  );
}

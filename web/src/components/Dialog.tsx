import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  /** 닫을 수 있는 창인가. false면 Esc·바깥 클릭·두 번 연속 Esc로도 닫히지 않는다(별칭 창). */
  dismissible: boolean;
  onClose?: () => void;
  title: string;
  children: ReactNode;
  testId?: string;
}

/** 네이티브 `<dialog>`를 모달로 연다. 포커스가 창 안에 갇히고 뒤 화면은 조작할 수 없다. 마운트되어 있는 동안 열려 있다. */
export function Dialog({ dismissible, onClose, title, children, testId }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-testid={testId}
      onCancel={(event) => {
        // Esc. 닫을 수 없는 창에서는 막는다.
        if (!dismissible) event.preventDefault();
      }}
      onClose={() => {
        // 브라우저는 Esc를 연달아 누르면 막은 cancel도 무시하고 닫는다. 닫을 수 없는 창이면 곧바로 다시 연다.
        if (!dismissible) ref.current?.showModal();
        else onClose?.();
      }}
      onClick={(event) => {
        // 창 밖(::backdrop)을 누르면 dialog 요소 자신이 대상이 된다.
        if (dismissible && event.target === ref.current) onClose?.();
      }}
    >
      <div className="p-6">
        <h2 id={titleId} className="mb-1 font-serif text-2xl font-bold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}

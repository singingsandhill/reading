import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

const ToastContext = createContext<(message: string) => void>(() => {});

/** 짧은 안내 문구(저장했어요 등). 화면 아래에 3.5초 보였다가 사라지고, 스크린 리더에는 읽어 준다. */
export function useToast(): (message: string) => void {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const show = useCallback((text: string) => {
    setMessage(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 3500);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-space-6 z-50 flex justify-center px-space-4">
        {message !== null && (
          <div data-testid="toast" className="label rounded-md bg-ink px-space-4 py-space-2 text-paper">
            {message}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

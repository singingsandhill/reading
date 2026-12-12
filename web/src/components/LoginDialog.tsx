import { useState, type FormEvent } from 'react';
import { ApiClientError, messageOf } from '../api.ts';
import { Dialog } from './Dialog.tsx';

interface LoginDialogProps {
  login: (email: string, adminKey?: string) => Promise<void>;
  onClose: () => void;
  onSuccess: () => void;
}

/** 이메일 한 칸으로 시작하는 로그인 창. 서버가 운영진 키를 요구하면(admin_key_required) 키 칸이 나타난다. */
export function LoginDialog({ login, onClose, onSuccess }: LoginDialogProps) {
  const [email, setEmail] = useState('');
  const [adminKey, setAdminKey] = useState('');
  const [needsKey, setNeedsKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(email, needsKey ? adminKey : undefined);
      onSuccess();
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.code === 'admin_key_required') {
        setNeedsKey(true);
        setError('운영진 계정이에요. 운영진 키도 함께 입력해 주세요.');
      } else {
        setError(messageOf(caught));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog dismissible onClose={onClose} title="이메일로 시작하기" testId="login-dialog">
      <ul className="mb-4 grid list-disc gap-1 pl-5 text-ink-soft">
        <li>이메일만 입력하면 바로 시작돼요. 비밀번호도, 인증 메일도 없어요.</li>
        <li>다른 회원에게는 이메일 대신 <strong className="font-semibold text-ink">별칭</strong>만 보여요.</li>
        <li>다음에도 같은 이메일로 들어오면 내 기록이 그대로 있어요.</li>
      </ul>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <label className="grid gap-1.5 font-semibold">
          이메일
          <input
            type="email"
            name="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            required
            placeholder="me@example.com"
            className="min-h-12 rounded-control border-[1.5px] border-ink-soft bg-white px-3 font-normal"
          />
        </label>
        {needsKey && (
          <label className="grid gap-1.5 font-semibold">
            운영진 키
            <input
              type="password"
              name="adminKey"
              value={adminKey}
              onChange={(event) => setAdminKey(event.target.value)}
              autoComplete="off"
              className="min-h-12 rounded-control border-[1.5px] border-ink-soft bg-white px-3 font-normal"
            />
          </label>
        )}
        {error !== null && (
          <p role="alert" className="font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 rounded-control border-[1.5px] border-ink-soft px-5 font-semibold"
          >
            닫기
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep disabled:opacity-60"
          >
            {busy ? '확인하는 중…' : '시작하기'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

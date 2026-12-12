import { useState, type FormEvent } from 'react';
import { LIMITS } from '../../../shared/constants.ts';
import { messageOf } from '../api.ts';
import { countGraphemes } from '../lib/text.ts';
import { Dialog } from './Dialog.tsx';

/** 별칭이 없는 로그인 직후에 뜨는 창. 닫을 수 없다: 별칭을 저장해야 글쓰기를 이어갈 수 있다. */
export function NicknameDialog({ save }: { save: (nickname: string) => Promise<void> }) {
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const length = countGraphemes(nickname.trim());
  const { min, max } = LIMITS.nickname;
  const valid = length >= min && length <= max;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !valid) return;
    setBusy(true);
    setError(null);
    try {
      await save(nickname);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog dismissible={false} title="별칭을 정해 주세요" testId="nickname-dialog">
      <p className="mb-4 text-ink-soft">
        진도·문장·토론에 이 이름이 보여요. 이메일은 누구에게도 보이지 않아요. 나중에 내 기록에서 바꿀 수 있어요.
      </p>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <label className="grid gap-1.5 font-semibold">
          별칭
          <input
            type="text"
            name="nickname"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            autoComplete="nickname"
            autoFocus
            placeholder="예: 소피, 밀러, 92학번 김OO"
            className="min-h-12 rounded-control border-[1.5px] border-ink-soft bg-white px-3 font-normal"
          />
          <span className={`text-sm font-normal ${length > max ? 'text-danger' : 'text-ink-soft'}`}>
            {min}~{max}자 ({length}/{max})
          </span>
        </label>
        {error !== null && (
          <p role="alert" className="font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy || !valid}
            className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep disabled:opacity-60"
          >
            {busy ? '저장하는 중…' : '이 별칭으로 시작하기'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

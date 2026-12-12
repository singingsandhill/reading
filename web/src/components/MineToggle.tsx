import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth.tsx';

/**
 * `?mine=1`(내 글만 보기) 상태. 주소에 남아서 마이페이지·북마크에서 바로 "내가 저장한 문장"으로 들어올 수 있다.
 * 로그인하지 않았으면 항상 꺼져 있다.
 */
export function useMineFilter(): [boolean, (value: boolean) => void] {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const mine = user !== null && params.get('mine') === '1';
  const setMine = (value: boolean) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set('mine', '1');
        else next.delete('mine');
        return next;
      },
      { replace: true },
    );
  return [mine, setMine];
}

/** "전체 / 내 글만" 두 칸 토글. 모임 현장에서 내가 남긴 것만 빨리 꺼낼 때 쓴다. */
export function MineToggle({ mine, onChange, mineLabel }: { mine: boolean; onChange: (value: boolean) => void; mineLabel: string }) {
  const { user } = useAuth();
  if (user === null) return null;
  const options = [
    { value: false, label: '모두' },
    { value: true, label: mineLabel },
  ];
  return (
    <div role="group" aria-label="보기 범위" className="inline-flex rounded-control border-[1.5px] border-ink-soft p-0.5">
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={mine === option.value}
          onClick={() => onChange(option.value)}
          className={`min-h-11 rounded-[0.35rem] px-4 font-semibold ${mine === option.value ? 'bg-ink text-paper' : 'hover:bg-grid-wash'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

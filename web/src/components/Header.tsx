import { Link } from 'react-router-dom';
import { useAuth } from '../auth.tsx';

export function Header() {
  const { user, ready, requireLogin } = useAuth();
  return (
    <header className="sticky top-0 z-20 border-b border-grid-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-2.5">
        <Link to="/" className="inline-flex min-h-12 shrink-0 items-center whitespace-nowrap font-serif text-xl font-bold">
          훕라 리딩클럽
        </Link>
        <nav aria-label="사용자" className="flex min-w-0 items-center gap-1">
          {ready && user !== null && user.role === 'admin' && (
            <Link to="/admin" className="inline-flex min-h-12 items-center rounded-control px-3 font-semibold text-grid-deep hover:bg-grid-wash">
              운영
            </Link>
          )}
          {ready && user !== null && (
            <Link
              to="/me"
              title={user.nickname ?? undefined}
              data-testid="header-me"
              className="inline-flex min-h-12 min-w-0 max-w-56 items-center gap-1.5 rounded-control border-[1.5px] border-grid-line px-3 font-semibold hover:bg-grid-wash"
            >
              {/* 모임 현장에서 "내가 저장한 문장·질문"을 한 번에 찾도록 이름 대신 "내 기록"을 먼저 보여 준다.
                  긴 별칭은 말줄임으로 줄여 헤더가 두 줄로 깨지지 않게 한다. */}
              <span className="shrink-0">내 기록</span>
              {user.nickname !== null && <span className="hidden truncate font-normal text-ink-soft sm:inline">· {user.nickname}</span>}
            </Link>
          )}
          {ready && user === null && (
            <button
              type="button"
              onClick={() => void requireLogin()}
              className="inline-flex min-h-12 items-center rounded-control border-[1.5px] border-grid px-4 font-bold text-grid-deep hover:bg-grid-wash"
            >
              로그인
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}

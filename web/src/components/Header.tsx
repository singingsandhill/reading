import { Link } from 'react-router-dom';
import { useAuth } from '../auth.tsx';

export function Header() {
  const { user, ready, requireLogin } = useAuth();
  return (
    <header className="sticky top-0 z-20 border-b border-hairline bg-paper">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-space-4 px-space-6 py-space-2">
        <Link to="/" className="heading inline-flex min-h-12 shrink-0 items-center whitespace-nowrap">
          훕라 리딩클럽
        </Link>
        <nav aria-label="사용자" className="flex min-w-0 items-center gap-space-2">
          {ready && user !== null && user.role === 'admin' && (
            <Link to="/admin" className="btn btn-quiet">
              운영
            </Link>
          )}
          {ready && user !== null && (
            <Link to="/me" title={user.nickname ?? undefined} data-testid="header-me" className="btn btn-secondary min-w-0 max-w-56">
              {/* 모임 현장에서 "내가 저장한 문장·질문"을 한 번에 찾도록 이름 대신 "내 기록"을 먼저 보여 준다.
                  긴 별칭은 말줄임으로 줄여 헤더가 두 줄로 깨지지 않게 한다. */}
              <span className="shrink-0">내 기록</span>
              {user.nickname !== null && <span className="hidden min-w-0 truncate font-normal text-ink-muted sm:inline">· {user.nickname}</span>}
            </Link>
          )}
          {ready && user === null && (
            <button type="button" onClick={() => void requireLogin()} className="btn btn-secondary">
              로그인
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}

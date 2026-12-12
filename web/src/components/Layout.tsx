import { Outlet } from 'react-router-dom';
import { useAuth } from '../auth.tsx';
import { Header } from './Header.tsx';

export function Layout() {
  const { ready } = useAuth();
  return (
    <>
      <a
        href="#main"
        className="label sr-only focus:not-sr-only focus:fixed focus:left-space-4 focus:top-space-4 focus:z-50 focus:rounded-md focus:bg-ink focus:px-space-4 focus:py-space-2 focus:text-paper"
      >
        본문으로 건너뛰기
      </a>
      <Header />
      <main id="main" className="mx-auto w-full max-w-5xl px-space-6 pb-space-8 pt-space-6">
        {/* 로그인 상태를 알기 전에는 화면을 그리지 않는다(사용자별 데이터를 두 번 불러오지 않도록). */}
        {ready ? <Outlet /> : <p role="status" className="py-space-8 text-ink-muted">불러오는 중…</p>}
      </main>
    </>
  );
}

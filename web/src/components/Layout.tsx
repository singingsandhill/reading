import { Outlet } from 'react-router-dom';
import { useAuth } from '../auth.tsx';
import { Header } from './Header.tsx';

export function Layout() {
  const { ready } = useAuth();
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-ink focus:px-4 focus:py-2 focus:text-paper"
      >
        본문으로 건너뛰기
      </a>
      <Header />
      <main id="main" className="mx-auto w-full max-w-5xl px-5 pb-24 pt-6">
        {/* 로그인 상태를 알기 전에는 화면을 그리지 않는다(사용자별 데이터를 두 번 불러오지 않도록). */}
        {ready ? <Outlet /> : <p role="status" className="py-10 text-ink-soft">불러오는 중…</p>}
      </main>
    </>
  );
}

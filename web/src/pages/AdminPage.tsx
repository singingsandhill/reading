import { useState } from 'react';
import { useAuth } from '../auth.tsx';
import { AdminBooks } from '../components/AdminBooks.tsx';
import { AdminMembers } from '../components/AdminMembers.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { usePageTitle } from '../hooks.ts';

const TABS = [
  { id: 'books', label: '도서' },
  { id: 'admins', label: '관리자' },
] as const;

export function AdminPage() {
  const { user, requireLogin } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('books');
  usePageTitle('운영');

  if (user === null) {
    return (
      <EmptyState title="운영진만 볼 수 있어요" hint="운영진 이메일로 로그인해 주세요.">
        <button type="button" onClick={() => void requireLogin()} className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep">
          로그인
        </button>
      </EmptyState>
    );
  }
  if (user.role !== 'admin') {
    return <EmptyState title="운영진만 볼 수 있어요" hint="운영진 권한이 필요한 화면이에요. 필요하면 운영진에게 문의해 주세요." />;
  }

  return (
    <>
      <h1 className="mb-6 font-serif text-4xl font-bold">운영</h1>
      <div role="tablist" aria-label="운영 메뉴" className="mb-6 flex gap-2 border-b-[1.5px] border-grid-line">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`-mb-[1.5px] min-h-12 border-b-[3px] px-4 font-serif text-xl font-bold ${tab === item.id ? 'border-grid text-ink' : 'border-transparent text-ink-soft hover:text-ink'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{tab === 'books' ? <AdminBooks /> : <AdminMembers />}</div>
    </>
  );
}

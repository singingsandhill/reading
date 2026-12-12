import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState.tsx';

export function NotFoundPage() {
  return (
    <EmptyState title="찾을 수 없는 페이지예요" hint="주소를 다시 확인하거나 처음 화면에서 책을 골라 주세요.">
      <Link to="/" className="inline-flex min-h-12 items-center rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep">
        처음으로
      </Link>
    </EmptyState>
  );
}

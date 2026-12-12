import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AdminMember, AdminMembersResponse } from '../../../shared/api-types.ts';
import { api, messageOf } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { useResource } from '../hooks.ts';
import { formatKst } from '../lib/format.ts';
import { ConfirmDelete } from './ConfirmDelete.tsx';
import { ErrorNotice } from './ErrorNotice.tsx';
import { Field, inputClass } from './Field.tsx';
import { useToast } from './Toast.tsx';

/** 운영 화면 `관리자` 탭: 회원 목록(이메일은 여기서만 보인다), 권한 부여·해제, 이메일로 운영진 미리 등록. */
export function AdminMembers() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const members = useResource((signal) => api<AdminMembersResponse>('/admin/members', { signal }), []);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, done: string) {
    setError(null);
    try {
      await action();
      toast(done);
      members.reload();
    } catch (caught) {
      setError(messageOf(caught));
    }
  }

  async function revoke(member: AdminMember) {
    await run(async () => {
      await api(`/admin/admins/${member.id}`, { method: 'DELETE' });
      // 내 권한을 내려놓았으면 운영 화면에 더 머물 수 없다.
      if (member.id === user?.id) {
        await refresh();
        navigate('/');
      }
    }, '운영진 권한을 해제했어요');
  }

  async function preRegister(event: FormEvent) {
    event.preventDefault();
    if (busy || email.trim() === '') return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ status: 'promoted' | 'pending' }>('/admin/admins', { method: 'POST', body: { email } });
      toast(result.status === 'promoted' ? '이미 가입한 회원이라 바로 운영진이 됐어요' : '미리 등록했어요. 이 이메일로 로그인하면 운영진이 돼요');
      setEmail('');
      members.reload();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-10">
      <section aria-labelledby="members-title">
        <h2 id="members-title" className="font-serif text-2xl font-bold">
          회원 {members.data !== undefined && `${members.data.members.length}명`}
        </h2>
        {members.error !== null && <ErrorNotice error={members.error} onRetry={members.reload} />}
        {error !== null && (
          <p role="alert" className="mt-3 font-semibold text-danger">
            {error}
          </p>
        )}
        <ul className="mt-3">
          {members.data?.members.map((member) => (
            <li key={member.id} data-testid="admin-member" className="grid gap-2 border-t border-grid-line py-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_auto] md:items-center md:gap-6">
              <p className="font-semibold">
                {member.nickname ?? <span className="font-normal text-ink-soft">(별칭 없음)</span>}
                {member.role === 'admin' && <span className="ml-2 font-bold text-grid-deep">운영진</span>}
              </p>
              <p className="text-ink-soft">
                <span className="break-all">{member.email}</span>
                <span className="block text-sm">마지막 로그인 {member.lastLoginAt === null ? '기록 없음' : formatKst(member.lastLoginAt)}</span>
              </p>
              <div>
                {member.role === 'member' ? (
                  <button
                    type="button"
                    onClick={() => void run(() => api('/admin/admins', { method: 'POST', body: { email: member.email } }), '운영진으로 올렸어요')}
                    className="min-h-12 rounded-control border-[1.5px] border-grid px-4 font-bold text-grid-deep hover:bg-grid-wash"
                  >
                    {member.nickname ?? member.email} 운영진으로 올리기
                  </button>
                ) : member.isEnvAdmin ? (
                  <p className="max-w-56 text-sm text-ink-soft">서버 설정(ADMIN_EMAILS)으로 지정된 관리자예요. 서버 설정에서 지우면 해제할 수 있어요.</p>
                ) : (
                  <ConfirmDelete label="운영진 해제" onConfirm={() => revoke(member)} />
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="pending-title">
        <h2 id="pending-title" className="font-serif text-2xl font-bold">
          이메일로 운영진 미리 등록
        </h2>
        <p className="mt-1 text-ink-soft">아직 로그인한 적 없는 운영진의 이메일을 적어 두면, 그 이메일로 처음 로그인할 때 바로 운영진이 돼요.</p>
        <form onSubmit={preRegister} noValidate className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <Field label="운영진 이메일">
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="staff@example.com" className={inputClass} />
            </Field>
          </div>
          <button type="submit" disabled={busy || email.trim() === ''} className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep disabled:opacity-60">
            미리 등록
          </button>
        </form>
        {members.data !== undefined && members.data.pendingAdmins.length > 0 && (
          <ul className="mt-4">
            {members.data.pendingAdmins.map((pending) => (
              <li key={pending.id} data-testid="pending-admin" className="flex flex-wrap items-center justify-between gap-3 border-t border-grid-line py-3">
                <span className="break-all">
                  {pending.email}
                  <span className="ml-2 text-sm text-ink-soft">로그인 대기 중</span>
                </span>
                <ConfirmDelete label="등록 삭제" onConfirm={() => run(() => api(`/admin/pending-admins/${pending.id}`, { method: 'DELETE' }), '미리 등록을 지웠어요')} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

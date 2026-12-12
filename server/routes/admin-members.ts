import { Hono } from 'hono';
import type { AdminMember, AdminMembersResponse, PendingAdmin } from '../../shared/api-types.ts';
import { isEnvAdmin, mustUser, requireAdmin } from '../auth.ts';
import { all, one, run, transaction } from '../db.ts';
import { E } from '../errors.ts';
import { toIso } from '../time.ts';
import type { AppDeps, AppEnv } from '../types.ts';
import { parseEmail, parseId, readJsonObject } from '../validate.ts';

interface MemberRow {
  id: number;
  email: string;
  nickname: string | null;
  role: 'member' | 'admin';
  created_at: string;
  last_login_at: string | null;
}

interface PendingRow {
  id: number;
  email: string;
  created_at: string;
}

/** 운영진 전용 회원·관리자 관리(이메일을 보여 주는 유일한 API). 마운트 위치는 `/admin`. */
export function adminMembersRoutes(deps: AppDeps): Hono<AppEnv> {
  const { db, config } = deps;
  const app = new Hono<AppEnv>();
  app.use('*', requireAdmin);

  app.get('/members', (c) => {
    const members: AdminMember[] = all<MemberRow>(
      db,
      'SELECT id, email, nickname, role, created_at, last_login_at FROM users ORDER BY id',
    ).map((row) => ({
      id: row.id,
      email: row.email,
      nickname: row.nickname,
      role: row.role,
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at,
      isEnvAdmin: isEnvAdmin(config, row.email),
    }));
    // 사전 등록 중 아직 로그인하지 않은 사람만 대기 목록에 보인다.
    const pendingAdmins: PendingAdmin[] = all<PendingRow>(
      db,
      `SELECT a.id, a.email, a.created_at FROM admin_emails a
        WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.email = a.email)
        ORDER BY a.id`,
    ).map((row) => ({
      id: row.id,
      email: row.email,
      createdAt: row.created_at,
      isEnvAdmin: isEnvAdmin(config, row.email),
    }));
    const body: AdminMembersResponse = { members, pendingAdmins };
    return c.json(body);
  });

  // 기존 회원이면 바로 승격, 아직 가입하지 않은 이메일이면 사전 등록(로그인할 때 관리자가 된다).
  app.post('/admins', async (c) => {
    const email = parseEmail((await readJsonObject(c)).email);
    const me = mustUser(c);
    const status = transaction(db, () => {
      const existing = one<{ id: number }>(db, 'SELECT id FROM users WHERE email = ?', email);
      if (existing !== undefined) {
        run(db, "UPDATE users SET role = 'admin' WHERE id = ?", existing.id);
        return 'promoted' as const;
      }
      run(
        db,
        'INSERT OR IGNORE INTO admin_emails(email, added_by, created_at) VALUES (?, ?, ?)',
        email,
        me.id,
        toIso(deps.clock()),
      );
      return 'pending' as const;
    });
    return c.json({ status });
  });

  app.delete('/admins/:userId', (c) => {
    const id = parseId(c.req.param('userId'));
    const target = id === null ? undefined : one<{ id: number; email: string; role: string }>(db, 'SELECT id, email, role FROM users WHERE id = ?', id);
    if (target === undefined) throw E.notFound('회원을 찾을 수 없어요');
    // 환경변수 관리자는 로그인할 때마다 다시 부여되므로 화면에서 해제할 수 없다.
    if (isEnvAdmin(config, target.email)) {
      throw E.conflict('env_admin', '서버 설정(ADMIN_EMAILS)으로 지정된 관리자예요. 서버 설정에서 먼저 지워 주세요');
    }
    transaction(db, () => {
      const admins = one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM users WHERE role = 'admin'")?.n ?? 0;
      if (target.role === 'admin' && admins <= 1) throw E.conflict('last_admin', '마지막 관리자는 해제할 수 없어요');
      run(db, "UPDATE users SET role = 'member' WHERE id = ?", target.id);
      // 사전 등록이 남아 있으면 다음 로그인에서 다시 관리자가 되므로 함께 지운다.
      run(db, 'DELETE FROM admin_emails WHERE email = ?', target.email);
    });
    return c.json({ ok: true });
  });

  app.delete('/pending-admins/:id', (c) => {
    const id = parseId(c.req.param('id'));
    const row = id === null ? undefined : one<{ id: number }>(db, 'SELECT id FROM admin_emails WHERE id = ?', id);
    if (row === undefined) throw E.notFound('사전 등록을 찾을 수 없어요');
    run(db, 'DELETE FROM admin_emails WHERE id = ?', row.id);
    return c.json({ ok: true });
  });

  return app;
}

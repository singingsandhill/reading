import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig, normalizeBasePath } from './config.ts';

test('기본값', () => {
  const c = loadConfig({});
  assert.equal(c.port, 8080);
  assert.equal(c.host, '0.0.0.0');
  assert.equal(c.basePath, '/reading');
  assert.equal(c.sessionDays, 60);
  assert.equal(c.isProduction, false);
  assert.equal(c.adminLoginKey, null);
  assert.equal(c.signupFormUrl, 'https://forms.gle/2vp2rajPZM7z6Juh9');
});

test('ADMIN_EMAILS는 쉼표로 나누고 공백 제거·소문자·빈 항목 무시', () => {
  const c = loadConfig({ ADMIN_EMAILS: ' Admin1@Example.com, ,admin2@example.com,' });
  assert.deepEqual([...c.adminEmails], ['admin1@example.com', 'admin2@example.com']);
});

test('normalizeBasePath', () => {
  const cases = [
    ['/reading/', '/reading'],
    ['reading', '/reading'],
    ['', ''],
    ['/', ''],
    ['/a/b/', '/a/b'],
  ] as const;
  for (const [input, expected] of cases) assert.equal(normalizeBasePath(input), expected);
  assert.equal(normalizeBasePath(undefined), '/reading');
});

test('NODE_ENV=production이면 isProduction', () => {
  assert.equal(loadConfig({ NODE_ENV: 'production' }).isProduction, true);
});

test('잘못된 PORT/SESSION_DAYS는 예외', () => {
  for (const p of ['abc', '0', '70000']) assert.throws(() => loadConfig({ PORT: p }), /PORT/);
  assert.throws(() => loadConfig({ SESSION_DAYS: '0' }), /SESSION_DAYS/);
});

test('dbPath는 DATA_DIR/reading.db, ADMIN_LOGIN_KEY는 공백 제거 후 빈 값이면 null', () => {
  const c = loadConfig({ DATA_DIR: '/data', ADMIN_LOGIN_KEY: '  ' });
  assert.equal(c.dbPath, '/data/reading.db');
  assert.equal(c.dataDir, '/data');
  assert.equal(c.adminLoginKey, null);
  assert.equal(loadConfig({ ADMIN_LOGIN_KEY: ' k-12345 ' }).adminLoginKey, 'k-12345');
});

test('빈 문자열 환경변수는 설정하지 않은 것과 같다 (compose가 ${VAR:-}로 빈 값을 넘긴다)', () => {
  const blanks = loadConfig({
    NODE_ENV: '', PORT: '', HOST: '', BASE_PATH: '', DATA_DIR: '', WEB_DIST: '',
    SESSION_DAYS: '', ADMIN_EMAILS: '', ADMIN_LOGIN_KEY: '', SIGNUP_FORM_URL: '',
  });
  assert.deepEqual(blanks, loadConfig({}));
});

test('BASE_PATH=/ 는 루트 배포(빈 basePath)', () => {
  assert.equal(loadConfig({ BASE_PATH: '/' }).basePath, '');
});

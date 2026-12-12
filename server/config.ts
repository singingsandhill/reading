import path from 'node:path';

export interface Config {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  host: string;
  /** '' 또는 '/reading' 같은 값. 끝 슬래시 없음. */
  basePath: string;
  dataDir: string;
  dbPath: string;
  webDist: string;
  /** 소문자로 정규화된 ADMIN_EMAILS. */
  adminEmails: ReadonlySet<string>;
  adminLoginKey: string | null;
  sessionDays: number;
  signupFormUrl: string;
}

type Env = Record<string, string | undefined>;

const DEFAULT_BASE_PATH = '/reading';
const DEFAULT_SIGNUP_FORM_URL = 'https://forms.gle/2vp2rajPZM7z6Juh9';

/** 비어 있거나 공백뿐인 값은 설정하지 않은 것으로 본다(compose가 `${VAR:-}`로 빈 값을 넘긴다). */
function opt(env: Env, key: string): string | undefined {
  const value = env[key]?.trim();
  return value === undefined || value === '' ? undefined : value;
}

function intEnv(env: Env, key: string, fallback: number, min: number, max: number): number {
  const raw = opt(env, key);
  if (raw === undefined) return fallback;
  const value = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${key}는 ${min}~${max} 사이의 정수여야 해요 (받은 값: "${raw}")`);
  }
  return value;
}

/** undefined → '/reading', ''·'/' → '' (루트), 그 밖에는 앞에 슬래시 하나·끝 슬래시 없음. */
export function normalizeBasePath(input: string | undefined): string {
  if (input === undefined) return DEFAULT_BASE_PATH;
  const trimmed = input.trim().replace(/\/{2,}/g, '/').replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? '' : `/${trimmed}`;
}

export function loadConfig(env: Env = process.env): Config {
  const nodeEnv = opt(env, 'NODE_ENV') ?? 'development';
  const dataDir = path.resolve(opt(env, 'DATA_DIR') ?? './data');
  const adminEmails = new Set(
    (opt(env, 'ADMIN_EMAILS') ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email !== ''),
  );

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port: intEnv(env, 'PORT', 8080, 1, 65535),
    host: opt(env, 'HOST') ?? '0.0.0.0',
    basePath: normalizeBasePath(opt(env, 'BASE_PATH')),
    dataDir,
    dbPath: path.join(dataDir, 'reading.db'),
    webDist: path.resolve(opt(env, 'WEB_DIST') ?? './web/dist'),
    adminEmails,
    adminLoginKey: opt(env, 'ADMIN_LOGIN_KEY') ?? null,
    sessionDays: intEnv(env, 'SESSION_DAYS', 60, 1, 365),
    signupFormUrl: opt(env, 'SIGNUP_FORM_URL') ?? DEFAULT_SIGNUP_FORM_URL,
  };
}

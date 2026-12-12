import { LIMITS } from '../shared/constants.ts';
import { E } from './errors.ts';

/**
 * 입력 정리·검증. 실패하면 한국어 메시지가 담긴 ApiError(400)를 던진다.
 * 글자 수는 화면에서 보이는 한 글자(grapheme) 기준으로 센다(이모지 가족 = 1자, NFD 한글 = NFC로 합쳐서 센다).
 *
 * 보이지 않는 글자는 소스에 직접 쓰지 않고 코드 포인트 숫자로 적는다(눈에 안 보이는 문자가 소스에 섞이는 것을 막는다).
 */

type Range = readonly [first: number, last: number];

function charClass(ranges: readonly Range[]): RegExp {
  const body = ranges
    .map(([first, last]) =>
      first === last ? String.fromCodePoint(first) : `${String.fromCodePoint(first)}-${String.fromCodePoint(last)}`,
    )
    .join('');
  return new RegExp(`[${body}]`, 'g');
}

/**
 * 화면에 보이지 않거나 방향을 뒤집는 글자(탭·줄바꿈·세로탭·폼피드는 따로 다룬다).
 * ZWJ(0x200D)·ZWNJ(0x200C)는 이모지 조합에 쓰이므로 남기고, 한글 채움 문자는 빈 이름을 만드는 데 쓰이므로 지운다.
 */
const INVISIBLE = charClass([
  [0x0000, 0x0008], [0x000e, 0x001f], [0x007f, 0x009f], // 제어 문자
  [0x061c, 0x061c], // 아랍어 문자 표시
  [0x115f, 0x1160], // 한글 초성·중성 채움
  [0x180e, 0x180e], // 몽골어 모음 구분
  [0x200b, 0x200b], // 폭 없는 공백
  [0x200e, 0x200f], // 좌우 방향 표시
  [0x2060, 0x2069], // 단어 결합·보이지 않는 연산자·방향 격리
  [0x202a, 0x202e], // 방향 임베딩·덮어쓰기
  [0x3164, 0x3164], // 한글 채움
  [0xfeff, 0xfeff], // 폭 없는 줄바꿈 금지 공백(BOM)
  [0xffa0, 0xffa0], // 반각 한글 채움
]);
const LINE_SEPARATORS = charClass([[0x2028, 0x2029]]);
const VERTICAL_SPACES = charClass([[0x000b, 0x000c]]);
/** 별칭 키에서만 추가로 지우는 글자: 이모지 연결·변형 선택 문자. */
const KEY_JOINERS = charClass([[0x200c, 0x200d], [0xfe0e, 0xfe0f]]);
/** 글자·숫자·기호·문장부호가 하나라도 있어야 "보이는 값"이다. */
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function graphemeCount(value: string): number {
  let count = 0;
  for (const _segment of segmenter.segment(value)) count += 1;
  return count;
}

interface LengthOptions {
  min?: number;
  max: number;
}

function requireString(value: unknown, label: string): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw E.validation(`${label} 형식이 올바르지 않아요`);
  return value;
}

function checkLength(cleaned: string, label: string, options: LengthOptions): string {
  const min = options.min ?? 0;
  if (cleaned === '' || !VISIBLE.test(cleaned)) {
    if (min > 0) throw E.validation(`${label} 입력이 필요해요`);
    return '';
  }
  // UTF-16 길이가 최대 이하면 글자 수도 최대 이하이므로 정확한 계산은 필요할 때만 한다.
  const exact = cleaned.length > options.max || min > 1;
  const count = exact ? graphemeCount(cleaned) : cleaned.length;
  if (count > options.max) throw E.validation(`${label} 길이는 최대 ${options.max}자예요`);
  if (count < min) throw E.validation(`${label} 길이는 최소 ${min}자예요`);
  return cleaned;
}

/** 한 줄 입력: NFC, 보이지 않는 글자 제거, 모든 공백(줄바꿈 포함)을 한 칸으로, 앞뒤 공백 제거. */
export function cleanLine(value: unknown, label: string, options: LengthOptions): string {
  const raw = requireString(value, label);
  const cleaned = raw.normalize('NFC').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  return checkLength(cleaned, label, options);
}

/** 여러 줄 입력: CRLF→LF, 탭·줄바꿈만 남기고 제어 문자 제거, 줄 끝 공백 제거, 빈 줄은 최대 1줄. */
export function cleanText(value: unknown, label: string, options: LengthOptions): string {
  const raw = requireString(value, label);
  const cleaned = raw
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(LINE_SEPARATORS, '\n')
    .replace(VERTICAL_SPACES, ' ')
    .replace(INVISIBLE, '')
    // 줄 끝 공백 제거. `/[ \t]+\n/` 같은 정규식은 공백이 아주 많고 줄바꿈이 없는 입력에서 제곱 시간이 걸려
    // 64KB 본문 하나로 단일 스레드 서버를 몇 초씩 막을 수 있다. 줄 단위 trimEnd는 선형이다.
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return checkLength(cleaned, label, options);
}

export function optionalLine(value: unknown, label: string, max: number): string | null {
  if (value === undefined || value === null) return null;
  const cleaned = cleanLine(value, label, { max });
  return cleaned === '' ? null : cleaned;
}

export function optionalText(value: unknown, label: string, max: number): string | null {
  if (value === undefined || value === null) return null;
  const cleaned = cleanText(value, label, { max });
  return cleaned === '' ? null : cleaned;
}

/** 같은 별칭인지 판단하는 키: NFKC(전각→반각, 한글 조합 통일), 소문자, 공백·보이지 않는 글자·이모지 연결 문자 제거. */
export function nicknameKey(nickname: string): string {
  return nickname
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    .replace(KEY_JOINERS, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function parseNickname(value: unknown): { nickname: string; key: string } {
  const nickname = cleanLine(value, '별칭', LIMITS.nickname);
  return { nickname, key: nicknameKey(nickname) };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** trim + 소문자(+ NFKC로 전각 문자 정리). 형식이 틀리면 invalid_email. */
export function parseEmail(value: unknown): string {
  if (typeof value !== 'string') throw E.invalidEmail();
  const email = value.normalize('NFKC').trim().toLowerCase();
  if (email.length > LIMITS.email.max || !EMAIL_PATTERN.test(email)) throw E.invalidEmail();
  return email;
}

/** URL 경로의 ID. 양의 안전 정수 문자열만 받고 나머지는 null(→ 호출한 쪽이 404). */
export function parseId(value: string | undefined): number | null {
  if (value === undefined || !/^[1-9]\d{0,14}$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

/** JSON 본문의 정수. 문자열·소수·NaN·범위 밖은 거부. */
export function parseIntegerField(
  value: unknown,
  label: string,
  range: { min: number; max: number },
): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < range.min || value > range.max) {
    throw E.validation(`${label} 값이 올바르지 않아요 (${range.min}~${range.max})`);
  }
  return value;
}

/** 장 번호(선택). 없으면 null, 있으면 1..chapterCount. */
export function optionalChapterNo(value: unknown, chapterCount: number): number | null {
  if (value === undefined || value === null) return null;
  if (chapterCount < 1) throw E.validation('이 책에는 장 목록이 없어서 장을 고를 수 없어요');
  return parseIntegerField(value, '장', { min: 1, max: chapterCount });
}

/** 선택 입력 URL. http(s)만, 계정 정보가 든 주소 거부. 정규화한 주소를 돌려준다. */
export function parseHttpUrl(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw E.validation(`${label} 형식이 올바르지 않아요`);
  const text = value.trim();
  if (text === '') return null;
  if (text.length > LIMITS.url.max) throw E.validation(`${label} 길이는 최대 ${LIMITS.url.max}자예요`);
  if (!/^https?:\/\//i.test(text)) throw E.validation(`${label}은 http:// 또는 https://로 시작해야 해요`);
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw E.validation(`${label} 주소 형식을 확인해 주세요`);
  }
  if (url.username !== '' || url.password !== '') throw E.validation(`${label}에 계정 정보를 넣을 수 없어요`);
  return url.href;
}

/** 'YYYY-MM-DD'이고 달력에 실제로 있는 날짜만. 없으면 null. */
export function parseMeetingDate(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw E.validation('모임 날짜는 YYYY-MM-DD 형식이어야 해요');
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw E.validation('모임 날짜가 달력에 없는 날이에요');
  }
  return value;
}

/** `limit`: 기본 100, 최대 200(쓰레기·0 이하는 기본값). `before`: 양의 정수 ID, 쓰레기는 400. */
export function parsePaging(query: Record<string, string | undefined>): { limit: number; before: number | null } {
  const limitText = query.limit;
  const limitValue = limitText !== undefined && /^\d{1,6}$/.test(limitText) ? Number(limitText) : 0;
  const limit = limitValue >= 1 ? Math.min(limitValue, 200) : 100;
  const beforeText = query.before;
  if (beforeText === undefined || beforeText === '') return { limit, before: null };
  const before = parseId(beforeText);
  if (before === null) throw E.validation('before 값이 올바르지 않아요');
  return { limit, before };
}

/** 요청 본문을 JSON 객체로 읽는다. 파싱 실패·객체가 아님 → invalid_json. */
export async function readJsonObject(c: { req: { json(): Promise<unknown> } }): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw E.invalidJson();
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw E.invalidJson();
  return body as Record<string, unknown>;
}

/** 선택형 참/거짓 값. 없으면 기본값, 참/거짓이 아니면 400. */
export function optionalBoolean(value: unknown, label: string, fallback = false): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  throw E.validation(`${label} 값은 true 또는 false여야 해요`);
}

/** 목록 API의 `mine=1`(내가 쓴 글만). */
export function parseMineFlag(value: string | undefined): boolean {
  return value === '1' || value === 'true';
}

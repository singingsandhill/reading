import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from './errors.ts';
import {
  cleanLine,
  cleanText,
  nicknameKey,
  optionalChapterNo,
  optionalLine,
  optionalText,
  parseEmail,
  parseHttpUrl,
  parseId,
  parseIntegerField,
  parseMeetingDate,
  parseNickname,
  parsePaging,
  readJsonObject,
} from './validate.ts';

// 보이지 않는 글자는 소스에 직접 쓰지 않고 코드 포인트로 만든다.
const cp = (...codePoints: number[]) => String.fromCodePoint(...codePoints);
const ZWSP = cp(0x200b); // 폭 없는 공백
const ZWNJ = cp(0x200c);
const ZWJ = cp(0x200d); // 이모지 연결
const RLO = cp(0x202e); // 방향 덮어쓰기
const LINE_SEPARATOR = cp(0x2028);
const HANGUL_FILLER = cp(0x3164);
const BELL = cp(0x07);

const apiError = (status: number, code?: string) => (e: unknown) =>
  e instanceof ApiError && e.status === status && (code === undefined || e.code === code);

test('parseEmail은 공백·대소문자를 정규화한다 [RF1]', () => {
  assert.equal(parseEmail(' Jisu@Gmail.COM '), 'jisu@gmail.com');
  assert.equal(parseEmail('ｊｉｓｕ＠ｇｍａｉｌ．ｃｏｍ'), 'jisu@gmail.com');
});

test('parseEmail은 잘못된 값을 invalid_email로 거부', () => {
  const bad = ['', 'a', 'a@b', 'a b@c.com', '@c.com', `${'x'.repeat(250)}@a.co`, 5, null, undefined];
  for (const value of bad) assert.throws(() => parseEmail(value), apiError(400, 'invalid_email'));
});

test('cleanLine은 NFD 한글을 NFC로 바꾸고 길이를 글자(grapheme) 단위로 센다 [RF2]', () => {
  const nfd = '한글'.normalize('NFD');
  assert.notEqual(nfd, '한글');
  assert.equal(cleanLine(nfd, '별칭', { min: 1, max: 2 }), '한글');
  const family = cp(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467); // 👨‍👩‍👧
  assert.equal(family.length, 8);
  assert.equal(cleanLine(family, '별칭', { min: 1, max: 1 }), family);
});

test('cleanLine은 제로폭·방향 제어 문자를 지우고 공백을 정리한다 [RF5]', () => {
  assert.equal(cleanLine(`  a${RLO}b${ZWSP}c \t d `, '제목', { max: 20 }), 'abc d');
  assert.equal(cleanLine('줄\n바꿈\r\n제거', '제목', { max: 20 }), '줄 바꿈 제거');
});

test('cleanLine은 한글 채움 문자·보이지 않는 글자만으로 된 값을 비어 있는 것으로 본다', () => {
  assert.throws(() => cleanLine(HANGUL_FILLER, '별칭', { min: 1, max: 20 }), apiError(400, 'validation'));
  assert.throws(() => cleanLine(ZWJ + ZWNJ, '별칭', { min: 1, max: 20 }), apiError(400, 'validation'));
  assert.equal(cleanLine(`${HANGUL_FILLER}홍길동${HANGUL_FILLER}`, '별칭', { min: 1, max: 20 }), '홍길동');
});

test('cleanLine은 비었거나 길면 400이고 메시지에 항목 이름이 있다', () => {
  assert.throws(() => cleanLine('   ', '별칭', { min: 1, max: 20 }), /별칭/);
  assert.throws(() => cleanLine('가'.repeat(21), '별칭', { min: 1, max: 20 }), /20/);
  assert.throws(() => cleanLine('가'.repeat(21), '별칭', { min: 1, max: 20 }), apiError(400, 'validation'));
  assert.equal(cleanLine('가'.repeat(20), '별칭', { min: 1, max: 20 }).length, 20);
  assert.throws(() => cleanLine(123, '제목', { max: 10 }), apiError(400, 'validation'));
  assert.throws(() => cleanLine(undefined, '제목', { min: 1, max: 10 }), /제목/);
});

test('cleanText는 CRLF를 LF로, 빈 줄 3개 이상을 2개로, 제어 문자는 제거 [RF5]', () => {
  assert.equal(cleanText(`a\r\nb${BELL}\n\n\n\nc`, '본문', { max: 100 }), 'a\nb\n\nc');
  assert.equal(cleanText('  줄 끝 공백   \n다음 줄  ', '본문', { max: 100 }), '줄 끝 공백\n다음 줄');
  assert.equal(cleanText(`a${LINE_SEPARATOR}b`, '본문', { max: 100 }), 'a\nb');
});

test('cleanText는 긴 URL 한 줄을 그대로 보존 [RF5]', () => {
  const url = `https://example.com/${'a'.repeat(300)}`;
  assert.equal(cleanText(url, '본문', { max: 1000 }), url);
});

test('cleanText는 길이 제한과 필수 여부를 지킨다', () => {
  assert.throws(() => cleanText('가'.repeat(1001), '문장', { min: 1, max: 1000 }), /1000/);
  assert.throws(() => cleanText('  \n ', '문장', { min: 1, max: 1000 }), /문장/);
});

test('optionalLine·optionalText는 비면 null', () => {
  for (const empty of [undefined, null, '', '   ']) {
    assert.equal(optionalLine(empty, '쪽수', 20), null);
    assert.equal(optionalText(empty, '생각', 300), null);
  }
  assert.equal(optionalLine('  p.123 ', '쪽수', 20), 'p.123');
  assert.equal(optionalText('a\r\nb', '생각', 300), 'a\nb');
  assert.throws(() => optionalLine('가'.repeat(21), '쪽수', 20), /20/);
  assert.throws(() => optionalLine(5, '쪽수', 20), apiError(400, 'validation'));
});

test('nicknameKey는 전각·대소문자·공백 차이를 같은 키로 [RF2]', () => {
  assert.equal(nicknameKey('Ｊｉｓｕ'), 'jisu');
  assert.equal(nicknameKey('j i s u'), 'jisu');
  assert.equal(nicknameKey('홍 길동'), nicknameKey('홍길동'));
  assert.equal(nicknameKey('한글'.normalize('NFD')), nicknameKey('한글'));
  assert.equal(nicknameKey(`a${ZWJ}b`), 'ab');
});

test('parseNickname은 정리한 별칭과 키를 함께 돌려준다', () => {
  assert.deepEqual(parseNickname('  Jisu  '), { nickname: 'Jisu', key: 'jisu' });
  assert.throws(() => parseNickname(''), /별칭/);
});

test('parseId [RF3]', () => {
  assert.equal(parseId('12'), 12);
  for (const bad of ['abc', '0', '-1', '1.5', '', undefined, '99999999999999999999', '1e3', ' 3']) {
    assert.equal(parseId(bad), null);
  }
});

test('parseIntegerField는 정수만 받는다 [RF3]', () => {
  assert.equal(parseIntegerField(3, '장', { min: 0, max: 5 }), 3);
  for (const bad of ['3', 1.5, -1, 6, null, Number.NaN]) {
    assert.throws(() => parseIntegerField(bad, '장', { min: 0, max: 5 }), apiError(400, 'validation'));
  }
});

test('optionalChapterNo [RF3]', () => {
  assert.equal(optionalChapterNo(undefined, 5), null);
  assert.equal(optionalChapterNo(null, 5), null);
  assert.equal(optionalChapterNo(5, 5), 5);
  assert.throws(() => optionalChapterNo(6, 5), apiError(400, 'validation'));
  assert.throws(() => optionalChapterNo(0, 5), apiError(400, 'validation'));
  assert.throws(() => optionalChapterNo(1, 0), apiError(400, 'validation'));
});

test('parseHttpUrl은 http(s)만 허용', () => {
  assert.equal(
    parseHttpUrl('https://www.yes24.com/product/goods/61158900', 'Yes24 링크'),
    'https://www.yes24.com/product/goods/61158900',
  );
  assert.equal(parseHttpUrl('https://youtu.be/qWIT6dlHrys', '유튜브 링크'), 'https://youtu.be/qWIT6dlHrys');
  assert.equal(parseHttpUrl('', 'x'), null);
  assert.equal(parseHttpUrl(undefined, 'x'), null);
  const bad = ['javascript:alert(1)', 'ftp://x.y', '//evil.com', 'https://u:p@x.y', 'not a url', `https://x.y/${'a'.repeat(500)}`];
  for (const value of bad) assert.throws(() => parseHttpUrl(value, 'x'), apiError(400, 'validation'));
});

test('parseMeetingDate', () => {
  assert.equal(parseMeetingDate('2027-01-16'), '2027-01-16');
  assert.equal(parseMeetingDate(''), null);
  assert.equal(parseMeetingDate(null), null);
  for (const bad of ['2027-13-40', '2027-02-30', '27-1-1', 'abc', 20270116]) {
    assert.throws(() => parseMeetingDate(bad), apiError(400, 'validation'));
  }
});

test('parsePaging [RF3]', () => {
  assert.deepEqual(parsePaging({}), { limit: 100, before: null });
  assert.equal(parsePaging({ limit: '500' }).limit, 200);
  assert.equal(parsePaging({ limit: '-5' }).limit, 100);
  assert.equal(parsePaging({ limit: 'abc' }).limit, 100);
  assert.equal(parsePaging({ limit: '0' }).limit, 100);
  assert.equal(parsePaging({ limit: '25' }).limit, 25);
  assert.equal(parsePaging({ before: '7' }).before, 7);
  assert.throws(() => parsePaging({ before: 'zzz' }), apiError(400, 'validation'));
});

test('readJsonObject는 객체 본문만 받는다', async () => {
  assert.deepEqual(await readJsonObject({ req: { json: async () => ({ a: 1 }) } }), { a: 1 });
  for (const body of [[1, 2], 'text', 5, null]) {
    await assert.rejects(readJsonObject({ req: { json: async () => body } }), apiError(400, 'invalid_json'));
  }
  await assert.rejects(
    readJsonObject({ req: { json: async () => Promise.reject(new SyntaxError('bad json')) } }),
    apiError(400, 'invalid_json'),
  );
});

// ---- 최종 리뷰에서 나온 회귀 테스트: 공백만 많은 큰 본문이 서버(단일 스레드)를 막지 않는다 ----

function elapsedMs(run: () => void): number {
  const started = performance.now();
  run();
  return performance.now() - started;
}

test('cleanText는 공백·탭만 많은 64KB급 입력도 빠르게 처리한다(제곱 시간 정규식 방지)', () => {
  const inputs = [
    `${' '.repeat(60_000)}x`,
    `${' \t'.repeat(30_000)}x`,
    `x${' '.repeat(60_000)}`,
    `${'a '.repeat(30_000)}b`,
  ];
  for (const input of inputs) {
    const ms = elapsedMs(() => cleanText(input, '본문', { max: 100_000 }));
    assert.ok(ms < 250, `입력 ${input.length}자 처리에 ${ms.toFixed(0)}ms 걸렸어요`);
  }
});

test('cleanText: 줄 끝 공백은 여전히 지워지고 줄바꿈이 많은 입력도 빠르다', () => {
  assert.equal(cleanText(`a${' '.repeat(50_000)}\nb`, '본문', { max: 100_000 }), 'a\nb');
  assert.equal(cleanText('a \t \nb \nc', '본문', { max: 100 }), 'a\nb\nc');
  const manyBlankLines = `a${'\n'.repeat(60_000)}b`;
  assert.equal(cleanText(manyBlankLines, '본문', { max: 100_000 }), 'a\n\nb');
  const ms = elapsedMs(() => cleanText(`${'\n \t'.repeat(20_000)}x`, '본문', { max: 100_000 }));
  assert.ok(ms < 250, `${ms.toFixed(0)}ms`);
});

test('cleanLine·nicknameKey·optionalLine도 공백이 매우 많은 입력에 선형 시간이다', () => {
  const spaces = `${' '.repeat(60_000)}x`;
  assert.ok(elapsedMs(() => cleanLine(spaces, '제목', { max: 100_000 })) < 250);
  assert.ok(elapsedMs(() => nicknameKey(spaces)) < 250);
  assert.ok(elapsedMs(() => optionalLine(spaces, '쪽수', 100_000)) < 250);
});

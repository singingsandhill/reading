import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeHttpUrl } from './url.ts';

test('safeHttpUrl: http(s)만 통과', () => {
  assert.equal(
    safeHttpUrl('https://www.yes24.com/product/goods/61158900'),
    'https://www.yes24.com/product/goods/61158900',
  );
  assert.equal(safeHttpUrl('http://example.com/a?b=c'), 'http://example.com/a?b=c');
  assert.equal(safeHttpUrl('  https://youtu.be/qWIT6dlHrys '), 'https://youtu.be/qWIT6dlHrys');
});

test('safeHttpUrl: 위험한 스킴과 상대 주소는 null', () => {
  for (const bad of ['javascript:alert(1)', '//evil.com', 'data:text/html,x', 'ftp://a.b', 'vbscript:x', '', null, undefined]) {
    assert.equal(safeHttpUrl(bad), null, String(bad));
  }
});

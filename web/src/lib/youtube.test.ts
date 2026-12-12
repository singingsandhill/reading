import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseYouTubeId } from './youtube.ts';

test('parseYouTubeId: 시드 URL과 변형', () => {
  assert.equal(parseYouTubeId('https://youtu.be/qWIT6dlHrys'), 'qWIT6dlHrys');
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=stC_Y3WF5Pc'), 'stC_Y3WF5Pc');
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=stC_Y3WF5Pc&t=30s'), 'stC_Y3WF5Pc');
  assert.equal(parseYouTubeId('https://youtu.be/qWIT6dlHrys?si=abc'), 'qWIT6dlHrys');
  assert.equal(parseYouTubeId('https://m.youtube.com/watch?v=abcDEF12345'), 'abcDEF12345');
  assert.equal(parseYouTubeId('https://youtube.com/embed/stC_Y3WF5Pc'), 'stC_Y3WF5Pc');
  assert.equal(parseYouTubeId('https://www.youtube.com/shorts/abcDEF12345'), 'abcDEF12345');
  assert.equal(parseYouTubeId('  https://youtu.be/qWIT6dlHrys  '), 'qWIT6dlHrys');
});

test('parseYouTubeId: 위험·잘못된 입력은 null', () => {
  const bad = [
    'https://evil.example/watch?v=stC_Y3WF5Pc',
    'https://youtube.com.evil.example/watch?v=abcDEF12345',
    'https://evil.example/https://youtu.be/qWIT6dlHrys',
    'not a url',
    'https://youtu.be/<script>',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/watch',
    'javascript:alert(1)',
    'ftp://youtu.be/qWIT6dlHrys',
    '',
    null,
    undefined,
  ];
  for (const value of bad) assert.equal(parseYouTubeId(value), null, String(value));
});

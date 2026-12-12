import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Chapter } from '../../../shared/api-types.ts';
import { chapterLabel, chaptersToText, groupByPart, parseChapterText, percentOf } from './chapters.ts';

const chapters: Chapter[] = [
  { chapterNo: 1, title: '제1장 에덴동산', part: '1부' },
  { chapterNo: 2, title: '제2장 마술사의 모자', part: '1부' },
  { chapterNo: 3, title: '제3장 중세', part: '2부' },
  { chapterNo: 4, title: '제4장 칸트', part: '3부' },
];

test('percentOf는 공용 함수를 그대로 쓴다', () => {
  assert.equal(percentOf(15, 35), 43);
  assert.equal(percentOf(0, 5), 0);
});

test('chapterLabel은 제목을 돌려주고 null·범위 밖이면 null', () => {
  assert.equal(chapterLabel(chapters, 2), '제2장 마술사의 모자');
  assert.equal(chapterLabel(chapters, null), null);
  assert.equal(chapterLabel(chapters, 0), null);
  assert.equal(chapterLabel(chapters, 99), null);
});

test('groupByPart는 연속된 같은 묶음끼리 묶는다', () => {
  const groups = groupByPart(chapters);
  assert.deepEqual(groups.map((g) => [g.part, g.chapters.map((c) => c.chapterNo)]), [
    ['1부', [1, 2]],
    ['2부', [3]],
    ['3부', [4]],
  ]);
  const flat = groupByPart([
    { chapterNo: 1, title: '제1장 서론', part: null },
    { chapterNo: 2, title: '제2장 적용', part: null },
  ]);
  assert.deepEqual(flat.map((g) => [g.part, g.chapters.length]), [[null, 2]]);
  assert.deepEqual(groupByPart([]), []);
});

test('parseChapterText: ## 줄은 묶음, 빈 줄 무시', () => {
  assert.deepEqual(parseChapterText('## 1부\n제1장 에덴동산\n\n  제2장 마술사의 모자 \n## 2부\n제15장 중세'), [
    { title: '제1장 에덴동산', part: '1부' },
    { title: '제2장 마술사의 모자', part: '1부' },
    { title: '제15장 중세', part: '2부' },
  ]);
  assert.deepEqual(parseChapterText('제1장 서론\r\n제2장 적용\r\n'), [
    { title: '제1장 서론', part: null },
    { title: '제2장 적용', part: null },
  ]);
  assert.deepEqual(parseChapterText('   \n\n'), []);
});

test('묶음 없는 목차와 왕복 변환', () => {
  const plain = parseChapterText('제1장 서론\n제2장 적용');
  assert.deepEqual(plain, [
    { title: '제1장 서론', part: null },
    { title: '제2장 적용', part: null },
  ]);
  assert.deepEqual(parseChapterText(chaptersToText(plain)), plain);

  const grouped = [
    { title: 'x', part: '1부' },
    { title: 'y', part: '1부' },
    { title: 'z', part: '2부' },
  ];
  assert.deepEqual(parseChapterText(chaptersToText(grouped)), grouped);

  const mixed = [
    { title: 'a', part: '1부' },
    { title: 'b', part: null },
  ];
  assert.deepEqual(parseChapterText(chaptersToText(mixed)), mixed);
  assert.equal(chaptersToText(grouped), '## 1부\nx\ny\n## 2부\nz');
});

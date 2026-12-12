const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

/** 화면에 보이는 한 글자(grapheme) 기준 글자 수. 서버의 글자 수 제한과 같은 기준이다(이모지 가족 = 1자). */
export function countGraphemes(value: string): number {
  if (segmenter === null) return Array.from(value).length;
  let count = 0;
  for (const _part of segmenter.segment(value)) count += 1;
  return count;
}

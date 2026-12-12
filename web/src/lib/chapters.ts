import type { Chapter } from '../../../shared/api-types.ts';

export { percentOf } from '../../../shared/progress.ts';

/** 장 번호의 표준 목차 제목. 번호가 없거나 목차에 없으면 null. */
export function chapterLabel(chapters: Chapter[], chapterNo: number | null): string | null {
  if (chapterNo === null) return null;
  return chapters.find((chapter) => chapter.chapterNo === chapterNo)?.title ?? null;
}

/** 연속된 같은 묶음(1부, 2부…)끼리 묶는다. 묶음이 없으면 하나의 그룹(part null). */
export function groupByPart(chapters: Chapter[]): { part: string | null; chapters: Chapter[] }[] {
  const groups: { part: string | null; chapters: Chapter[] }[] = [];
  for (const chapter of chapters) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.part === chapter.part) last.chapters.push(chapter);
    else groups.push({ part: chapter.part, chapters: [chapter] });
  }
  return groups;
}

/**
 * 운영 화면의 목차 입력(한 줄에 한 장)을 장 목록으로 바꾼다. `## 1부` 줄은 이후 장들의 묶음 이름이고,
 * `##`만 있는 줄은 묶음을 끝낸다. 빈 줄은 무시한다.
 */
export function parseChapterText(text: string): { title: string; part: string | null }[] {
  const chapters: { title: string; part: string | null }[] = [];
  let part: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '') continue;
    if (line.startsWith('##')) {
      const name = line.slice(2).trim();
      part = name === '' ? null : name;
      continue;
    }
    chapters.push({ title: line, part });
  }
  return chapters;
}

/** `parseChapterText`의 반대 방향. 묶음이 바뀔 때마다 `## 이름` 줄을 넣는다. */
export function chaptersToText(chapters: { title: string; part: string | null }[]): string {
  const lines: string[] = [];
  let part: string | null = null;
  for (const chapter of chapters) {
    if (chapter.part !== part) {
      part = chapter.part;
      lines.push(part === null ? '##' : `## ${part}`);
    }
    lines.push(chapter.title);
  }
  return lines.join('\n');
}

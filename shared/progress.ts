/** 표준 목차 기준 진행률(%). `total`이 0 이하면 0. */
export function percentOf(chapterNo: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((chapterNo / total) * 100);
}

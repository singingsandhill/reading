const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** UTC ISO 시각을 한국 시간 'YYYY-MM-DD HH:mm'으로. */
export function formatKst(iso: string): string {
  return new Date(new Date(iso).getTime() + KST_OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ');
}

/** '방금 전', 'N분 전', 'N시간 전', 'N일 전', 일주일이 지나면 한국 날짜. 미래 시각은 '방금 전'. */
export function timeAgo(iso: string, now: Date): string {
  const seconds = Math.floor((now.getTime() - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return '방금 전';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분 전`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}시간 전`;
  if (seconds < 7 * 86_400) return `${Math.floor(seconds / 86_400)}일 전`;
  return formatKst(iso).slice(0, 10);
}

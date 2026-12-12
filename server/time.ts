export type Clock = () => Date;

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function toIso(date: Date): string {
  return date.toISOString();
}

/** 한국 표준시 기준 'YYYY-MM-DD'. 한국은 서머타임이 없어 +9시간으로 충분하다. */
export function kstDate(date: Date): string {
  return new Date(date.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

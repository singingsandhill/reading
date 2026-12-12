/**
 * 책마다 다른 책등 색(디자인 시스템 토큰 이름). 책 ID로 정해져 같은 책은 어디서나 같은 색이다.
 * clay는 한 화면에 하나만 쓰는 강조색이라 여기서는 뺀다.
 */
export const SPINE_TONES = ['forest', 'gold', 'sage', 'ink'] as const;

export type SpineTone = (typeof SPINE_TONES)[number];

export function spineFor(bookId: number): SpineTone {
  const index = Number.isInteger(bookId) ? (((bookId - 1) % SPINE_TONES.length) + SPINE_TONES.length) % SPINE_TONES.length : 0;
  return SPINE_TONES[index] ?? SPINE_TONES[0];
}

/** 책마다 다른 형광펜 색(노랑·분홍·민트·하늘). 책 ID로 정해져 같은 책은 어디서나 같은 색이다. */
export const MARKERS = ['#FFE14D', '#FF9FC1', '#8EE3C8', '#9AD7FF'] as const;

export function markerFor(bookId: number): string {
  const index = Number.isInteger(bookId) ? (((bookId - 1) % MARKERS.length) + MARKERS.length) % MARKERS.length : 0;
  return MARKERS[index] ?? MARKERS[0];
}

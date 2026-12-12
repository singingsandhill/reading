import type { CSSProperties } from 'react';

/** `.marker`·`.progress-fill`이 쓰는 책별 형광펜 색(CSS 변수 --marker)을 요소에 넘긴다. */
export function markerStyle(color: string): CSSProperties {
  return { '--marker': color } as CSSProperties;
}

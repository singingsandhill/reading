import type { ReactNode } from 'react';

/**
 * 선 아이콘(디자인 시스템: 1.5px 선, 네모난 끝, 채움 없음, 이모지 없음). 선 스타일은 CSS의 .icon에 있다.
 * 글자 옆에 두는 장식이라 스크린 리더에는 숨긴다.
 */
function Icon({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`icon ${className}`.trim()}>
      {children}
    </svg>
  );
}

export function BookIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M3 5h7l2 2v12l-2-2H3z" />
      <path d="M21 5h-7l-2 2v12l2-2h7z" />
    </Icon>
  );
}

export function CheckIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M4 12.5l5 5L20 6.5" />
    </Icon>
  );
}

export function ChevronIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M5 9l7 7 7-7" />
    </Icon>
  );
}

export function HeartIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.7 3.6 4.5 6.9 4.5c2 0 3.6 1.1 5.1 3 1.5-1.9 3.1-3 5.1-3 3.3 0 5.3 3.2 4.1 6.6-1.7 4.8-9.2 9.4-9.2 9.4z" />
    </Icon>
  );
}

/** 맨 위에 고정한 글: 책갈피 리본 모양. */
export function BookmarkIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M6 3h12v18l-6-4-6 4z" />
    </Icon>
  );
}

export function PlayIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M8 5l11 7-11 7z" />
    </Icon>
  );
}

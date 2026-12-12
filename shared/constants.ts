/** 서버·웹이 함께 쓰는 상수. DOM/Node 타입에 의존하지 않는다. */

export const LIMITS = {
  nickname: { min: 1, max: 20 },
  email: { max: 254 },
  quoteText: { min: 1, max: 1000 },
  quotePage: { max: 20 },
  quoteThought: { max: 300 },
  pageNote: { max: 50 },
  threadTitle: { min: 1, max: 100 },
  threadBody: { min: 1, max: 3000 },
  commentBody: { min: 1, max: 1000 },
  bookTitle: { min: 1, max: 100 },
  bookAuthor: { min: 1, max: 100 },
  meetingText: { max: 200 },
  meetingPlace: { max: 200 },
  url: { max: 500 },
  chapterTitle: { min: 1, max: 100 },
  chapterPart: { max: 30 },
  chapterCount: { max: 200 },
  adminKey: { max: 200 },
} as const;

export const THREAD_TAGS = ['discussion', 'question', 'stuck'] as const;
export type ThreadTag = (typeof THREAD_TAGS)[number];

export const THREAD_TAG_LABELS: Record<ThreadTag, string> = {
  discussion: '#책토론',
  question: '#질문·발제',
  stuck: '#읽다막힌부분',
};

/** 토론 목록에서 보여 주는 본문 발췌 길이(글자 수). */
export const EXCERPT_LENGTH = 120;

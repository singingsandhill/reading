/** 서버·웹이 함께 쓰는 요청/응답 타입. 이름을 바꾸면 양쪽을 같이 고친다. */
import type { ThreadTag } from './constants.ts';

export type Role = 'member' | 'admin';

export interface ApiErrorBody {
  error: { code: string; message: string };
}

/** 본인에게만 돌려주는 사용자 정보(이메일 포함). 다른 사용자에게는 절대 쓰지 않는다. */
export interface MeUser {
  id: number;
  email: string;
  nickname: string | null;
  role: Role;
}
export interface AuthState {
  user: MeUser | null;
  needsNickname: boolean;
}

export interface Chapter {
  chapterNo: number;
  title: string;
  part: string | null;
}

export interface BookSummary {
  id: number;
  title: string;
  author: string;
  meetingText: string;
  meetingDate: string | null;
  meetingPlace: string;
  sortOrder: number;
  chapterCount: number;
  participantCount: number;
  quoteCount: number;
  threadCount: number;
  myChapterNo: number | null;
  myPercent: number | null;
}
export interface BooksResponse {
  books: BookSummary[];
  nextMeetingBookId: number | null;
  signupFormUrl: string;
}

export interface MyProgress {
  chapterNo: number;
  pageNote: string | null;
  updatedAt: string;
}
export interface BookDetail extends Omit<BookSummary, 'myChapterNo' | 'myPercent'> {
  yes24Url: string | null;
  youtubeUrl: string | null;
  /** 서사 반전이 있는 책: 작성자가 글에 "스포일러 포함"을 표시할 수 있다(표시한 글만 접힌다). */
  spoilerGuard: boolean;
  chapters: Chapter[];
  myProgress: MyProgress | null;
}

export interface ProgressEntry {
  nickname: string;
  chapterNo: number;
  chapterTitle: string | null;
  percent: number;
  pageNote: string | null;
  updatedAt: string;
  isMe: boolean;
}

export interface LikeState {
  likeCount: number;
  likedByMe: boolean;
}
export interface QuoteItem extends LikeState {
  id: number;
  nickname: string;
  isStaff: boolean;
  isMine: boolean;
  chapterNo: number | null;
  page: string | null;
  text: string;
  thought: string | null;
  /** 작성자가 "스포일러 포함"을 골랐다. 이 글만 접힌 채로 보인다. */
  hasSpoiler: boolean;
  createdAt: string;
}
export interface Page<T> {
  items: T[];
  nextBefore: number | null;
}

export interface ThreadListItem extends LikeState {
  id: number;
  nickname: string;
  isStaff: boolean;
  isMine: boolean;
  tag: ThreadTag;
  title: string;
  excerpt: string;
  chapterNo: number | null;
  /** 작성자가 "스포일러 포함"을 골랐다. */
  hasSpoiler: boolean;
  isPinned: boolean;
  createdAt: string;
  commentCount: number;
}
export interface CommentItem {
  id: number;
  nickname: string;
  isStaff: boolean;
  isMine: boolean;
  body: string;
  createdAt: string;
}
export interface ThreadDetail extends Omit<ThreadListItem, 'excerpt'> {
  bookId: number;
  body: string;
  comments: CommentItem[];
}

export interface NewQuote {
  text: string;
  chapterNo?: number | null;
  page?: string | null;
  thought?: string | null;
  hasSpoiler?: boolean;
}
export interface NewThread {
  tag: ThreadTag;
  title: string;
  body: string;
  chapterNo?: number | null;
  hasSpoiler?: boolean;
}

export interface ActivityBook {
  book: { id: number; title: string; chapters: Chapter[] };
  progress: ProgressEntry | null;
  quotes: QuoteItem[];
  threads: ThreadListItem[];
  comments: { id: number; threadId: number; threadTitle: string; body: string; createdAt: string }[];
}
export interface ActivityResponse {
  books: ActivityBook[];
}

export interface AdminMember {
  id: number;
  email: string;
  nickname: string | null;
  role: Role;
  createdAt: string;
  lastLoginAt: string | null;
  isEnvAdmin: boolean;
}
export interface PendingAdmin {
  id: number;
  email: string;
  createdAt: string;
  isEnvAdmin: boolean;
}
export interface AdminMembersResponse {
  members: AdminMember[];
  pendingAdmins: PendingAdmin[];
}

export interface AdminBookInput {
  title: string;
  author: string;
  meetingText: string;
  meetingDate: string | null;
  meetingPlace: string;
  yes24Url: string | null;
  youtubeUrl: string | null;
  sortOrder: number;
  spoilerGuard: boolean;
  chapters: { title: string; part: string | null }[];
}

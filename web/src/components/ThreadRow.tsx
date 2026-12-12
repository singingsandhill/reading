import { Link } from 'react-router-dom';
import type { BookDetail, ThreadListItem } from '../../../shared/api-types.ts';
import { THREAD_TAG_LABELS } from '../../../shared/constants.ts';
import { chapterLabel } from '../lib/chapters.ts';
import { timeAgo } from '../lib/format.ts';
import { isAhead, shouldFold } from '../lib/spoiler.ts';
import { ChapterBadge } from './ChapterBadge.tsx';
import { SpoilerShield } from './SpoilerShield.tsx';
import { AuthorName } from './StaffMark.tsx';

export function PinBadge() {
  return (
    <span className="inline-flex items-center gap-1 font-bold text-ink">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
        <path d="M14 3l7 7-2 1-3-1-4 4 .5 4.5-1.5 1.5-3.5-3.5L3 21l-.5-.5 4.5-4.5L3.5 12.5 5 11l4.5.5 4-4L13 4.5z" />
      </svg>
      고정
    </span>
  );
}

/** 토론 한 줄: 태그·"몇 장 기준" 배지·제목·본문 발췌와 작성자·댓글·좋아요 수. 고정 글은 강조되고, 작성자가 스포일러를 표시한 글만 접힌다. */
export function ThreadRow({
  thread,
  book,
  myChapterNo,
}: {
  thread: ThreadListItem;
  book: BookDetail;
  myChapterNo: number;
}) {
  const label = chapterLabel(book.chapters, thread.chapterNo);
  return (
    <li
      data-testid="thread-row"
      className={`border-t border-grid-line py-6 ${thread.isPinned ? '-mx-3 bg-grid-wash px-3' : ''}`}
    >
      <p className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        {thread.isPinned && <PinBadge />}
        <span className="font-bold text-grid-deep">{THREAD_TAG_LABELS[thread.tag]}</span>
      </p>
      <ChapterBadge label={label} ahead={isAhead(thread.chapterNo, myChapterNo)} spoiler={thread.hasSpoiler} />
      <SpoilerShield active={shouldFold(thread, myChapterNo)} storageKey={`thread-${thread.id}`} chapterLabel={label}>
        <Link to={`/books/${book.id}/threads/${thread.id}`} className="mt-1 block rounded-control">
          <h3 className="font-serif text-xl font-bold leading-snug">{thread.title}</h3>
          {thread.excerpt !== '' && <p className="mt-1 text-ink-soft">{thread.excerpt}</p>}
        </Link>
      </SpoilerShield>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
        <AuthorName nickname={thread.nickname} isStaff={thread.isStaff} />
        <span>{timeAgo(thread.createdAt, new Date())}</span>
        <span>댓글 {thread.commentCount}개</span>
        <span>좋아요 {thread.likeCount}</span>
      </p>
    </li>
  );
}

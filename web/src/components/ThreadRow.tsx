import { Link } from 'react-router-dom';
import type { BookDetail, ThreadListItem } from '../../../shared/api-types.ts';
import { THREAD_TAG_LABELS } from '../../../shared/constants.ts';
import { chapterLabel } from '../lib/chapters.ts';
import { timeAgo } from '../lib/format.ts';
import { isAhead, shouldFold } from '../lib/spoiler.ts';
import { ChapterBadge } from './ChapterBadge.tsx';
import { BookmarkIcon } from './Icon.tsx';
import { SpoilerShield } from './SpoilerShield.tsx';
import { AuthorName } from './StaffMark.tsx';

/** 맨 위에 고정한 글 표시: 책갈피 리본 선 아이콘과 글자. */
export function PinBadge() {
  return (
    <span className="inline-flex items-center gap-space-2 font-medium text-ink">
      <BookmarkIcon />
      고정
    </span>
  );
}

/** 토론 한 장: 태그·"몇 장 기준" 배지·제목·본문 발췌와 작성자·댓글·좋아요 수. 고정 글은 sage 바탕이고, 작성자가 스포일러를 표시한 글만 접힌다. */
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
    <li data-testid="thread-row" className={`card ${thread.isPinned ? 'bg-sage' : ''}`}>
      <p className="mb-space-2 flex flex-wrap items-center gap-x-space-4 gap-y-space-2">
        {thread.isPinned && <PinBadge />}
        <span className="tag tag-outline">{THREAD_TAG_LABELS[thread.tag]}</span>
      </p>
      <ChapterBadge label={label} ahead={isAhead(thread.chapterNo, myChapterNo)} spoiler={thread.hasSpoiler} />
      <SpoilerShield active={shouldFold(thread, myChapterNo)} storageKey={`thread-${thread.id}`} chapterLabel={label}>
        <Link to={`/books/${book.id}/threads/${thread.id}`} className="group mt-space-2 block rounded-sm">
          <h3 className="heading group-hover:underline">{thread.title}</h3>
          {thread.excerpt !== '' && <p className={`mt-space-2 ${thread.isPinned ? 'text-ink' : 'text-ink-muted'}`}>{thread.excerpt}</p>}
        </Link>
      </SpoilerShield>
      <p className={`caption mt-space-4 flex flex-wrap items-center gap-x-space-4 ${thread.isPinned ? 'text-ink' : 'text-ink-muted'}`}>
        <AuthorName nickname={thread.nickname} isStaff={thread.isStaff} />
        <span>{timeAgo(thread.createdAt, new Date())}</span>
        <span>댓글 {thread.commentCount}개</span>
        <span>좋아요 {thread.likeCount}</span>
      </p>
    </li>
  );
}

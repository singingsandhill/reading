import type { BookDetail, QuoteItem } from '../../../shared/api-types.ts';
import { api, messageOf } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { chapterLabel } from '../lib/chapters.ts';
import { timeAgo } from '../lib/format.ts';
import { markerFor } from '../lib/markers.ts';
import { isAhead, shouldFold } from '../lib/spoiler.ts';
import { ChapterBadge } from './ChapterBadge.tsx';
import { ConfirmDelete } from './ConfirmDelete.tsx';
import { LikeButton } from './LikeButton.tsx';
import { markerStyle } from './marker.ts';
import { SpoilerShield } from './SpoilerShield.tsx';
import { AuthorName } from './StaffMark.tsx';
import { useToast } from './Toast.tsx';

/**
 * 인상 깊은 문장 한 개: 맨 위에 "몇 장 기준" 배지, 책 색 형광펜 밑줄이 그어진 인용, 한 줄 생각, 작성자·쪽수, 좋아요.
 * 기본은 모두 펼쳐 두고, 작성자가 스포일러를 표시한 문장만 (아직 그 장을 안 읽었으면) 접는다.
 */
export function QuoteCard({
  quote,
  book,
  myChapterNo,
  onDeleted,
}: {
  quote: QuoteItem;
  book: BookDetail;
  myChapterNo: number;
  onDeleted: (id: number) => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const label = chapterLabel(book.chapters, quote.chapterNo);
  const canDelete = quote.isMine || user?.role === 'admin';

  async function remove() {
    try {
      await api(`/quotes/${quote.id}`, { method: 'DELETE' });
      onDeleted(quote.id);
      toast('문장을 지웠어요');
    } catch (error) {
      toast(messageOf(error));
    }
  }

  return (
    <li data-testid="quote-card" className="border-t border-grid-line py-6">
      <ChapterBadge label={label} ahead={isAhead(quote.chapterNo, myChapterNo)} spoiler={quote.hasSpoiler} />
      <SpoilerShield active={shouldFold(quote, myChapterNo)} storageKey={`quote-${quote.id}`} chapterLabel={label}>
        <blockquote className="mt-2 font-serif text-xl leading-loose">
          <span className="marker whitespace-pre-wrap" style={markerStyle(markerFor(book.id))}>
            {quote.text}
          </span>
        </blockquote>
        {quote.thought !== null && <p className="mt-3 whitespace-pre-wrap">{quote.thought}</p>}
      </SpoilerShield>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
        <AuthorName nickname={quote.nickname} isStaff={quote.isStaff} />
        {quote.page !== null && <span>쪽수 {quote.page}</span>}
        <span>{timeAgo(quote.createdAt, new Date())}</span>
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <LikeButton kind="quote" id={quote.id} likeCount={quote.likeCount} likedByMe={quote.likedByMe} />
        {canDelete && <ConfirmDelete onConfirm={remove} />}
      </div>
    </li>
  );
}

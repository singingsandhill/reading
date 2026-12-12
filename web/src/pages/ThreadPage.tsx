import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { BookDetail, CommentItem, ThreadDetail } from '../../../shared/api-types.ts';
import { LIMITS, THREAD_TAG_LABELS } from '../../../shared/constants.ts';
import { api, messageOf } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { ChapterBadge } from '../components/ChapterBadge.tsx';
import { ConfirmDelete } from '../components/ConfirmDelete.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { LikeButton } from '../components/LikeButton.tsx';
import { SpoilerShield } from '../components/SpoilerShield.tsx';
import { AuthorName } from '../components/StaffMark.tsx';
import { PinBadge } from '../components/ThreadRow.tsx';
import { useToast } from '../components/Toast.tsx';
import { usePageTitle, useResource } from '../hooks.ts';
import { chapterLabel } from '../lib/chapters.ts';
import { formatKst, timeAgo } from '../lib/format.ts';
import { isAhead, shouldFold } from '../lib/spoiler.ts';
import { countGraphemes } from '../lib/text.ts';

function Meta({ nickname, isStaff, createdAt }: { nickname: string; isStaff: boolean; createdAt: string }) {
  return (
    <>
      <AuthorName nickname={nickname} isStaff={isStaff} />
      <time dateTime={createdAt} title={formatKst(createdAt)}>
        {timeAgo(createdAt, new Date())}
      </time>
    </>
  );
}

function CommentForm({ threadId, onPosted }: { threadId: number; onPosted: () => void }) {
  const { requireLogin } = useAuth();
  const toast = useToast();
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const length = countGraphemes(body.trim());
  const valid = length >= LIMITS.commentBody.min && length <= LIMITS.commentBody.max;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || !valid) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (!(await requireLogin())) return; // 입력한 내용은 그대로 남는다
      await api(`/threads/${threadId}/comments`, { method: 'POST', body: { body } });
      setBody('');
      toast('댓글을 남겼어요');
      onPosted();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label="댓글 남기기" className="mt-6 grid gap-3">
      <label className="grid gap-1.5 font-semibold">
        댓글
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={3}
          placeholder="동의·반론, 책 속 근거, 떠오른 질문 무엇이든 좋아요"
          className="rounded-control border-[1.5px] border-ink-soft bg-white px-3 py-2 font-normal"
        />
        <span className={`text-sm font-normal ${length > LIMITS.commentBody.max ? 'text-danger' : 'text-ink-soft'}`}>
          {length}/{LIMITS.commentBody.max}
        </span>
      </label>
      {error !== null && (
        <p role="alert" className="font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <button type="submit" disabled={busy || !valid} className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep disabled:opacity-60">
          {busy ? '남기는 중…' : '댓글 남기기'}
        </button>
      </div>
    </form>
  );
}

function Comment({ comment, onDeleted }: { comment: CommentItem; onDeleted: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const canDelete = comment.isMine || user?.role === 'admin';

  async function remove() {
    try {
      await api(`/comments/${comment.id}`, { method: 'DELETE' });
      toast('댓글을 지웠어요');
      onDeleted();
    } catch (error) {
      toast(messageOf(error));
    }
  }

  return (
    <li data-testid="comment" className="border-t border-grid-line py-5">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
        <Meta nickname={comment.nickname} isStaff={comment.isStaff} createdAt={comment.createdAt} />
      </p>
      <p className="mt-2 whitespace-pre-wrap">{comment.body}</p>
      {canDelete && (
        <div className="mt-1">
          <ConfirmDelete onConfirm={remove} />
        </div>
      )}
    </li>
  );
}

export function ThreadPage() {
  const { bookId, threadId } = useParams();
  const { version, user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const thread = useResource((signal) => api<ThreadDetail>(`/threads/${threadId}`, { signal }), [threadId, version]);
  const book = useResource((signal) => api<BookDetail>(`/books/${bookId}`, { signal }), [bookId, version]);
  usePageTitle(thread.data?.title ?? null);

  const backLink = (
    <p className="mb-4">
      <Link to={`/books/${bookId}?tab=threads`} className="inline-flex min-h-12 items-center font-semibold text-grid-deep underline underline-offset-4">
        책으로 돌아가기
      </Link>
    </p>
  );

  const missing = thread.error?.status === 404 || (thread.data !== undefined && String(thread.data.bookId) !== bookId);
  if (missing) {
    return (
      <>
        {backLink}
        <EmptyState title="토론을 찾을 수 없어요" hint="지워졌거나 주소가 맞지 않아요." />
      </>
    );
  }
  if (thread.error !== null && thread.data === undefined) return <ErrorNotice error={thread.error} onRetry={thread.reload} />;
  if (thread.data === undefined) {
    return (
      <p role="status" className="py-10 text-ink-soft">
        토론을 불러오는 중…
      </p>
    );
  }

  const t = thread.data;
  const myChapterNo = book.data?.myProgress?.chapterNo ?? 0;
  const label = book.data === undefined ? null : chapterLabel(book.data.chapters, t.chapterNo);
  const isAdmin = user?.role === 'admin';
  const canDelete = t.isMine || isAdmin;

  async function togglePin() {
    try {
      await api(`/threads/${t.id}/pin`, { method: 'PATCH', body: { pinned: !t.isPinned } });
      toast(t.isPinned ? '고정을 풀었어요' : '맨 위에 고정했어요');
      thread.reload();
    } catch (error) {
      toast(messageOf(error));
    }
  }

  async function removeThread() {
    try {
      await api(`/threads/${t.id}`, { method: 'DELETE' });
      toast('토론을 지웠어요');
      navigate(`/books/${bookId}?tab=threads`);
    } catch (error) {
      toast(messageOf(error));
    }
  }

  return (
    <>
      {backLink}
      {/* 작성자가 스포일러를 표시한 글만 접는다(목록에서 이미 펼쳤다면 그대로 펼친 상태). 댓글은 따로 가리지 않는다. */}
      <SpoilerShield active={shouldFold(t, myChapterNo)} storageKey={`thread-${t.id}`} chapterLabel={label}>
        <article aria-labelledby="thread-title">
          <header>
            <p className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              {t.isPinned && <PinBadge />}
              <span className="font-bold text-grid-deep">{THREAD_TAG_LABELS[t.tag]}</span>
            </p>
            <ChapterBadge label={label} ahead={isAhead(t.chapterNo, myChapterNo)} spoiler={t.hasSpoiler} />
            <h1 id="thread-title" className="mt-2 font-serif text-3xl font-bold leading-snug">
              {t.title}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
              <Meta nickname={t.nickname} isStaff={t.isStaff} createdAt={t.createdAt} />
            </p>
          </header>
          <div className="mt-6 whitespace-pre-wrap text-lg leading-relaxed">{t.body}</div>
          <div className="mt-4 flex flex-wrap items-center gap-1">
            <LikeButton kind="thread" id={t.id} likeCount={t.likeCount} likedByMe={t.likedByMe} />
            {isAdmin && (
              <button type="button" onClick={() => void togglePin()} className="inline-flex min-h-12 items-center rounded-control px-3 font-semibold text-grid-deep hover:bg-grid-wash">
                {t.isPinned ? '고정 해제' : '상단 고정'}
              </button>
            )}
            {canDelete && <ConfirmDelete label="토론 삭제" onConfirm={removeThread} />}
          </div>
        </article>

        <section aria-labelledby="comments-title" className="mt-10 border-t border-grid-line pt-6">
          <h2 id="comments-title" className="font-serif text-xl font-bold">
            댓글 {t.comments.length}개
          </h2>
          {t.comments.length === 0 ? (
            <p className="mt-3 text-ink-soft">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>
          ) : (
            <ul className="mt-2">
              {t.comments.map((comment) => (
                <Comment key={comment.id} comment={comment} onDeleted={thread.reload} />
              ))}
            </ul>
          )}
          <CommentForm threadId={t.id} onPosted={thread.reload} />
        </section>
      </SpoilerShield>
    </>
  );
}

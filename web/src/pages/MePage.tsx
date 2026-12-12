import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { ActivityBook, ActivityResponse } from '../../../shared/api-types.ts';
import { THREAD_TAG_LABELS } from '../../../shared/constants.ts';
import { api, messageOf } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Field, inputClass } from '../components/Field.tsx';
import { markerStyle } from '../components/marker.ts';
import { ProgressBar } from '../components/ProgressBar.tsx';
import { useToast } from '../components/Toast.tsx';
import { usePageTitle, useResource } from '../hooks.ts';
import { chapterLabel } from '../lib/chapters.ts';
import { timeAgo } from '../lib/format.ts';
import { markerFor } from '../lib/markers.ts';
import { countGraphemes } from '../lib/text.ts';
import { LIMITS } from '../../../shared/constants.ts';

function ProfileSection() {
  const { user, saveNickname, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user === null) return null;

  const length = countGraphemes(nickname.trim());
  const changed = nickname.trim() !== (user.nickname ?? '');
  const valid = length >= LIMITS.nickname.min && length <= LIMITS.nickname.max;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !valid || !changed) return;
    setBusy(true);
    setError(null);
    try {
      await saveNickname(nickname);
      toast('별칭을 저장했어요');
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await logout();
      navigate('/');
    } catch (caught) {
      toast(messageOf(caught));
    }
  }

  return (
    <section aria-labelledby="profile-title" className="grid gap-8 lg:grid-cols-2 lg:gap-14">
      <div>
        <h2 id="profile-title" className="font-serif text-2xl font-bold">
          별칭
        </h2>
        <form onSubmit={submit} noValidate className="mt-4 grid gap-3">
          <Field label="별칭" hint={`모임에서 이 이름으로 보여요. ${LIMITS.nickname.min}~${LIMITS.nickname.max}자 (${length}/${LIMITS.nickname.max})`}>
            <input type="text" value={nickname} onChange={(event) => setNickname(event.target.value)} className={inputClass} autoComplete="nickname" />
          </Field>
          {error !== null && (
            <p role="alert" className="font-semibold text-danger">
              {error}
            </p>
          )}
          <div>
            <button type="submit" disabled={busy || !valid || !changed} className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep disabled:opacity-60">
              {busy ? '저장하는 중…' : '별칭 저장'}
            </button>
          </div>
        </form>
      </div>
      <div>
        <h2 className="font-serif text-2xl font-bold">가입 이메일</h2>
        <p className="mt-4 break-all text-lg font-semibold" data-testid="my-email">
          {user.email}
        </p>
        <p className="mt-1 text-ink-soft">다른 회원에게는 보이지 않아요. 바꿀 수 없어요.</p>
        <button type="button" onClick={() => void signOut()} className="mt-6 min-h-12 rounded-control border-[1.5px] border-ink-soft px-6 font-semibold hover:bg-grid-wash">
          로그아웃
        </button>
      </div>
    </section>
  );
}

function BookActivitySection({ activity }: { activity: ActivityBook }) {
  const color = markerFor(activity.book.id);
  const { progress } = activity;
  const { chapters } = activity.book;
  return (
    <section aria-labelledby={`book-activity-${activity.book.id}`} className="mt-6" data-testid="activity-book">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id={`book-activity-${activity.book.id}`} className="font-serif text-2xl font-bold">
          <span className="marker" style={markerStyle(color)}>
            {activity.book.title}
          </span>
        </h2>
        <Link to={`/books/${activity.book.id}`} className="inline-flex min-h-12 items-center font-semibold text-grid-deep underline underline-offset-4">
          이 책 화면으로
        </Link>
      </div>

      <div className="mt-3 max-w-md">
        {progress === null ? (
          <p className="text-ink-soft">아직 진도를 남기지 않았어요.</p>
        ) : (
          <>
            <p className="flex justify-between font-semibold">
              <span>{progress.chapterTitle ?? '아직 시작 전'}</span>
              <span>{progress.percent}%</span>
            </p>
            <ProgressBar percent={progress.percent} color={color} label={`${activity.book.title} 내 진도`} />
            {progress.pageNote !== null && <p className="mt-1 text-ink-soft">쪽수 메모: {progress.pageNote}</p>}
          </>
        )}
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <div>
          <h3 className="font-serif text-xl font-bold">내가 저장한 문장 {activity.quotes.length}개</h3>
          {activity.quotes.length === 0 ? (
            <p className="mt-2 text-ink-soft">
              아직 없어요.{' '}
              <Link to={`/books/${activity.book.id}`} className="font-semibold text-grid-deep underline underline-offset-4">
                밑줄 친 문장 남기러 가기
              </Link>
            </p>
          ) : (
            <ul className="mt-2">
              {activity.quotes.map((quote) => (
                <li key={quote.id} data-testid="activity-quote" className="border-t border-grid-line py-4">
                  {chapterLabel(chapters, quote.chapterNo) !== null && (
                    <p className="text-sm font-semibold text-grid-deep">
                      {chapterLabel(chapters, quote.chapterNo)}
                      {quote.page !== null && ` · ${quote.page}쪽`}
                    </p>
                  )}
                  <p className="mt-1 whitespace-pre-wrap font-serif text-lg leading-relaxed">
                    <span className="marker" style={markerStyle(color)}>
                      {quote.text}
                    </span>
                  </p>
                  {quote.thought !== null && <p className="mt-2 whitespace-pre-wrap">{quote.thought}</p>}
                  <p className="mt-1 text-sm text-ink-soft">
                    {timeAgo(quote.createdAt, new Date())} · 좋아요 {quote.likeCount}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="font-serif text-xl font-bold">내가 남긴 질문·토론 {activity.threads.length}개</h3>
          {activity.threads.length === 0 ? (
            <p className="mt-2 text-ink-soft">
              아직 없어요.{' '}
              <Link to={`/books/${activity.book.id}?tab=threads`} className="font-semibold text-grid-deep underline underline-offset-4">
                모임에서 꺼낼 질문 적으러 가기
              </Link>
            </p>
          ) : (
            <ul className="mt-2">
              {activity.threads.map((thread) => (
                <li key={thread.id} data-testid="activity-thread" className="border-t border-grid-line py-4">
                  <p className="text-sm font-semibold text-grid-deep">
                    {THREAD_TAG_LABELS[thread.tag]}
                    {chapterLabel(chapters, thread.chapterNo) !== null && ` · ${chapterLabel(chapters, thread.chapterNo)}`}
                  </p>
                  <Link to={`/books/${activity.book.id}/threads/${thread.id}`} className="mt-1 block font-serif text-lg font-bold leading-snug underline-offset-4 hover:underline">
                    {thread.title}
                  </Link>
                  {thread.excerpt !== '' && <p className="mt-1 text-ink-soft">{thread.excerpt}</p>}
                  <p className="mt-1 text-sm text-ink-soft">
                    댓글 {thread.commentCount}개 · {timeAgo(thread.createdAt, new Date())}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <details className="mt-6 border-t border-grid-line pt-3">
            <summary className="flex min-h-12 cursor-pointer items-center font-bold">남긴 댓글 {activity.comments.length}개</summary>
            {activity.comments.length === 0 ? (
              <p className="mt-2 text-ink-soft">아직 없어요.</p>
            ) : (
              <ul className="mt-2 grid gap-3">
                {activity.comments.map((comment) => (
                  <li key={comment.id} data-testid="activity-comment">
                    <p className="whitespace-pre-wrap">{comment.body}</p>
                    <p className="text-sm text-ink-soft">
                      <Link to={`/books/${activity.book.id}/threads/${comment.threadId}`} className="font-semibold text-grid-deep underline underline-offset-4">
                        {comment.threadTitle}
                      </Link>{' '}
                      {timeAgo(comment.createdAt, new Date())}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </details>
        </div>
      </div>
    </section>
  );
}

/** 책 고르기: 기록이 있는 책을 기본으로 고르고, 고른 책은 주소(`?book=`)에 남겨 새로고침해도 유지한다. */
function pickDefaultBook(books: ActivityBook[]): number | null {
  const withNotes = books.find((book) => book.quotes.length > 0 || book.threads.length > 0);
  return (withNotes ?? books[0])?.book.id ?? null;
}

export function MePage() {
  const { user, version, requireLogin } = useAuth();
  const [params, setParams] = useSearchParams();
  usePageTitle('내 기록');
  const activity = useResource(
    (signal) => (user === null ? Promise.resolve(undefined) : api<ActivityResponse>('/users/me/activity', { signal })),
    [user?.id, version],
  );

  if (user === null) {
    return (
      <EmptyState title="로그인하면 내 기록을 볼 수 있어요" hint="이메일만 입력하면 바로 시작돼요.">
        <button type="button" onClick={() => void requireLogin()} className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep">
          로그인
        </button>
      </EmptyState>
    );
  }

  const books = activity.data?.books ?? [];
  const requested = Number(params.get('book'));
  const selectedId = books.some((book) => book.book.id === requested) ? requested : pickDefaultBook(books);
  const selected = books.find((book) => book.book.id === selectedId);

  return (
    <>
      <h1 className="font-serif text-3xl font-bold sm:text-4xl">내 기록</h1>
      <p className="mt-1 text-ink-soft">모임에서 바로 꺼내 볼 수 있게, 내가 저장한 문장과 질문을 책별로 모았어요.</p>
      {activity.error !== null && <ErrorNotice error={activity.error} onRetry={activity.reload} />}
      {activity.data === undefined && activity.error === null && (
        <p role="status" className="py-8 text-ink-soft">
          내 기록을 불러오는 중…
        </p>
      )}

      {books.length > 1 && (
        <div role="tablist" aria-label="책 고르기" className="mt-5 flex flex-wrap gap-2">
          {books.map((book) => {
            const active = book.book.id === selectedId;
            return (
              <button
                key={book.book.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setParams({ book: String(book.book.id) }, { replace: true })}
                className={`min-h-12 rounded-control border-[1.5px] px-4 font-semibold ${active ? 'border-ink bg-ink text-paper' : 'border-ink-soft hover:bg-grid-wash'}`}
              >
                {book.book.title}
                <span className={`ml-2 text-sm font-normal ${active ? 'text-paper/80' : 'text-ink-soft'}`}>
                  문장 {book.quotes.length} · 질문 {book.threads.length}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {selected !== undefined && <BookActivitySection key={selected.book.id} activity={selected} />}

      <div className="mt-14 border-t border-grid-line pt-8">
        <ProfileSection />
      </div>
    </>
  );
}

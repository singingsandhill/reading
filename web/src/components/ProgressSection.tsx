import { useRef, useState } from 'react';
import type { BookDetail, ProgressEntry } from '../../../shared/api-types.ts';
import { LIMITS } from '../../../shared/constants.ts';
import { api, messageOf } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { useResource } from '../hooks.ts';
import { chapterLabel, percentOf } from '../lib/chapters.ts';
import { ChapterPicker } from './ChapterPicker.tsx';
import { EmptyState } from './EmptyState.tsx';
import { ErrorNotice } from './ErrorNotice.tsx';
import { MemberProgress } from './MemberProgress.tsx';
import { ProgressBar } from './ProgressBar.tsx';
import { useToast } from './Toast.tsx';

/**
 * 도서 상세 2단: 내 진도와 멤버 현황.
 * 목차(『소피의 세계』는 35장)를 늘 펼쳐 두면 모바일에서 토론까지 화면 서너 개를 넘겨야 해서, 평소에는 "지금 읽는 곳"과
 * "다음 장도 읽었어요"(한 번 누르면 저장) 버튼만 보이고, 목차는 "목차에서 고르기"로 펼친다.
 */
export function ProgressSection({ book, onChanged }: { book: BookDetail; onChanged: () => void }) {
  const { version, requireLogin, user } = useAuth();
  const toast = useToast();
  const entries = useResource((signal) => api<{ entries: ProgressEntry[] }>(`/books/${book.id}/progress`, { signal }), [book.id, version]);
  const [pageNote, setPageNote] = useState(book.myProgress?.pageNote ?? '');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // 상태(busy)는 다음 렌더 뒤에야 바뀌므로, 빠른 더블 클릭을 막으려면 동기로 바뀌는 ref가 필요하다.
  const inFlight = useRef(false);
  const [error, setError] = useState<unknown>(null);
  const myChapterNo = book.myProgress?.chapterNo ?? 0;
  const total = book.chapters.length;
  const current = chapterLabel(book.chapters, myChapterNo);
  const next = myChapterNo < total ? book.chapters.find((chapter) => chapter.chapterNo === myChapterNo + 1) ?? null : null;

  async function save(chapterNo: number, note: string | null) {
    if (inFlight.current) return; // 더블 클릭으로 두 번 보내지 않는다(로그인 창도 한 번만 연다)
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (!(await requireLogin())) return;
      await api(`/books/${book.id}/progress`, { method: 'PUT', body: { chapterNo, pageNote: note } });
      toast(chapterNo === 0 ? '진도를 처음으로 되돌렸어요' : `${chapterLabel(book.chapters, chapterNo) ?? '진도'}까지 저장했어요`);
      setPickerOpen(false);
      onChanged();
      entries.reload();
    } catch (caught) {
      setError(caught);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const noteValue = () => {
    const note = pageNote.trim();
    return note === '' ? null : note;
  };

  return (
    <section id="progress" aria-labelledby="progress-title" className="mt-space-8 scroll-mt-40 border-t border-hairline pt-space-8">
      <h2 id="progress-title" className="title">
        읽기 진도
      </h2>
      <div className="mt-space-6 grid gap-space-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div>
          {total === 0 ? (
            <EmptyState title="아직 목차가 없어요" hint="운영진이 목차를 등록하면 진도를 체크할 수 있어요." />
          ) : (
            <>
              <div data-testid="my-progress" className="card">
                <p className="flex items-baseline justify-between gap-space-4">
                  <span className="text-ink-muted">{user === null ? '내 진도 (로그인하면 저장돼요)' : '지금 읽는 곳'}</span>
                  <span className="font-medium">{percentOf(myChapterNo, total)}%</span>
                </p>
                <p className="heading mt-space-2">{current ?? '아직 시작 전'}</p>
                <div className="mt-space-2">
                  <ProgressBar percent={percentOf(myChapterNo, total)} label="내 진도" />
                </div>
                {book.myProgress?.pageNote !== null && book.myProgress?.pageNote !== undefined && (
                  <p className="caption mt-space-2 text-ink-muted">쪽수 메모: {book.myProgress.pageNote}</p>
                )}
                <div className="mt-space-4 flex flex-wrap gap-space-2">
                  {next !== null && (
                    <button
                      type="button"
                      data-testid="progress-next"
                      disabled={busy}
                      onClick={() => {
                        setPageNote('');
                        void save(next.chapterNo, null);
                      }}
                      className="btn btn-primary text-left"
                    >
                      {myChapterNo === 0 ? `${next.title} 읽었어요` : `다음 장도 읽었어요 · ${next.title}`}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-expanded={pickerOpen}
                    aria-controls="chapter-picker"
                    onClick={() => setPickerOpen((open) => !open)}
                    className="btn btn-secondary"
                  >
                    {pickerOpen ? '목차 접기' : '목차에서 고르기'}
                  </button>
                </div>
              </div>

              {pickerOpen && (
                <div id="chapter-picker" className="mt-space-4">
                  <p className="mb-space-4 text-ink-muted">읽은 곳의 장을 누르면 바로 저장돼요. 판본마다 쪽수가 달라서 목차로 체크해요.</p>
                  <label className="mb-space-4 grid max-w-xs gap-space-2">
                    <span className="label">쪽수 메모(선택)</span>
                    <input
                      type="text"
                      value={pageNote}
                      onChange={(event) => setPageNote(event.target.value)}
                      maxLength={LIMITS.pageNote.max}
                      placeholder="예: 123쪽까지"
                      className="input"
                    />
                  </label>
                  <ChapterPicker chapters={book.chapters} value={myChapterNo} onPick={(no) => void save(no, noteValue())} busy={busy} />
                </div>
              )}
              {error !== null && (
                <p role="alert" className="mt-space-4 font-medium text-clay">
                  {messageOf(error)}
                </p>
              )}
            </>
          )}
        </div>

        <div>
          <h3 className="heading mb-space-4">멤버 현황{entries.data !== undefined && ` (${entries.data.entries.length}명)`}</h3>
          {entries.error !== null && <ErrorNotice error={entries.error} onRetry={entries.reload} />}
          {entries.data !== undefined && <MemberProgress entries={entries.data.entries} />}
        </div>
      </div>
    </section>
  );
}

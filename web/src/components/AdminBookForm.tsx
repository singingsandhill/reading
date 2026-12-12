import { useRef, useState, type FormEvent } from 'react';
import type { AdminBookInput, BookDetail } from '../../../shared/api-types.ts';
import { api, messageOf } from '../api.ts';
import { chaptersToText, parseChapterText } from '../lib/chapters.ts';
import { Field, inputClass } from './Field.tsx';
import { useToast } from './Toast.tsx';

/** 도서 등록·수정(운영진). 표준 목차는 한 줄에 한 장, `## 1부`처럼 쓰면 그 아래 장들이 한 묶음이다. */
export function AdminBookForm({
  book,
  onSaved,
  onCancel,
}: {
  book?: BookDetail;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState(book?.title ?? '');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [meetingText, setMeetingText] = useState(book?.meetingText ?? '');
  const [meetingDate, setMeetingDate] = useState(book?.meetingDate ?? '');
  const [meetingPlace, setMeetingPlace] = useState(book?.meetingPlace ?? '');
  const [yes24Url, setYes24Url] = useState(book?.yes24Url ?? '');
  const [youtubeUrl, setYoutubeUrl] = useState(book?.youtubeUrl ?? '');
  const [spoilerGuard, setSpoilerGuard] = useState(book?.spoilerGuard ?? false);
  const [sortOrder, setSortOrder] = useState(book === undefined ? '' : String(book.sortOrder));
  const [chapterText, setChapterText] = useState(book === undefined ? '' : chaptersToText(book.chapters));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const chapters = parseChapterText(chapterText);
  const shrinking = book !== undefined && chapters.length < book.chapters.length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    if (title.trim() === '' || author.trim() === '') {
      setError('책 제목과 저자를 입력해 주세요.');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const input: Partial<AdminBookInput> = {
      title,
      author,
      meetingText,
      meetingDate: meetingDate === '' ? null : meetingDate,
      meetingPlace,
      yes24Url: yes24Url.trim() === '' ? null : yes24Url.trim(),
      youtubeUrl: youtubeUrl.trim() === '' ? null : youtubeUrl.trim(),
      spoilerGuard,
      chapters,
    };
    if (sortOrder.trim() !== '') input.sortOrder = Number(sortOrder);
    try {
      if (book === undefined) await api('/admin/books', { method: 'POST', body: input });
      else await api(`/admin/books/${book.id}`, { method: 'PUT', body: input });
      toast('책 정보를 저장했어요');
      onSaved();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label={book === undefined ? '새 책 등록' : '책 정보 수정'} className="grid gap-5 rounded-control border-[1.5px] border-ink-soft bg-white p-5">
      <h3 className="font-serif text-xl font-bold">{book === undefined ? '새 책 등록' : `${book.title} 수정`}</h3>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="책 제목">
          <input type="text" value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
        </Field>
        <Field label="저자 (역자·출판사)">
          <input type="text" value={author} onChange={(event) => setAuthor(event.target.value)} className={inputClass} />
        </Field>
        <Field label="모임 일시 (화면에 보이는 문구)" hint="예: 2027-01-16(토) 10:00 ~ 12:00">
          <input type="text" value={meetingText} onChange={(event) => setMeetingText(event.target.value)} className={inputClass} />
        </Field>
        <Field label="모임 날짜 (선택)" hint="홈의 '다음 모임'을 고르는 데 써요. 모임 당일까지 다음 모임으로 보여요.">
          <input type="date" value={meetingDate} onChange={(event) => setMeetingDate(event.target.value)} className={inputClass} />
        </Field>
        <Field label="모임 장소">
          <input type="text" value={meetingPlace} onChange={(event) => setMeetingPlace(event.target.value)} className={inputClass} />
        </Field>
        <Field label="정렬 순서" hint="작을수록 앞에 나와요. 비워 두면 맨 뒤에 붙어요.">
          <input type="number" min={0} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className={inputClass} />
        </Field>
        <Field label="Yes24 링크 (선택)">
          <input type="url" value={yes24Url} onChange={(event) => setYes24Url(event.target.value)} placeholder="https://www.yes24.com/…" className={inputClass} />
        </Field>
        <Field label="유튜브 링크 (선택)">
          <input type="url" value={youtubeUrl} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://youtu.be/…" className={inputClass} />
        </Field>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-control border-[1.5px] border-grid-line px-3 py-2.5">
        <input type="checkbox" checked={spoilerGuard} onChange={(event) => setSpoilerGuard(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-grid)]" />
        <span>
          <span className="font-semibold">스포일러 표시 허용</span>
          <span className="block text-sm text-ink-soft">
            반전·결말이 있는 책(예: 소설)만 켜 주세요. 켜면 글쓴이가 "스포일러 포함"을 고를 수 있고, 그 글만 아직 그 장을 안 읽은 사람에게 접혀 보여요. 철학 고전·발제 위주라면 꺼 두는 게 대화 흐름에 좋아요.
          </span>
        </span>
      </label>

      <Field label="표준 목차" hint="한 줄에 한 장씩 적어요. `## 1부`처럼 쓰면 그 아래 장들이 한 묶음이 돼요. 판본마다 쪽수가 달라서 진도를 이 목차로 체크해요.">
        <textarea
          value={chapterText}
          onChange={(event) => setChapterText(event.target.value)}
          rows={10}
          spellCheck={false}
          className="rounded-control border-[1.5px] border-ink-soft bg-white px-3 py-2 font-normal leading-relaxed"
        />
      </Field>
      <p className="-mt-2 text-ink-soft" data-testid="chapter-count">
        장 {chapters.length}개
      </p>
      {shrinking && (
        <p role="note" className="rounded-control border-[1.5px] border-danger px-4 py-3 font-semibold text-danger">
          장 수를 줄이면 그보다 뒤의 진도는 마지막 장으로 맞춰지고, 문장·토론에 붙은 장 표시는 지워져요. 가능하면 제목만 고치거나 뒤에 장을 추가하세요.
        </p>
      )}

      {error !== null && (
        <p role="alert" className="font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onCancel} className="min-h-12 rounded-control border-[1.5px] border-ink-soft px-5 font-semibold">
          취소
        </button>
        <button type="submit" disabled={busy} className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep disabled:opacity-60">
          {busy ? '저장하는 중…' : '저장'}
        </button>
      </div>
    </form>
  );
}

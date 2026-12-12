import { useRef, useState, type FormEvent } from 'react';
import type { BookDetail, ThreadListItem } from '../../../shared/api-types.ts';
import { LIMITS, THREAD_TAGS, THREAD_TAG_LABELS, type ThreadTag } from '../../../shared/constants.ts';
import { api, messageOf } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { countGraphemes } from '../lib/text.ts';
import { ChapterSelect } from './ChapterSelect.tsx';
import { ComposerPrompt, SpoilerCheckbox } from './ComposerPrompt.tsx';
import { useToast } from './Toast.tsx';

/** 책 토론 작성: 태그(세 가지만)·제목·내용·관련 장(선택). 해당 책에 귀속된다. 열기 전에 로그인·별칭을 확인한다. */
export function ThreadComposer({
  book,
  myChapterNo,
  onCreated,
}: {
  book: BookDetail;
  myChapterNo: number;
  onCreated: (thread: ThreadListItem) => void;
}) {
  const { requireLogin } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [tag, setTag] = useState<ThreadTag>('question');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [chapterNo, setChapterNo] = useState('');
  const [hasSpoiler, setHasSpoiler] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const titleLength = countGraphemes(title.trim());
  const bodyLength = countGraphemes(body.trim());
  const valid =
    titleLength >= LIMITS.threadTitle.min &&
    titleLength <= LIMITS.threadTitle.max &&
    bodyLength >= LIMITS.threadBody.min &&
    bodyLength <= LIMITS.threadBody.max;

  async function openForm() {
    if (!(await requireLogin())) return;
    setChapterNo(myChapterNo > 0 ? String(myChapterNo) : '');
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || !valid) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const created = await api<ThreadListItem>(`/books/${book.id}/threads`, {
        method: 'POST',
        body: { tag, title, body, chapterNo: chapterNo === '' ? null : Number(chapterNo), hasSpoiler: book.spoilerGuard && hasSpoiler },
      });
      onCreated(created);
      toast('토론을 올렸어요');
      setTitle('');
      setBody('');
      setHasSpoiler(false);
      setOpen(false);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!open) {
    return <ComposerPrompt prompt="이 장에서 함께 이야기하고 싶은 질문은?" action="질문 올리기" onOpen={() => void openForm()} />;
  }

  return (
    <form onSubmit={submit} noValidate aria-label="토론 올리기" className="grid gap-4 rounded-control border-[1.5px] border-ink-soft bg-white p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 font-semibold">
          태그
          <select
            value={tag}
            onChange={(event) => setTag(event.target.value as ThreadTag)}
            className="min-h-12 rounded-control border-[1.5px] border-ink-soft bg-paper px-3 font-normal"
          >
            {THREAD_TAGS.map((value) => (
              <option key={value} value={value}>
                {THREAD_TAG_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <ChapterSelect chapters={book.chapters} value={chapterNo} onChange={setChapterNo} label="관련 장 (선택)" />
      </div>
      <label className="grid gap-1.5 font-semibold">
        제목
        <input
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
          placeholder="이 장에서 함께 이야기하고 싶은 질문은?"
          className="min-h-12 rounded-control border-[1.5px] border-ink-soft bg-paper px-3 font-normal"
        />
        <span className={`text-sm font-normal ${titleLength > LIMITS.threadTitle.max ? 'text-danger' : 'text-ink-soft'}`}>
          {titleLength}/{LIMITS.threadTitle.max}
        </span>
      </label>
      <label className="grid gap-1.5 font-semibold">
        내용
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={6}
          placeholder="그렇게 생각한 이유나 책 속 근거를 한두 줄 적어 주세요"
          className="rounded-control border-[1.5px] border-ink-soft bg-paper px-3 py-2 font-normal"
        />
        <span className={`text-sm font-normal ${bodyLength > LIMITS.threadBody.max ? 'text-danger' : 'text-ink-soft'}`}>
          {bodyLength}/{LIMITS.threadBody.max}
        </span>
      </label>
      {book.spoilerGuard && <SpoilerCheckbox checked={hasSpoiler} onChange={setHasSpoiler} />}
      {error !== null && (
        <p role="alert" className="font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={() => setOpen(false)} className="min-h-12 rounded-control border-[1.5px] border-ink-soft px-5 font-semibold">
          취소
        </button>
        <button type="submit" disabled={busy || !valid} className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep disabled:opacity-60">
          {busy ? '올리는 중…' : '토론 올리기'}
        </button>
      </div>
    </form>
  );
}

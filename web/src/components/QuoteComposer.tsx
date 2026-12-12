import { useRef, useState, type FormEvent } from 'react';
import type { BookDetail, QuoteItem } from '../../../shared/api-types.ts';
import { LIMITS } from '../../../shared/constants.ts';
import { api, messageOf } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { countGraphemes } from '../lib/text.ts';
import { ChapterSelect } from './ChapterSelect.tsx';
import { ComposerPrompt, SpoilerCheckbox } from './ComposerPrompt.tsx';
import { useToast } from './Toast.tsx';

/**
 * 문장 작성. 평소에는 "문장 남기기" 버튼만 보이고, 누르면(로그인·별칭이 없으면 먼저 그 창이 뜬다) 폼이 열린다.
 * 장은 지금 읽는 곳으로 미리 골라 둔다. 보내는 동안 버튼이 잠겨 두 번 저장되지 않는다.
 */
export function QuoteComposer({
  book,
  myChapterNo,
  onCreated,
}: {
  book: BookDetail;
  myChapterNo: number;
  onCreated: (quote: QuoteItem) => void;
}) {
  const { requireLogin } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [chapterNo, setChapterNo] = useState('');
  const [page, setPage] = useState('');
  const [thought, setThought] = useState('');
  const [hasSpoiler, setHasSpoiler] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const length = countGraphemes(text.trim());
  const { min, max } = LIMITS.quoteText;
  const valid = length >= min && length <= max && countGraphemes(thought.trim()) <= LIMITS.quoteThought.max;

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
      const created = await api<QuoteItem>(`/books/${book.id}/quotes`, {
        method: 'POST',
        body: { text, chapterNo: chapterNo === '' ? null : Number(chapterNo), page, thought, hasSpoiler: book.spoilerGuard && hasSpoiler },
      });
      onCreated(created);
      toast('문장을 남겼어요');
      setText('');
      setPage('');
      setThought('');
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
    return <ComposerPrompt prompt="밑줄 친 문장을 적어보세요" action="문장 남기기" onOpen={() => void openForm()} />;
  }

  return (
    <form onSubmit={submit} noValidate aria-label="문장 남기기" className="grid gap-4 rounded-control border-[1.5px] border-ink-soft bg-white p-5">
      <label className="grid gap-1.5 font-semibold">
        인상 깊은 문장
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={4}
          placeholder="밑줄 친 문장을 적어보세요 (책에 있는 그대로)"
          autoFocus
          className="rounded-control border-[1.5px] border-ink-soft bg-paper px-3 py-2 font-serif text-lg font-normal leading-relaxed"
        />
        <span className={`text-sm font-normal ${length > max ? 'text-danger' : 'text-ink-soft'}`}>
          {length}/{max}
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChapterSelect chapters={book.chapters} value={chapterNo} onChange={setChapterNo} label="어느 장인가요? (선택)" />
        <label className="grid gap-1.5 font-semibold">
          쪽수 (선택)
          <input
            type="text"
            value={page}
            onChange={(event) => setPage(event.target.value)}
            placeholder="예: 123 또는 123~125"
            className="min-h-12 rounded-control border-[1.5px] border-ink-soft bg-paper px-3 font-normal"
          />
        </label>
      </div>
      <label className="grid gap-1.5 font-semibold">
        한 줄 생각 (선택)
        <input
          type="text"
          value={thought}
          onChange={(event) => setThought(event.target.value)}
          placeholder="왜 밑줄을 그었나요? 모임에서 꺼낼 한마디"
          className="min-h-12 rounded-control border-[1.5px] border-ink-soft bg-paper px-3 font-normal"
        />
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
          {busy ? '남기는 중…' : '문장 남기기'}
        </button>
      </div>
    </form>
  );
}

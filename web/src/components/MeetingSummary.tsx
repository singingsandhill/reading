import { Link } from 'react-router-dom';
import type { BookSummary } from '../../../shared/api-types.ts';
import { safeHttpUrl } from '../lib/url.ts';

/**
 * 홈 상단 요약 카드: 다음 모임(일정·장소)과 이번 시즌 책들의 일정, 로그인했다면 책마다 내 진도.
 * 첫 화면에서 "무엇을, 언제·어디서, 나는 어디까지"를 스크롤 없이 보이게 하는 것이 목적이다. 모임 문구는 운영진이 쓴 그대로.
 */
export function MeetingSummary({
  books,
  nextBookId,
  signupFormUrl,
}: {
  books: BookSummary[];
  nextBookId: number | null;
  signupFormUrl: string;
}) {
  const signupUrl = safeHttpUrl(signupFormUrl);
  const next = books.find((book) => book.id === nextBookId) ?? null;
  return (
    <section aria-labelledby="meeting-title" className="card self-start">
      <h2 id="meeting-title" className="heading">
        다음 모임
      </h2>
      {next === null ? (
        <p className="mt-space-2 text-ink-muted">예정된 모임이 없어요. 새 일정이 정해지면 이곳에 보여요.</p>
      ) : (
        <div className="mt-space-2" data-testid="next-meeting">
          <p className="font-medium">
            <span className="mark">『{next.title}』</span>
          </p>
          <p className="font-medium">{next.meetingText}</p>
          <p className="text-ink-muted">{next.meetingPlace}</p>
        </div>
      )}

      {books.length > 0 && (
        <ul aria-label="이번 시즌 책" className="mt-space-4 grid gap-space-2" data-testid="season-books">
          {books.map((book) => (
            <li key={book.id}>
              <Link to={`/books/${book.id}`} className="-mx-space-2 flex min-h-12 items-center justify-between gap-space-2 rounded-sm px-space-2 hover:bg-sage">
                <span className="min-w-0">
                  <span className="font-medium">『{book.title}』</span>
                  {book.meetingDate !== null && <span className="caption ml-space-2 text-ink-muted">{shortDate(book.meetingDate)} 모임</span>}
                </span>
                <span className="label shrink-0 text-forest">{book.myPercent === null ? '열기' : `내 진도 ${book.myPercent}%`}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {signupUrl !== null && (
        <a href={signupUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-space-4">
          1월 모임 신청하기<span className="sr-only">, 새 창에서 열려요</span>
        </a>
      )}
    </section>
  );
}

/** `2027-02-13` → `2/13`. 형식이 다르면 그대로. */
function shortDate(value: string): string {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return value;
  return `${Number(match[1])}/${Number(match[2])}`;
}

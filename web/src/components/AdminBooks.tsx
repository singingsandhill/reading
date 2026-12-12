import { useState } from 'react';
import type { BookDetail, BooksResponse } from '../../../shared/api-types.ts';
import { api, messageOf } from '../api.ts';
import { useResource } from '../hooks.ts';
import { AdminBookForm } from './AdminBookForm.tsx';
import { ErrorNotice } from './ErrorNotice.tsx';
import { useToast } from './Toast.tsx';

/** 운영 화면 `도서` 탭: 등록된 책 목록과 등록·수정. */
export function AdminBooks() {
  const books = useResource((signal) => api<BooksResponse>('/books', { signal }), []);
  const toast = useToast();
  const [editing, setEditing] = useState<{ book?: BookDetail } | null>(null);

  async function startEdit(id: number) {
    try {
      setEditing({ book: await api<BookDetail>(`/books/${id}`) });
    } catch (error) {
      toast(messageOf(error));
    }
  }

  if (editing !== null) {
    return (
      <AdminBookForm
        key={editing.book?.id ?? 'new'}
        book={editing.book}
        onCancel={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          books.reload();
        }}
      />
    );
  }

  return (
    <div>
      <button type="button" onClick={() => setEditing({})} className="min-h-12 rounded-control bg-grid px-6 font-bold text-white hover:bg-grid-deep">
        새 책 등록
      </button>
      {books.error !== null && <ErrorNotice error={books.error} onRetry={books.reload} />}
      <ul className="mt-6">
        {books.data?.books.map((book) => (
          <li key={book.id} data-testid="admin-book" className="flex flex-wrap items-center justify-between gap-4 border-t border-grid-line py-5">
            <div>
              <p className="font-serif text-xl font-bold">{book.title}</p>
              <p className="text-ink-soft">{book.author}</p>
              <p className="text-ink-soft">
                {book.meetingText} (장 {book.chapterCount}개, 정렬 {book.sortOrder})
              </p>
            </div>
            <button type="button" onClick={() => void startEdit(book.id)} className="min-h-12 rounded-control border-[1.5px] border-grid px-5 font-bold text-grid-deep hover:bg-grid-wash">
              {book.title} 수정
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

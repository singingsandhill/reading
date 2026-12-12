import { useState } from 'react';
import type { BookDetail, ThreadListItem } from '../../../shared/api-types.ts';
import type { ThreadTag } from '../../../shared/constants.ts';
import { useAuth } from '../auth.tsx';
import { usePagedList } from '../hooks.ts';
import { EmptyState } from './EmptyState.tsx';
import { ErrorNotice } from './ErrorNotice.tsx';
import { MineToggle, useMineFilter } from './MineToggle.tsx';
import { TagFilter } from './TagFilter.tsx';
import { ThreadComposer } from './ThreadComposer.tsx';
import { ThreadRow } from './ThreadRow.tsx';

/** `책 토론` 탭: 태그 거르기 + 토론 작성 + 목록(고정 글이 맨 위, 더 보기). */
export function ThreadsPanel({ book, myChapterNo }: { book: BookDetail; myChapterNo: number }) {
  const { version } = useAuth();
  const [tag, setTag] = useState<ThreadTag | ''>('');
  const [mine, setMine] = useMineFilter();
  const query = new URLSearchParams();
  if (tag !== '') query.set('tag', tag);
  if (mine) query.set('mine', '1');
  const search = query.toString();
  const list = usePagedList<ThreadListItem>(`/books/${book.id}/threads${search === '' ? '' : `?${search}`}`, [version]);

  return (
    <div>
      <div className="grid gap-4">
        <ThreadComposer
          book={book}
          myChapterNo={myChapterNo}
          onCreated={(thread) => {
            // 새 글은 고정 글 바로 아래에 들어간다(서버 정렬과 같다). 현재 거르기에 맞지 않으면 처음부터 다시 불러온다.
            if (tag === '' || tag === thread.tag) list.insertAt(list.items.filter((item) => item.isPinned).length, thread);
            else list.reload();
          }}
        />
        <MineToggle mine={mine} onChange={setMine} mineLabel="내 질문·토론만" />
        <TagFilter value={tag} onChange={setTag} />
      </div>
      {list.error !== null && <ErrorNotice error={list.error} onRetry={list.reload} />}
      {list.items.length === 0 && list.error === null && !list.loading ? (
        <div className="mt-6">
          {mine ? (
            <EmptyState title="이 책에 올린 내 질문이 아직 없어요" hint="모임에서 꺼내고 싶은 질문을 미리 적어 두면 여기서 바로 찾을 수 있어요." />
          ) : (
            <EmptyState title="아직 토론이 없어요" hint="읽다가 걸린 한 문장, 떠오른 질문 하나면 충분해요." />
          )}
        </div>
      ) : (
        <ul className="mt-6">
          {list.items.map((thread) => (
            <ThreadRow key={thread.id} thread={thread} book={book} myChapterNo={myChapterNo} />
          ))}
        </ul>
      )}
      {list.moreError !== null && <ErrorNotice error={list.moreError} onRetry={() => void list.loadMore()} />}
      {list.hasMore && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => void list.loadMore()}
            disabled={list.moreLoading}
            className="min-h-12 rounded-control border-[1.5px] border-ink-soft px-6 font-semibold disabled:opacity-60"
          >
            {list.moreLoading ? '불러오는 중…' : '더 보기'}
          </button>
        </div>
      )}
    </div>
  );
}

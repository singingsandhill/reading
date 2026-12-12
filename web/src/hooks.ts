import { useEffect, useState } from 'react';
import { api, ApiClientError } from './api.ts';

export interface Resource<T> {
  data: T | undefined;
  error: ApiClientError | null;
  /** 처음 불러오는 중이거나 다시 불러오는 중. 다시 불러오는 동안에도 이전 데이터(data)는 남아 있다. */
  loading: boolean;
  reload: () => void;
}

/**
 * 데이터를 불러오는 훅. `deps`가 바뀌거나 `reload()`를 부르면 다시 불러오고, 이전 요청은 취소한다(늦게 온 응답이 덮어쓰지 않는다).
 */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]): Resource<T> {
  const [state, setState] = useState<{ data: T | undefined; error: ApiClientError | null; loading: boolean }>({
    data: undefined,
    error: null,
    loading: true,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: true, error: null }));
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, error: null, loading: false });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const clientError =
          error instanceof ApiClientError ? error : new ApiClientError(0, 'unknown', '문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.');
        setState((previous) => ({ ...previous, error: clientError, loading: false }));
      });
    return () => controller.abort();
    // 불러오는 함수는 deps에 담긴 값으로 만들어지므로 deps만 추적한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { ...state, reload: () => setTick((value) => value + 1) };
}

/** 탭 제목을 화면에 맞게 바꾼다(null이면 기본 제목). 화면을 떠나면 기본 제목으로 돌아간다. */
export function usePageTitle(title: string | null): void {
  useEffect(() => {
    document.title = title === null || title === '' ? '훕라 리딩클럽' : `${title} - 훕라 리딩클럽`;
    return () => {
      document.title = '훕라 리딩클럽';
    };
  }, [title]);
}

export interface PagedList<T> {
  items: T[];
  loading: boolean;
  error: ApiClientError | null;
  hasMore: boolean;
  moreLoading: boolean;
  moreError: ApiClientError | null;
  /** 다음(더 오래된) 페이지를 이어 붙인다. */
  loadMore: () => Promise<void>;
  /** 처음부터 다시 불러온다. */
  reload: () => void;
  /** 방금 만든 항목을 맨 앞에 바로 보여 준다(새 문장). */
  prepend: (item: T) => void;
  /** 방금 만든 항목을 `index` 위치에 끼운다(고정 글 아래에 새 토론을 넣을 때). */
  insertAt: (index: number, item: T) => void;
  remove: (id: number) => void;
  replace: (item: T) => void;
}

/**
 * `{ items, nextBefore }` 형태의 목록을 커서(`before`)로 이어 붙여 보여 주는 훅. `path`나 `deps`가 바뀌면 처음부터 다시 불러온다.
 */
export function usePagedList<T extends { id: number }>(path: string, deps: readonly unknown[]): PagedList<T> {
  const first = useResource((signal) => api<{ items: T[]; nextBefore: number | null }>(path, { signal }), [path, ...deps]);
  const [items, setItems] = useState<T[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreError, setMoreError] = useState<ApiClientError | null>(null);

  useEffect(() => {
    if (first.data === undefined) return;
    setItems(first.data.items);
    setNextBefore(first.data.nextBefore);
    setMoreError(null);
  }, [first.data]);

  const loadMore = async () => {
    if (nextBefore === null || moreLoading) return;
    setMoreLoading(true);
    setMoreError(null);
    try {
      const joiner = path.includes('?') ? '&' : '?';
      const page = await api<{ items: T[]; nextBefore: number | null }>(`${path}${joiner}before=${nextBefore}`);
      setItems((previous) => [...previous, ...page.items.filter((item) => !previous.some((known) => known.id === item.id))]);
      setNextBefore(page.nextBefore);
    } catch (error) {
      setMoreError(error instanceof ApiClientError ? error : new ApiClientError(0, 'unknown', '문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.'));
    } finally {
      setMoreLoading(false);
    }
  };

  return {
    items,
    loading: first.loading,
    error: first.error,
    hasMore: nextBefore !== null,
    moreLoading,
    moreError,
    loadMore,
    reload: first.reload,
    prepend: (item) => setItems((previous) => [item, ...previous.filter((known) => known.id !== item.id)]),
    insertAt: (index, item) =>
      setItems((previous) => {
        const rest = previous.filter((known) => known.id !== item.id);
        rest.splice(index, 0, item);
        return rest;
      }),
    remove: (id) => setItems((previous) => previous.filter((item) => item.id !== id)),
    replace: (item) => setItems((previous) => previous.map((known) => (known.id === item.id ? item : known))),
  };
}

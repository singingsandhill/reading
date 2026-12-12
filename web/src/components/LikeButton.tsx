import { useEffect, useRef, useState } from 'react';
import type { LikeState } from '../../../shared/api-types.ts';
import { api, messageOf } from '../api.ts';
import { useAuth } from '../auth.tsx';
import { HeartIcon } from './Icon.tsx';
import { useToast } from './Toast.tsx';

interface LikeButtonProps {
  kind: 'quote' | 'thread';
  id: number;
  likeCount: number;
  likedByMe: boolean;
}

/** 좋아요 토글. 로그인이 필요하고(없으면 로그인 창), 서버 응답으로 개수를 맞춘다. 빠르게 두 번 눌러도 한 번만 보낸다. */
export function LikeButton({ kind, id, likeCount, likedByMe }: LikeButtonProps) {
  const { requireLogin } = useAuth();
  const toast = useToast();
  const [state, setState] = useState<LikeState>({ likeCount, likedByMe });
  const inFlight = useRef(false);

  useEffect(() => setState({ likeCount, likedByMe }), [likeCount, likedByMe]);

  async function toggle() {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      if (!(await requireLogin())) return;
      const next = await api<LikeState>(`/${kind === 'quote' ? 'quotes' : 'threads'}/${id}/like`, {
        method: state.likedByMe ? 'DELETE' : 'PUT',
      });
      setState(next);
    } catch (error) {
      toast(messageOf(error));
    } finally {
      inFlight.current = false;
    }
  }

  return (
    // 조용한 버튼의 안쪽 여백(space-2)만큼 왼쪽으로 당겨, 아이콘이 카드 본문과 같은 선에서 시작하게 한다(항상 줄의 첫 버튼이다).
    <button type="button" onClick={() => void toggle()} aria-pressed={state.likedByMe} className="btn btn-quiet -ml-space-2 text-ink">
      <HeartIcon className={state.likedByMe ? 'text-forest' : ''} />
      <span>좋아요 {state.likeCount}</span>
    </button>
  );
}

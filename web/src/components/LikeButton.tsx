import { useEffect, useRef, useState } from 'react';
import type { LikeState } from '../../../shared/api-types.ts';
import { api, messageOf } from '../api.ts';
import { useAuth } from '../auth.tsx';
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
    <button
      type="button"
      onClick={() => void toggle()}
      aria-pressed={state.likedByMe}
      className="inline-flex min-h-12 items-center gap-2 rounded-control px-3 font-semibold hover:bg-grid-wash"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill={state.likedByMe ? 'var(--color-marker-pink)' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.7 3.6 4.5 6.9 4.5c2 0 3.6 1.1 5.1 3 1.5-1.9 3.1-3 5.1-3 3.3 0 5.3 3.2 4.1 6.6-1.7 4.8-9.2 9.4-9.2 9.4z" />
      </svg>
      <span>좋아요 {state.likeCount}</span>
    </button>
  );
}

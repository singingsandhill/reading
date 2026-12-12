import type { CSSProperties } from 'react';

/** 형광펜으로 칠한 진행률 바. 수치(%)는 바깥에서 글자로도 보여 준다(색만으로 전달하지 않는다). */
export function ProgressBar({ percent, color, label }: { percent: number; color: string; label: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  const style = { width: `${value}%`, '--marker': color } as CSSProperties;
  return (
    <div
      className="progress-track"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <div className="progress-fill" style={style} />
    </div>
  );
}

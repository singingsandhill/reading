const QUESTION = '너는 누구니?';

/**
 * 선반 위에 선 책등 일곱 권. 디자인 시스템 표지의 모티프를 따랐다: 높이는 제각각, 바닥은 선반 선에 닿고, 사이는 8.
 * 색은 토큰 클래스로만 칠한다. clay는 "한 화면에 하나"인 강조색이라 이 홈 화면에서는 책등 한 권뿐이다.
 */
const SPINES = [
  { x: 8, width: 40, height: 110, fill: 'fill-forest', rules: true },
  { x: 56, width: 28, height: 134, fill: 'fill-gold', rules: false },
  { x: 92, width: 48, height: 96, fill: 'fill-clay', rules: true },
  { x: 148, width: 36, height: 128, fill: 'fill-sage', rules: false },
  { x: 192, width: 44, height: 142, fill: 'fill-ink', rules: true },
  { x: 244, width: 28, height: 100, fill: 'fill-forest', rules: false },
  { x: 280, width: 40, height: 120, fill: 'fill-gold', rules: false },
] as const;

const SHELF_Y = 148;
const SHELF_WIDTH = 328;
/** 책등 위·아래에 두는 가는 라벨 선의 안쪽 여백. */
const RULE_INSET = 16;

/** 장식이라 스크린 리더에는 숨긴다. */
function Shelf() {
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${SHELF_WIDTH} ${SHELF_Y + 4}`} className="mt-space-6 w-full max-w-sm">
      {SPINES.map((spine) => {
        const top = SHELF_Y - spine.height;
        return (
          <g key={spine.x}>
            <rect className={`spine-shape ${spine.fill}`} x={spine.x} y={top} width={spine.width} height={spine.height} />
            {spine.rules && (
              <>
                <line className="stroke-paper" strokeWidth={1} x1={spine.x} x2={spine.x + spine.width} y1={top + RULE_INSET} y2={top + RULE_INSET} />
                <line className="stroke-paper" strokeWidth={1} x1={spine.x} x2={spine.x + spine.width} y1={SHELF_Y - RULE_INSET} y2={SHELF_Y - RULE_INSET} />
              </>
            )}
          </g>
        );
      })}
      <line className="stroke-ink" strokeWidth={1} x1={0} x2={SHELF_WIDTH} y1={SHELF_Y} y2={SHELF_Y} />
    </svg>
  );
}

/**
 * 홈 배너. 『소피의 세계』에서 소피가 받은 첫 질문은 눈에 보이지 않는 페이지 제목(h1, sr-only)으로만 두고,
 * 화면에는 선반 위에 꽂힌 책등만 보인다(움직임 없음).
 * 제목·소개 문구를 화면에 보이게 하려면 h1의 sr-only를 display로 바꾸고 아래 주석을 푼다.
 */
export function Hero() {
  return (
    <section>
      <h1 className="sr-only">{QUESTION}</h1>
      {/* <p className="heading mt-space-4">철학 고전 2권 함께 읽기</p>
      <p className="measure mt-space-2 text-ink-muted">2027년 1월부터 3월까지, 『자유론』과 『소피의 세계』를 한 장씩 같이 읽어요.</p> */}
      <Shelf />
    </section>
  );
}

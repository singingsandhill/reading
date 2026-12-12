const QUESTION = '너는 누구니?';

/**
 * 홈 배너. 『소피의 세계』에서 소피가 받은 첫 질문을 원고지 칸에 한 글자씩 쓰고(띄어쓰기도 한 칸),
 * 그 아래에 형광펜이 한 번 그어진다(움직임은 이것 하나뿐, `prefers-reduced-motion`이면 정지).
 * 칸은 장식이라 스크린 리더에는 숨기고, 같은 문장을 제목(h1)으로 읽어 준다.
 */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="pb-5 pt-1 lg:pb-8 lg:pt-2">
      <h1 id="hero-title" className="sr-only">
        {QUESTION}
      </h1>
      <div className="w-max max-w-full" aria-hidden="true">
        <div className="manuscript">
          {Array.from(QUESTION).map((character, index) => (
            <span key={index} className="manuscript-cell">
              {character === ' ' ? '' : character}
            </span>
          ))}
        </div>
        <span className="hero-swipe" />
      </div>
      <p className="mt-4 font-serif text-xl font-bold sm:text-2xl lg:mt-6">철학 고전 2권 함께 읽기</p>
      <p className="mt-1 text-ink-soft">2027년 1월부터 3월까지, 『자유론』과 『소피의 세계』를 한 장씩 같이 읽어요.</p>
    </section>
  );
}

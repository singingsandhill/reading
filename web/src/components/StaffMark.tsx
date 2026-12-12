/** 작성자 별칭 + 운영진 표시. 별칭이 이미 "운영진"(시드 발제)이면 표시를 한 번만 쓴다. */
export function AuthorName({ nickname, isStaff }: { nickname: string; isStaff: boolean }) {
  return (
    <>
      <span className="font-semibold text-ink">{nickname}</span>
      {isStaff && nickname !== '운영진' && <span className="font-semibold text-grid-deep">운영진</span>}
    </>
  );
}

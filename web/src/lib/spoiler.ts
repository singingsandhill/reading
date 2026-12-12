/**
 * 가벼운 스포일러 처리. 장 번호만으로 가리지 않는다(철학 고전 발제·댓글을 읽을 때마다 가림막을 벗기는 피로가 컸다).
 * 작성자가 "스포일러 포함"을 고른 글만 접고, 그중에서도 내가 이미 그 장까지 읽었다면 바로 펼친다.
 * 장 표시가 없는 스포일러 글은 진도와 상관없이 접는다(어디까지 읽어야 안전한지 알 수 없어서).
 */
export function shouldFold(
  item: { hasSpoiler: boolean; chapterNo: number | null; isMine?: boolean },
  myChapterNo: number,
): boolean {
  if (!item.hasSpoiler || item.isMine === true) return false; // 내가 쓴 글은 접지 않는다
  return item.chapterNo === null || item.chapterNo > myChapterNo;
}

/** 내 진도보다 뒷장에 붙은 글인가(배지에 "아직 안 읽은 장"으로만 알려 준다. 가리지는 않는다). */
export function isAhead(itemChapterNo: number | null, myChapterNo: number): boolean {
  return itemChapterNo !== null && myChapterNo > 0 && itemChapterNo > myChapterNo;
}

const STORAGE_PREFIX = 'rc_spoiler_open_';

/** 한 번 펼친 글은 이 탭에서 계속 펼쳐 둔다(목록에서 펼치고 상세로 들어가도 다시 접히지 않게). */
export function rememberOpened(key: string): void {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, '1');
  } catch {
    // 저장소를 쓸 수 없는 환경이면 기억하지 않는다.
  }
}

export function wasOpened(key: string): boolean {
  try {
    return sessionStorage.getItem(STORAGE_PREFIX + key) === '1';
  } catch {
    return false;
  }
}

// 옥천신문 보관함 (ADR-034): 소통광장의 기사 카드와 내 공간의 보관함이 함께 쓰는 것

/** 내 보관함의 기사 한 줄 (get_my_news_bookmarks). 담을 때의 제목 · 줄거리 · 사진 · 올라온 날을 적어 둔 것이다 */
export type BookmarkItem = { article_id: string; title: string; summary: string | null; image: string | null; published_at: string | null; saved_at: string; bookmarks: number };

/** 로그인하지 않고 보관함을 눌렀을 때 */
export const BOOKMARK_LOGIN_HINT = "카카오로 로그인하면 기사를 보관함에 담을 수 있어요. 내 공간에서 로그인해 주세요.";

const KST_MS = 9 * 3_600_000;

/**
 * 기사가 올라온 날. 올해 기사는 "11월 28일", 다른 해 기사는 "2025년 11월 28일" (보관함에는 오래된 기사도 남는다).
 * 옥천신문이 적은 날짜("2026-11-28 09:10" · "2026-11-28T09:10:00+09:00")의 앞부분을 그대로 읽는다. 모르면 null
 */
export function articleDate(at: string | null | undefined, now: Date = new Date()): string | null {
  const m = at?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const day = `${Number(m[2])}월 ${Number(m[3])}일`;
  const thisYear = new Date(now.getTime() + KST_MS).getUTCFullYear();
  return Number(m[1]) === thisYear ? day : `${m[1]}년 ${day}`;
}

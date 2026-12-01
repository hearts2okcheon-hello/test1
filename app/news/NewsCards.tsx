"use client";

import { useEffect, useRef, useState } from "react";
import { ArticleCard } from "@/components/ArticleCard";
import { useToast } from "@/components/Toast";
import { articleDate, BOOKMARK_LOGIN_HINT } from "@/lib/bookmarks";
import { errorMessage } from "@/lib/errors";
import type { NewsItem } from "@/lib/okinews";
import { createClient } from "@/lib/supabase/client";

/** bookmarks: 이 기사를 보관함에 담은 사람 수 (옥!소리에서 센 숫자) */
export type NewsStat = { article_id: string; bookmarks: number; bookmarked_by_me: boolean };
type Stat = { count: number; on: boolean };

/** 처음에는 이만큼만 보여 주고, "기사 더 보기"를 누를 때마다 이만큼씩 더 보여 준다 */
const PAGE = 10;
// 기사를 보고 돌아와도 "더 보기"로 펼쳐 둔 만큼은 그대로 둔다
let shownCount = PAGE;

function toMap(stats: NewsStat[]): Record<string, Stat> {
  return Object.fromEntries(stats.map((s) => [s.article_id, { count: s.bookmarks ?? 0, on: s.bookmarked_by_me ?? false }]));
}

/**
 * 옥천신문 최근 기사 (ADR-018, ADR-023). 기사마다 카드 한 장(components/ArticleCard).
 * 카드를 누르면 옥천신문 원문이 열린다. 공감·댓글은 두지 않고 보관함만 둔다 (ADR-034):
 * 담은 기사는 며칠 뒤 여기서 사라져도 내 공간의 옥천신문 보관함에 남는다. 담으려면 카카오 로그인이 필요하다.
 * 본 횟수는 세지 않는다 (트래킹은 지금 범위 밖)
 */
export function NewsCards({ news, stats, loaded, days, signedIn }: { news: NewsItem[]; stats: NewsStat[]; loaded: boolean; days: number; signedIn: boolean }) {
  const { node, show } = useToast();
  const [stat, setStat] = useState<Record<string, Stat>>(() => toMap(stats));
  const [count, setCount] = useState(() => shownCount);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => setStat(toMap(stats)), [stats]);

  if (news.length === 0) {
    return (
      <p className="rounded-[22px] border-2 border-dashed border-line px-4 py-3 text-sm text-muted">
        {loaded ? `최근 ${days}일 동안 올라온 기사가 없어요.` : "뉴스를 불러오지 못했어요. 잠시 뒤 다시 봐 주세요."}
      </p>
    );
  }

  const get = (id: string): Stat => stat[id] ?? { count: 0, on: false };

  // 누르는 즉시 바꾸고, 저장은 뒤에서 차례로. 실패하면 되돌린다
  function toggle(n: NewsItem) {
    if (!signedIn) return show(BOOKMARK_LOGIN_HINT, "think");
    const cur = get(n.id);
    const next = { on: !cur.on, count: Math.max(0, cur.count + (cur.on ? -1 : 1)) };
    setStat((m) => ({ ...m, [n.id]: next }));
    if (next.on) show("보관함에 담았어요. 내 공간에서 다시 볼 수 있어요.", "proud");
    queue.current = queue.current.then(async () => {
      try {
        const { error } = await createClient().rpc("toggle_news_bookmark", {
          p_article_id: n.id,
          p_on: next.on,
          p_title: n.title,
          p_summary: n.summary,
          p_image: n.image,
          p_published_at: n.publishedAt,
        });
        if (error) throw error;
      } catch (e) {
        setStat((m) => ({ ...m, [n.id]: cur }));
        show(errorMessage(e), "think");
      }
    });
  }

  function more() {
    shownCount = count + PAGE;
    setCount(shownCount);
  }

  const rest = news.length - count;

  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] items-start gap-3">
        {news.slice(0, count).map((n) => {
          const s = get(n.id);
          return <ArticleCard key={n.id} articleId={n.id} title={n.title} summary={n.summary} image={n.image} date={articleDate(n.publishedAt)} saved={s.on} count={s.count} onToggle={() => toggle(n)} />;
        })}
      </ul>
      {rest > 0 && (
        <button type="button" onClick={more} className="min-h-12 rounded-full border-2 border-line bg-card font-display text-base">
          기사 더 보기 <span className="font-sans text-sm text-muted">({rest}개 남음)</span>
        </button>
      )}
      <p className="px-1 text-[11px] leading-normal text-muted">
        최근 {days}일 동안 올라온 옥천신문 기사예요. 생활 소식을 먼저 보여 줘요. 보관함 옆 숫자는 이 기사를 담은 사람 수예요. 담은 기사는 내 공간의 옥천신문 보관함에서 계속 볼 수 있어요.
      </p>
      {node}
    </div>
  );
}

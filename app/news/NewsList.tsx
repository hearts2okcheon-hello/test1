"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { PlazaFeed } from "@/components/PlazaFeed";
import type { NewsItem } from "@/lib/okinews";
import { PLAZA_TABS, type PlazaPost, type PlazaTab } from "@/lib/plaza";
import { NewsCards, type NewsStat } from "./NewsCards";

// 다른 화면에 다녀와도 보던 줄을 기억한다 (앱을 새로 열면 맨 앞 옥천신문)
let remembered: PlazaTab = "okinews";

/**
 * 소통광장 "우리동네 소식" (ADR-018, ADR-023, ADR-035). 줄에서 옥천신문(최근 기사) · 동네 이야기를 고른다.
 * initialTab 은 주소의 ?tab= 값 (글을 올린 뒤 그 줄로 돌아올 때 쓴다).
 * 동네 이야기에는 주민 글과 사장님이 쓴 글이 함께 나온다 (components/PlazaFeed)
 */
export function NewsList({
  plaza,
  isAdmin,
  signedIn,
  news,
  stats,
  newsLoaded,
  newsDays,
  initialTab,
}: {
  plaza: PlazaPost[];
  isAdmin: boolean;
  /** 카카오로 로그인했는가 (옥천신문 기사를 보관함에 담을 수 있다) */
  signedIn: boolean;
  news: NewsItem[];
  stats: NewsStat[];
  newsLoaded: boolean;
  newsDays: number;
  initialTab: PlazaTab | null;
}) {
  const [filter, setFilter] = useState<PlazaTab>(() => {
    if (initialTab) remembered = initialTab;
    return remembered;
  });
  const row = useRef<HTMLDivElement>(null);

  // 기억해 둔 줄이 화면 밖에 있으면 보이게 한다
  useLayoutEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, []);

  function pick(next: PlazaTab) {
    remembered = next;
    setFilter(next);
    // 고른 줄을 주소에도 남긴다. 기사를 보고 돌아오거나 화면이 새로 열려도 같은 줄이 열린다
    window.history.replaceState(null, "", next === "okinews" ? "/news" : `/news?tab=${next}`);
  }

  return (
    <>
      <div ref={row} role="group" aria-label="우리동네 소식 종류" className="ok-scroll-x -mx-5 flex gap-1.5 overflow-x-auto px-5 py-1.5">
        {PLAZA_TABS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => pick(f.id)}
            className={`min-h-12 shrink-0 touch-manipulation rounded-full border-2 px-4 font-display text-[15px] whitespace-nowrap ${filter === f.id ? "border-sage-deep bg-sage text-white" : "border-line bg-card"}`}
          >
            {f.name}
          </button>
        ))}
      </div>

      {filter === "okinews" ? <NewsCards news={news} stats={stats} loaded={newsLoaded} days={newsDays} signedIn={signedIn} /> : <PlazaFeed posts={plaza} isAdmin={isAdmin} />}
    </>
  );
}

"use client";

import { useState } from "react";
import { PlazaFeed } from "@/components/PlazaFeed";
import type { NewsItem } from "@/lib/okinews";
import { PLAZA_TABS, plazaGuide, plazaKindOf, type PlazaPost, type PlazaTab } from "@/lib/plaza";
import { NewsCards, type NewsStat } from "./NewsCards";

// 다른 화면에 다녀와도 보던 줄을 기억한다 (앱을 새로 열면 맨 앞 옥천신문)
let remembered: PlazaTab = "okinews";

/**
 * 소통광장 "우리동네 소식" (ADR-018, ADR-023, ADR-035, ADR-039, ADR-040).
 * 맨 위는 세 줄(옥천신문 · 동네이야기 · 사장님 소식)을 고르는 한 덩어리의 칸이다: 하나의 흰 바탕 안에 같은 너비의 세 칸,
 * 고른 칸만 연한 초록 바탕과 진한 초록 글자. 칸마다 테두리나 그림자를 두지 않는다 (따로 떨어진 알약 버튼 세 개가 아니다).
 * 그 아래 8px 에 고른 줄의 안내문구 한 줄(작은 정보 그림 + 12px), 다시 8px 아래에 목록.
 * initialTab 은 주소의 ?tab= 값 (글을 올린 뒤 그 줄로 돌아올 때 쓴다).
 * 동네이야기에는 주민 글(stories), 사장님 소식에는 사장님이 쓴 가게 소식 · 공지(storePosts)가 나온다 (components/PlazaFeed).
 * 한 번 연 줄은 다른 줄을 보는 동안에도 그대로 둔다 (방금 누른 공감이 줄을 오가도 남는다)
 */
export function NewsList({
  stories,
  storePosts,
  isAdmin,
  signedIn,
  news,
  stats,
  newsLoaded,
  newsDays,
  initialTab,
}: {
  stories: PlazaPost[];
  storePosts: PlazaPost[];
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
  const [opened, setOpened] = useState<PlazaTab[]>(() => [remembered]);

  function pick(next: PlazaTab) {
    remembered = next;
    setFilter(next);
    setOpened((cur) => (cur.includes(next) ? cur : [...cur, next]));
    // 고른 줄을 주소에도 남긴다. 기사를 보고 돌아오거나 화면이 새로 열려도 같은 줄이 열린다
    window.history.replaceState(null, "", next === "okinews" ? "/news" : `/news?tab=${next}`);
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="우리동네 소식 종류" className="grid grid-cols-3 rounded-2xl bg-card p-1">
        {PLAZA_TABS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => pick(f.id)}
            className={`min-h-12 touch-manipulation rounded-xl px-1 font-display text-[16px] whitespace-nowrap active:!transform-none ${filter === f.id ? "bg-sage-soft text-sage-deep" : "text-ink"}`}
          >
            {f.name}
          </button>
        ))}
      </div>

      {/* 고른 줄의 안내문구 하나. 왼쪽 끝은 그 줄 목록의 글이 시작하는 자리에 맞춘다 (테두리 2px 를 더해 기사 카드는 14px, 글 목록은 18px 안쪽) */}
      <p className={`flex items-start gap-1.5 text-[12px] leading-[18px] text-sand-ink ${filter === "okinews" ? "pl-3.5" : "pl-[18px]"}`}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mt-0.5 shrink-0">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5.5" />
          <path d="M12 7.6v.1" />
        </svg>
        <span className="min-w-0 break-keep">{plazaGuide(filter)}</span>
      </p>

      {PLAZA_TABS.filter((t) => opened.includes(t.id)).map((t) => {
        const kind = plazaKindOf(t.id);
        return (
          // contents: 감싼 칸이 없는 것처럼 안의 것들이 바깥 간격대로 놓인다. 안 보는 줄은 숨겨 둔다
          <div key={t.id} className={filter === t.id ? "contents" : "hidden"}>
            {kind ? (
              <PlazaFeed posts={kind === "store" ? storePosts : stories} kind={kind} isAdmin={isAdmin} />
            ) : (
              <NewsCards news={news} stats={stats} loaded={newsLoaded} days={newsDays} signedIn={signedIn} />
            )}
          </div>
        );
      })}
    </div>
  );
}

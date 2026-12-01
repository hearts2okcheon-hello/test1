"use client";

import { useEffect, useState } from "react";
import { articleDate, type BookmarkItem } from "@/lib/bookmarks";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { ArticleCard } from "./ArticleCard";
import { useToast } from "./Toast";

/**
 * 내 공간의 "옥천신문 보관함" 목록 (ADR-034). 소통광장에서 보관함에 담은 기사를 새로 담은 것부터 보여 준다.
 * 소통광장에서는 며칠 지나면 사라지는 기사도 여기에는 남는다. 카드를 누르면 옥천신문 원문이 열린다.
 * 보관함 단추를 다시 누르면 목록에서 바로 빠진다 (즐겨찾는 가게와 같은 방식)
 */
export function BookmarkList({ items }: { items: BookmarkItem[] }) {
  const { node, show } = useToast();
  const [gone, setGone] = useState<Set<string>>(new Set());
  useEffect(() => setGone(new Set()), [items]);
  const list = items.filter((b) => !gone.has(b.article_id));

  async function remove(b: BookmarkItem) {
    setGone((s) => new Set(s).add(b.article_id));
    const { error } = await createClient().rpc("toggle_news_bookmark", { p_article_id: b.article_id, p_on: false });
    if (error) {
      setGone((s) => {
        const next = new Set(s);
        next.delete(b.article_id);
        return next;
      });
      return show(errorMessage(error), "think");
    }
    show("보관함에서 뺐어요.", "smile");
  }

  if (list.length === 0) {
    return (
      <>
        <p className="rounded-[22px] border-2 border-dashed border-line px-4 py-6 text-center text-[15px] leading-relaxed break-keep text-muted">
          아직 보관한 기사가 없어요.
          <br />
          소통광장의 옥천신문 기사에서 <b className="text-ink">보관함</b>을 누르면 여기에 모여요.
        </p>
        {node}
      </>
    );
  }

  return (
    <>
      <p className="text-base text-muted">
        모두 <b className="text-ink">{list.length}개</b>
      </p>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] items-start gap-3">
        {list.map((b) => (
          <ArticleCard
            key={b.article_id}
            articleId={b.article_id}
            title={b.title}
            summary={b.summary}
            image={b.image}
            date={articleDate(b.published_at)}
            saved
            count={b.bookmarks}
            onToggle={() => remove(b)}
          />
        ))}
      </ul>
      {node}
    </>
  );
}

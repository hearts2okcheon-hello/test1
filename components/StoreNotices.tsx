"use client";

import Link from "next/link";
import { postHref } from "@/lib/posts";
import type { StoreNotice } from "@/lib/types";
import { PostListCard } from "./PostListCard";
import { PostRow } from "./PostParts";

/**
 * 가게 화면 공지 탭 (ADR-036): 이 가게가 지금까지 올린 공지를 한 카드 안에 새 글부터 놓는다.
 * 글마다 따로 테두리를 두지 않고 얇은 선으로만 나눈다. 네 개까지 보여 주고 더 있으면 "공지 더 보기".
 * 글을 누르면 그 글 화면으로 간다. 소식 글은 가게 화면에 두지 않는다 (동네 이야기에서 본다)
 */
export function StoreNotices({ storeId, notices }: { storeId: string; notices: StoreNotice[] }) {
  if (notices.length === 0) {
    return <p className="rounded-[22px] border-2 border-dashed border-line px-4 py-6 text-center text-[15px] text-muted">아직 올린 공지가 없어요.</p>;
  }
  return (
    <PostListCard
      posts={notices}
      label="공지"
      moreLabel="공지 더 보기"
      renderRow={(p) => (
        <Link href={postHref(storeId, p.id)} className="block px-4 py-3 active:bg-cream">
          <PostRow post={p} />
        </Link>
      )}
    />
  );
}

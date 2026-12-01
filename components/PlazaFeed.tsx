"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { askDelete } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { AUTHOR_FILTERS, byAuthor, plazaEditHref, plazaHref, plazaText, type AuthorFilter, type PlazaPost } from "@/lib/plaza";
import { postActions } from "@/lib/posts";
import { createClient } from "@/lib/supabase/client";
import { MoreMenu, type MoreItem } from "./MoreMenu";
import { CommentIcon, LikeButton, OwnerBadge, PostKindTag } from "./PostParts";
import { TimeAgo } from "./TimeAgo";
import { useToast } from "./Toast";
import { usePlazaLikes } from "./usePlazaLikes";

// 다른 화면에 다녀와도 고른 작성자를 기억한다 (앱을 새로 열면 전체)
let remembered: AuthorFilter = "all";

/**
 * 소통광장의 동네 이야기 (ADR-035): 주민이 쓴 글과 사장님이 쓴 글(가게 소식 · 공지)을 새 글부터 함께 놓는다.
 * 위에서 작성자(전체 · 주민 · 사장님)를 고른다. 사장님 글에는 사장님 표시와 "가게 보기"가 붙는다.
 * 글은 옥천신문 기사처럼 제목은 굵게 · 내용은 연하게 보이고, 누르면 그 글 화면으로 간다.
 * 내가 쓴 글(내 가게의 글)에는 오른쪽 위에 점 세 개 메뉴(수정 · 삭제)가 붙는다
 */
export function PlazaFeed({ posts, isAdmin }: { posts: PlazaPost[]; isAdmin: boolean }) {
  const router = useRouter();
  const { node, show } = useToast();
  const [author, setAuthor] = useState<AuthorFilter>(remembered);
  const { likeOf, toggleLike } = usePlazaLikes(posts, show);
  const shown = byAuthor(posts, author);

  function pick(next: AuthorFilter) {
    remembered = next;
    setAuthor(next);
  }

  /** 글 지우기: 확인 창을 거친 뒤 지우고, 목록을 새로 받는다 */
  async function remove(p: PlazaPost) {
    if (!(await askDelete({ detail: p.kind === "store" ? "이 소식이 사라져요." : "이 글이 사라져요." }))) return;
    const { error } = await createClient().rpc(p.kind === "store" ? "delete_store_post" : "delete_community_post", { p_post_id: p.id });
    if (error) return show(errorMessage(error), "think");
    show("지웠어요.", "proud");
    router.refresh();
  }

  // 주민 글: 글쓴이는 수정 · 삭제, 관리자는 남의 글 삭제만. 사장님 글: 그 가게를 고칠 수 있는 사람(사장님 · 옥천신문)이 수정 · 삭제
  const menu = (p: PlazaPost): MoreItem[] =>
    postActions(p.kind === "store" ? { mine: p.is_mine || isAdmin } : { mine: p.is_mine, admin: isAdmin }).map((a) =>
      a === "edit" ? { label: "수정", href: plazaEditHref(p) } : { label: "삭제", danger: true, onSelect: () => remove(p) },
    );

  return (
    <>
      <div role="group" aria-label="작성자 고르기" className="grid grid-cols-3 gap-1 self-start rounded-2xl bg-sand p-1">
        {AUTHOR_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={author === f.id}
            onClick={() => pick(f.id)}
            className={`min-h-11 touch-manipulation rounded-xl border-2 px-4 text-[15px] font-bold whitespace-nowrap active:!transform-none ${author === f.id ? "border-line bg-card text-ink" : "border-transparent text-sand-ink"}`}
          >
            {f.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] items-start gap-3">
        {shown.map((p) => {
          const items = menu(p);
          const hasMenu = items.length > 0;
          const href = plazaHref(p);
          const { title, rest } = plazaText(p);
          const like = likeOf(p);
          return (
            <article key={`${p.kind}-${p.id}`} className={`flex flex-col gap-2 rounded-[22px] border-2 border-line bg-card px-4 py-3.5 ${hasMenu ? "relative" : ""}`}>
              <MoreMenu label="글 메뉴" items={items} className="!absolute top-1.5 right-1.5" />
              {/* 글을 누르면 전체 화면에서 본다 */}
              <Link href={href} className="flex flex-col gap-1.5">
                {/* 점 세 개 자리만큼 오른쪽을 비운다 */}
                <span className={`flex w-full items-center gap-1.5 text-[13px] text-muted ${hasMenu ? "pr-9" : ""}`}>
                  {p.kind === "store" && <OwnerBadge />}
                  <span className="min-w-0 truncate font-bold">{p.author_name}</span>
                  <span className="shrink-0 whitespace-nowrap">
                    · <TimeAgo iso={p.created_at} />
                  </span>
                  {p.post_kind === "notice" && <PostKindTag kind="notice" />}
                </span>
                <span className="flex gap-3">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="line-clamp-2 text-[17px] leading-[1.4] font-bold tracking-[-0.01em] break-words break-keep">{title}</span>
                    {rest && <span className="line-clamp-2 text-[15px] leading-normal break-words text-muted">{rest}</span>}
                  </span>
                  {p.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image_url} alt="" loading="lazy" className="size-[76px] shrink-0 self-start rounded-2xl border border-line object-cover" />
                  )}
                </span>
              </Link>
              {/* 글과 공감 사이에는 선을 두지 않는다 */}
              <div className="-my-1.5 flex items-center gap-5">
                <LikeButton on={like.on} count={like.count} onClick={() => toggleLike(p)} />
                <Link href={href} className="flex min-h-11 items-center gap-1.5 text-[15px] font-bold">
                  <CommentIcon />
                  댓글 {p.comment_count}
                </Link>
                {/* 글쓴이가 내용을 고친 글 */}
                {p.updated_at && <span className="text-[13px] text-muted">수정됨</span>}
                {p.kind === "store" && p.store_id && (
                  <Link href={`/stores/${p.store_id}`} className="-mr-1 ml-auto flex min-h-11 items-center px-1 text-[14px] font-bold whitespace-nowrap text-sage-deep">
                    가게 보기 ›
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {shown.length === 0 && <p className="rounded-[22px] border-2 border-dashed border-line px-4 py-3 text-sm text-muted">아직 올라온 글이 없어요.</p>}
      {node}
    </>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { askDelete } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { AUTHOR_FILTERS, authorLabel, byAuthor, plazaEditHref, plazaHref, plazaText, type AuthorFilter, type PlazaPost } from "@/lib/plaza";
import { postActions } from "@/lib/posts";
import { createClient } from "@/lib/supabase/client";
import { MoreMenu, type MoreItem } from "./MoreMenu";
import { CommentIcon, LikeButton, PlazaAvatar, PostKindTag } from "./PostParts";
import { TimeAgo } from "./TimeAgo";
import { useToast } from "./Toast";
import { usePlazaLikes } from "./usePlazaLikes";

// 다른 화면에 다녀와도 고른 작성자를 기억한다 (앱을 새로 열면 전체)
let remembered: AuthorFilter = "all";

/**
 * 소통광장의 동네 이야기 (ADR-035, ADR-037): 주민이 쓴 글과 사장님이 쓴 글(가게 소식 · 공지)을 새 글부터 함께 놓는다.
 * 위에서 작성자(전체 · 주민 · 사장님)를 고른다.
 *
 * 글 한 칸(표지)의 모양은 어느 글이나 같다: 제목 한 줄(굵게) → 내용 두 줄까지(연하게) → 맨 아래 줄에 "올린 때 | 익명"과 공감 · 댓글 수.
 * 제목과 내용의 자리는 높이를 정해 두어서, 사진이 붙은 글과 아닌 글 · 내용이 짧은 글과 긴 글의 크기가 같다 (사진은 그 자리 오른쪽에 같은 높이로).
 * 주민 글은 누구 글인지 드러내지 않고 아래 줄에 "익명"만 적는다. 사장님 글은 맨 위에 가게 사진과 가게 이름(누르면 가게 화면)이 있고 아래 줄에는 "사장님".
 * 글을 누르면 그 글 화면으로 간다. 내가 쓴 글(내 가게의 글)에는 아래 줄 끝에 점 세 개 메뉴(수정 · 삭제)가 붙는다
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
          const href = plazaHref(p);
          const { title, rest } = plazaText(p);
          const like = likeOf(p);
          const store = p.kind === "store" && p.store_id;
          return (
            <article key={`${p.kind}-${p.id}`} className="flex flex-col rounded-[22px] border-2 border-line bg-card px-4 pt-3.5 pb-1">
              {/* 사장님 글: 가게 사진과 가게 이름. 누르면 가게 화면으로 간다 */}
              {store && (
                <Link href={`/stores/${store}`} className="-mx-1.5 -mt-2 mb-0.5 flex min-h-11 items-center gap-2 rounded-xl px-1.5">
                  <PlazaAvatar store src={p.author_image} size={28} />
                  <span className="min-w-0 truncate text-[14px] font-bold">{p.author_name}</span>
                  {p.post_kind === "notice" && <PostKindTag kind="notice" />}
                  <span className="ml-auto flex shrink-0 items-center gap-0.5 text-[13px] font-bold whitespace-nowrap text-sage-deep">
                    가게 보기
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M9 5l7 7-7 7" />
                    </svg>
                  </span>
                </Link>
              )}

              {/* 글을 누르면 전체 화면에서 본다. 제목 한 줄 + 내용 두 줄의 자리를 늘 잡아 두어 칸의 크기가 같다 */}
              <Link href={href} className="flex gap-3">
                <span className="flex min-h-16 min-w-0 flex-1 flex-col">
                  <span className="truncate text-[17px] leading-6 font-bold tracking-[-0.01em]">{title}</span>
                  {rest && <span className="line-clamp-2 text-[15px] leading-5 break-words text-muted">{rest}</span>}
                </span>
                {p.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image_url} alt="" loading="lazy" className="size-16 shrink-0 rounded-xl border border-line bg-sand object-cover" />
                )}
              </Link>

              {/* 맨 아래 줄: 올린 때 | 익명(사장님 글은 사장님), 오른쪽에 공감 · 댓글 수 */}
              <div className="flex min-h-11 items-center">
                <span className="flex min-w-0 flex-1 items-center gap-2 text-[13px] whitespace-nowrap text-muted">
                  <span className="truncate">
                    <TimeAgo iso={p.created_at} />
                    {p.updated_at ? " · 수정됨" : ""}
                  </span>
                  <span aria-hidden className="h-2.5 w-px shrink-0 bg-line-strong" />
                  <span className={store ? "font-bold text-olive" : ""}>{authorLabel(p)}</span>
                </span>
                <LikeButton small on={like.on} count={like.count} onClick={() => toggleLike(p)} />
                <Link href={href} aria-label={`댓글 ${p.comment_count}개`} className="flex min-h-11 min-w-11 items-center justify-center gap-1 px-2 text-[13px] font-bold text-muted">
                  <CommentIcon size={17} />
                  {p.comment_count}
                </Link>
                <MoreMenu label="글 메뉴" items={menu(p)} className="-mr-2.5" />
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

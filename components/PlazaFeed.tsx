"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { askDelete } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { plazaEditHref, plazaHref, plazaText, type PlazaKind, type PlazaPost } from "@/lib/plaza";
import { postActions } from "@/lib/posts";
import { createClient } from "@/lib/supabase/client";
import { MoreMenu, type MoreItem } from "./MoreMenu";
import { CommentIcon, LikeButton, PostKindTag } from "./PostParts";
import { TimeAgo } from "./TimeAgo";
import { useToast } from "./Toast";
import { usePlazaLikes } from "./usePlazaLikes";

const EMPTY: Record<PlazaKind, string> = {
  story: "아직 올라온 이야기가 없어요. 첫 글을 남겨 보세요.",
  store: "아직 올라온 사장님 소식이 없어요.",
};

/**
 * 소통광장의 글 목록 (ADR-035, ADR-039, ADR-040). 줄마다 한 종류만 새 글부터 놓는다:
 * 동네이야기 줄은 주민이 쓴 글(kind story), 사장님 소식 줄은 사장님이 쓴 가게 소식 · 공지(kind store).
 *
 * 글 전체가 흰 바탕의 한 칸 안에 놓인다. 글마다 카드로 나누지 않고 글 사이에만 얇은 가로선을 둔다 (선의 양 끝은 안쪽 여백에 맞춘다).
 * 글 한 줄은 제목(굵게 한 줄) → 내용 미리보기(두 줄까지, 넘치면 …) → 맨 아래 줄 순서다.
 * - 제목이 없는 글은 제목 자리를 비워 두지 않고 내용부터 보여 준다. 높이도 맞추지 않는다: 글마다 내용만큼만 차지한다.
 * - 사진이 붙은 글만 오른쪽에 작은 사진이 붙는다. 사진이 없으면 그 자리까지 글이 쓴다.
 * - 맨 아래 줄 왼쪽은 "글쓴이 | 올린 때": 동네이야기는 "익명"(닉네임으로 쓴 글은 그 닉네임), 사장님 소식은 가게 이름.
 *   작게, 굵지 않게 적는다. 가게 이름이 길면 이름만 줄인다 (올린 때와 공감 · 댓글 수는 그대로 보인다).
 *   오른쪽은 공감 · 댓글 수, 내 글(내 가게의 글)에는 그 끝에 점 세 개 메뉴(수정 · 삭제).
 * - 목록에는 가게 사진 · "가게 보기" · "사장님" 표시를 두지 않는다 (글 화면에 있다). 공지 글에만 제목 앞에 공지 표시가 붙는다.
 * 글을 누르면 그 글 화면으로 간다. 넓은 화면에서는 같은 칸 안에서 두 줄로 나뉜다
 */
export function PlazaFeed({ posts, kind, isAdmin }: { posts: PlazaPost[]; kind: PlazaKind; isAdmin: boolean }) {
  const router = useRouter();
  const { node, show } = useToast();
  const { likeOf, toggleLike } = usePlazaLikes(posts, show);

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
      {posts.length === 0 ? (
        <p className="rounded-[22px] border-2 border-dashed border-line px-4 py-3 text-sm text-muted">{EMPTY[kind]}</p>
      ) : (
        <ul className="grid grid-cols-1 rounded-[22px] border-2 border-line bg-card px-4 md:grid-cols-2 md:gap-x-8">
          {posts.map((p, i) => {
            const href = plazaHref(p);
            const { title, rest } = plazaText(p);
            const like = likeOf(p);
            return (
              // 글 사이에만 선: 첫 글 위에는 없다 (넓은 화면의 두 줄에서는 첫 줄의 두 글 위에 없다)
              <li key={`${p.kind}-${p.id}`} className={`flex flex-col pt-3.5 pb-1 ${i > 0 ? "border-t border-line" : ""} ${i === 1 ? "md:border-t-0" : ""}`}>
                {/* 글을 누르면 전체 화면에서 본다 */}
                <Link href={href} className="flex gap-3">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    {title && (
                      <span className="flex items-center gap-1.5">
                        {p.post_kind === "notice" && <PostKindTag kind="notice" />}
                        <span className="min-w-0 truncate text-[17px] leading-6 font-bold tracking-[-0.01em]">{title}</span>
                      </span>
                    )}
                    {/* 제목 아래의 내용은 연하게, 제목 없이 내용부터 나오는 글은 본문 색 그대로 */}
                    {rest && <span className={`line-clamp-2 text-[15px] leading-[22px] break-words break-keep ${title ? "text-muted" : ""}`}>{rest}</span>}
                  </span>
                  {p.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image_url} alt="" loading="lazy" className="size-16 shrink-0 rounded-xl border border-line bg-sand object-cover" />
                  )}
                </Link>

                {/* 맨 아래 줄: 글쓴이 | 올린 때, 오른쪽에 공감 · 댓글 수 */}
                <div className="mt-auto flex min-h-11 items-center">
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-muted">
                    <span className="min-w-0 truncate">{p.author_name}</span>
                    <span aria-hidden className="h-2.5 w-px shrink-0 bg-line-strong" />
                    <span className="shrink-0 whitespace-nowrap">
                      <TimeAgo iso={p.created_at} />
                      {p.updated_at ? " · 수정됨" : ""}
                    </span>
                  </span>
                  <LikeButton small on={like.on} count={like.count} onClick={() => toggleLike(p)} />
                  <Link href={href} aria-label={`댓글 ${p.comment_count}개`} className="flex min-h-11 min-w-11 items-center justify-center gap-1 px-2 text-[13px] font-bold text-muted">
                    <CommentIcon size={17} />
                    {p.comment_count}
                  </Link>
                  <MoreMenu label="글 메뉴" items={menu(p)} className="-mr-2.5" />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {node}
    </>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { askDelete } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { goBackRefreshed } from "@/lib/nav";
import { plazaEditHref, plazaHref, plazaText, type PlazaPostDetail } from "@/lib/plaza";
import { postActions } from "@/lib/posts";
import { createClient } from "@/lib/supabase/client";
import { CommentBoard } from "./CommentBoard";
import { MoreMenu, type MoreItem } from "./MoreMenu";
import { CommentIcon, LikeButton, OwnerMark, PlazaAvatar, PostKindTag } from "./PostParts";
import { TimeAgo } from "./TimeAgo";
import { useToast } from "./Toast";
import { usePlazaLikes } from "./usePlazaLikes";

/**
 * 동네 이야기의 글 하나를 전체 화면으로 (ADR-035). 주민 글과 사장님 글(가게 소식 · 공지)이 같은 모양이다:
 * 글(제목은 굵게) · 사진 · 공감 → (사장님 글이면) 소식을 전한 가게로 가는 줄 → 댓글(게시글 모양) → 댓글 쓰기.
 * 주민 글의 글쓴이는 "익명"으로만 보인다 (닉네임은 글에 보이지 않는다, ADR-037). 사장님 글은 가게 사진과 가게 이름.
 * 댓글은 카카오 로그인한 사람만 쓰고, 글마다 "익명1, 익명2 …"로 보인다 (글쓴이는 "익명(글쓴이)", 그 가게 사장님은 가게 사진과 가게 이름).
 * 내가 쓴 글이면 오른쪽 위 점 세 개 메뉴로 수정·삭제한다 (관리자는 남의 주민 글을 삭제만, 가게 글은 수정·삭제)
 */
export function PlazaPostView({ post, signedIn, isAdmin }: { post: PlazaPostDetail; signedIn: boolean; isAdmin: boolean }) {
  const router = useRouter();
  const { node, show } = useToast();
  const posts = useMemo(() => [post], [post]);
  const { likeOf, toggleLike } = usePlazaLikes(posts, show);
  const like = likeOf(post);
  const { title, rest } = plazaText(post);
  const store = post.kind === "store" && post.store_id ? { id: post.store_id, name: post.author_name } : null;

  async function send(body: string, parentId: string | null) {
    const { error } = await createClient().rpc("post_plaza_comment", { p_kind: post.kind, p_post_id: post.id, p_body: body, p_parent_id: parentId });
    if (error) {
      show(errorMessage(error), "think");
      return false;
    }
    router.refresh();
    return true;
  }

  async function removeComment(id: string) {
    if (!(await askDelete({ detail: "이 댓글이 사라져요." }))) return;
    const { error } = await createClient().rpc("delete_community_comment", { p_comment_id: id });
    if (error) return show(errorMessage(error), "think");
    router.refresh();
  }

  async function removePost() {
    if (!(await askDelete({ detail: store ? "이 소식이 사라져요." : "이 글이 사라져요." }))) return;
    const { error } = await createClient().rpc(store ? "delete_store_post" : "delete_community_post", { p_post_id: post.id });
    if (error) return show(errorMessage(error), "think");
    // 지운 글 화면에 머물 수 없다: 들어온 화면(소통광장의 보던 자리 · 가게 화면)으로 돌아간다
    goBackRefreshed(router, store ? `/stores/${store.id}` : "/news?tab=community");
  }

  const items: MoreItem[] = postActions(store ? { mine: post.is_mine || isAdmin } : { mine: post.is_mine, admin: isAdmin }).map((a) =>
    a === "edit" ? { label: "수정", href: plazaEditHref(post) } : { label: "삭제", onSelect: removePost, danger: true },
  );

  // 댓글 칸에 내 이름이 어떻게 보일지 미리 알려 준다
  const placeholder = post.is_mine ? (store ? "가게 이름으로 댓글 달기" : "익명(글쓴이)으로 댓글 달기") : "익명으로 댓글 달기";

  return (
    <>
      <article className="relative flex flex-col gap-3 rounded-[22px] border-2 border-line bg-card px-4 py-4">
        <MoreMenu label="글 메뉴" items={items} className="!absolute top-1.5 right-1.5" />
        {/* 누가 언제 올렸는지: 가게 사진(주민 글은 누구인지 드러나지 않는 사람 그림) · 이름 · 올린 때. 점 세 개 자리만큼 오른쪽을 비운다 */}
        <div className={`flex items-center gap-2.5 ${items.length > 0 ? "pr-10" : ""}`}>
          <PlazaAvatar store={!!store} src={post.author_image} size={40} />
          <span className="flex min-w-0 flex-col gap-px">
            <span className="flex items-center gap-1.5">
              <b className="truncate text-[15px]">{post.author_name}</b>
              {store && <OwnerMark />}
              {post.post_kind === "notice" && <PostKindTag kind="notice" />}
            </span>
            <span className="text-[13px] text-muted">
              <TimeAgo iso={post.created_at} />
              {post.updated_at ? " · 수정됨" : ""}
              {post.source === "okcheon" ? " · 옥천신문이 대신 올림" : ""}
            </span>
          </span>
        </div>
        <h2 className="text-[20px] leading-snug font-bold tracking-[-0.01em] break-words break-keep whitespace-pre-wrap">{title}</h2>
        {rest && <p className="text-[17px] leading-relaxed break-words break-keep whitespace-pre-wrap">{rest}</p>}
        {post.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.image_url} alt="" className="max-h-[420px] w-full rounded-2xl object-cover" />
        )}
        {/* 글과 공감 사이에는 선을 두지 않는다 */}
        <div className="-my-1.5 flex items-center gap-5">
          <LikeButton on={like.on} count={like.count} onClick={() => toggleLike(post)} />
          <span className="flex min-h-11 items-center gap-1.5 text-[15px] font-bold">
            <CommentIcon />
            댓글 {post.comment_count}
          </span>
        </div>
      </article>

      {store && (
        <Link href={`/stores/${store.id}`} className="flex min-h-14 items-center gap-2 rounded-[20px] border-2 border-line bg-card px-4">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[13px] text-muted">소식을 전한 가게</span>
            <span className="truncate font-display text-lg leading-snug">{store.name}</span>
          </span>
          <span className="shrink-0 text-sm font-bold">가게 보기</span>
          <span aria-hidden className="text-xl text-muted">›</span>
        </Link>
      )}

      <CommentBoard
        post={post}
        comments={post.comments}
        count={post.comment_count}
        signedIn={signedIn}
        loginHref={`/auth/kakao?next=${plazaHref(post)}`}
        isAdmin={isAdmin}
        placeholder={placeholder}
        onSend={send}
        onDelete={removeComment}
        show={show}
      />
      {node}
    </>
  );
}

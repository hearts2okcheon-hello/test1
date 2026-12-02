"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { askDelete } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { goBackRefreshed } from "@/lib/nav";
import { commentPlaceholder, plazaBackHref, plazaEditHref, plazaHref, plazaText, plazaTitle, type PlazaPostDetail } from "@/lib/plaza";
import { postActions } from "@/lib/posts";
import { createClient } from "@/lib/supabase/client";
import { BackButton } from "./BackButton";
import { CommentBar, CommentList, type ReplyTarget } from "./CommentBoard";
import { MoreMenu, type MoreItem } from "./MoreMenu";
import { CommentIcon, LikeButton, PlazaAvatar, PostKindTag } from "./PostParts";
import { TimeAgo } from "./TimeAgo";
import { useToast } from "./Toast";
import { usePlazaLikes } from "./usePlazaLikes";

/**
 * 소통광장의 글 하나를 전체 화면으로 (ADR-035, ADR-039). 주민 글(동네 이야기)과 사장님 글(사장님 소식)이 같은 모양이다.
 * 위에서부터: [뒤로 · 줄 이름 · 점 세 개 메뉴] → 한 장의 카드 안에 글(글쓴이 · 올린 때, 제목, 내용, 사진, 공감 · 댓글 수, 사장님 글이면 가게 보기)과
 * 선 아래 댓글 목록 → 화면 아래에 붙어 있는 댓글 칸.
 * 글쓴이는 주민 글이면 "익명"(또는 글쓴이가 고른 닉네임), 사장님 글이면 가게 이름이다.
 * 댓글은 카카오 로그인한 사람만 쓰고 글마다 "익명1, 익명2 …"로 보인다 (글쓴이는 "익명(글쓴이)", 그 가게 사장님은 가게 사진과 가게 이름).
 * 내가 쓴 글이면 점 세 개 메뉴로 수정·삭제한다 (관리자는 남의 주민 글을 삭제만, 가게 글은 수정·삭제)
 */
export function PlazaPostView({ post, signedIn, isAdmin }: { post: PlazaPostDetail; signedIn: boolean; isAdmin: boolean }) {
  const router = useRouter();
  const { node, show } = useToast();
  const posts = useMemo(() => [post], [post]);
  const { likeOf, toggleLike } = usePlazaLikes(posts, show);
  const like = likeOf(post);
  const { title, rest } = plazaText(post);
  const store = post.kind === "store" && post.store_id ? { id: post.store_id, name: post.author_name } : null;
  // 댓글의 "답글"을 누르면 아래 댓글 칸이 그 댓글에 답하는 칸이 된다
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  // 답글을 펼쳐 둔 댓글들 (처음에는 모두 접혀 있다)
  const [opened, setOpened] = useState<string[]>([]);
  const end = useRef<HTMLSpanElement>(null);
  const sentComment = useRef(false);

  async function send(body: string) {
    const parentId = replyTo?.threadId ?? null;
    const { error } = await createClient().rpc("post_plaza_comment", { p_kind: post.kind, p_post_id: post.id, p_body: body, p_parent_id: parentId });
    if (error) {
      show(errorMessage(error), "think");
      return false;
    }
    // 답글은 그 댓글 아래에 펼쳐 보이고, 댓글은 목록 맨 아래에 붙는다
    if (parentId) setOpened((cur) => (cur.includes(parentId) ? cur : [...cur, parentId]));
    else sentComment.current = true;
    setReplyTo(null);
    router.refresh();
    return true;
  }

  // 방금 남긴 댓글(목록 맨 아래)이 보이게 한다. 답글은 보고 있던 자리에 붙으니 화면을 옮기지 않는다
  useEffect(() => {
    if (!sentComment.current) return;
    sentComment.current = false;
    end.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [post.comments.length]);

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
    goBackRefreshed(router, plazaBackHref(post));
  }

  const items: MoreItem[] = postActions(store ? { mine: post.is_mine || isAdmin } : { mine: post.is_mine, admin: isAdmin }).map((a) =>
    a === "edit" ? { label: "수정", href: plazaEditHref(post) } : { label: "삭제", onSelect: removePost, danger: true },
  );

  return (
    <>
      <header className="flex items-center gap-2.5 px-5 pt-4 pb-2">
        <BackButton fallback={plazaBackHref(post)} />
        <h1 className="min-w-0 flex-1 truncate font-display text-[21px] font-normal">{plazaTitle(post)}</h1>
        <MoreMenu label="글 메뉴" items={items} className="-mr-1.5" />
      </header>

      <main className="flex flex-1 flex-col px-5 pt-1 pb-5">
        <article className="flex flex-col rounded-[22px] border-2 border-line bg-card">
          <div className="flex flex-col gap-2.5 px-4 pt-4 pb-2">
            {/* 누가 언제 올렸는지: 이름 · 올린 때 (그림은 두지 않는다) */}
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[14px] text-muted">
              <b className="text-[15px] text-ink">{post.author_name}</b>
              {post.post_kind === "notice" && <PostKindTag kind="notice" />}
              <span aria-hidden>·</span>
              <span>
                <TimeAgo iso={post.created_at} />
                {post.updated_at ? " · 수정됨" : ""}
                {post.source === "okcheon" ? " · 옥천신문이 대신 올림" : ""}
              </span>
            </p>
            <h2 className="text-[20px] leading-snug font-bold tracking-[-0.01em] break-words break-keep whitespace-pre-wrap">{title}</h2>
            {rest && <p className="text-[17px] leading-relaxed break-words break-keep whitespace-pre-wrap">{rest}</p>}
            {post.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={post.image_url} alt="" className="max-h-[420px] w-full rounded-2xl object-cover" />
            )}
            {/* 공감 · 댓글 수, 사장님 글이면 오른쪽 끝에 그 가게로 가는 알약 (가게 사진 · 가게 보기) */}
            <div className="flex items-center gap-4">
              <LikeButton on={like.on} count={like.count} onClick={() => toggleLike(post)} />
              <span className="flex min-h-11 items-center gap-1.5 text-[15px] font-bold">
                <CommentIcon />
                댓글 {post.comment_count}
              </span>
              {store && (
                <Link
                  href={`/stores/${store.id}`}
                  aria-label={`${store.name} 가게 보기`}
                  className="ml-auto flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-line bg-white py-1 pr-2.5 pl-1.5 text-[14px] font-bold"
                >
                  <PlazaAvatar store src={post.author_image} size={28} />
                  가게 보기
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              )}
            </div>
          </div>

          <CommentList
            post={post}
            comments={post.comments}
            count={post.comment_count}
            signedIn={signedIn}
            isAdmin={isAdmin}
            replyTo={replyTo}
            opened={opened}
            onReply={setReplyTo}
            onToggle={(id) => setOpened((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
            onDelete={removeComment}
            show={show}
          />
          {/* 방금 남긴 댓글로 화면을 옮길 때의 자리 (아래 댓글 칸에 가려지지 않게 여유를 둔다) */}
          <span ref={end} aria-hidden className="scroll-mb-28" />
        </article>
      </main>

      <CommentBar
        signedIn={signedIn}
        loginHref={`/auth/kakao?next=${plazaHref(post)}`}
        placeholder={commentPlaceholder(post, replyTo !== null)}
        avatar={{ store: !!store && post.is_mine, src: store && post.is_mine ? post.author_image : null }}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onSend={send}
      />
      {node}
    </>
  );
}

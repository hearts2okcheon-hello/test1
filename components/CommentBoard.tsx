"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { commentThreads, latestComments, repliesLabel, repliesOpen } from "@/lib/comments";
import { commentName, type PlazaComment, type PlazaPost } from "@/lib/plaza";
import { LikeButton, OwnerMark, PlazaAvatar } from "./PostParts";
import { TimeAgo } from "./TimeAgo";
import { useAutoGrow } from "./useAutoGrow";
import { useCommentLikes } from "./usePlazaLikes";

/** 답글을 쓰고 있는 자리: threadId 는 답글이 달릴 맨 위 댓글, name 은 답하는 상대의 이름 */
export type ReplyTarget = { threadId: string; name: string };

/** 댓글 칸이 가장 높아질 때의 높이: 네 줄. 그 뒤로는 칸 안에서 스크롤한다 */
const BAR_MAX = 120;

/**
 * 글 아래의 댓글 목록 (ADR-035, ADR-039). 글과 같은 카드 안에 선 하나로 나뉘어 놓인다: "댓글 N개" → 댓글들.
 * - 댓글마다 테두리를 두지 않고 얇은 선으로만 나눈다. 쓴 순서대로 놓아서 새 댓글이 맨 아래에 온다.
 * - 처음에는 가장 새 댓글 세 개만 보이고, 더 있으면 목록 위의 "댓글 더 보기"로 앞의 댓글을 펼친다.
 * - 이름 옆에 그림을 두지 않는다: "익명1 · 34분 전". 글마다 익명1, 익명2 …(같은 사람은 같은 글에서 늘 같은 번호), 글쓴이는 "익명(글쓴이)",
 *   그 가게 사장님만 가게 사진 · 가게 이름 · 사장님 표시가 붙는다 (ADR-037).
 * - 댓글마다 좋아요(엄지와 수)와 "답글". 답글은 한 단계만이고 처음에는 접혀 있다: "답글 N개 보기"를 누르면 그 아래에 들여 써서 펼친다.
 *   "답글"을 누르면 화면 아래 댓글 칸이 그 댓글에 답하는 칸으로 바뀐다 (components 의 CommentBar).
 * - 지운 댓글은 답글이 남아 있을 때만 "지운 댓글이에요"로 자리를 남긴다 (서버가 그렇게 준다)
 */
export function CommentList({
  post,
  comments,
  count,
  signedIn,
  isAdmin,
  replyTo,
  opened,
  onReply,
  onToggle,
  onDelete,
  show,
}: {
  /** 이 댓글들이 달린 글 (글쓴이 이름과 가게 사진을 댓글에도 쓴다) */
  post: Pick<PlazaPost, "kind" | "author_name" | "author_image">;
  comments: PlazaComment[];
  /** 지운 것을 뺀 댓글 수 (답글 포함) */
  count: number;
  signedIn: boolean;
  /** 관리자는 남의 댓글도 지울 수 있다 */
  isAdmin: boolean;
  /** 지금 답글을 쓰고 있는 자리 (없으면 null) */
  replyTo: ReplyTarget | null;
  /** 답글을 펼쳐 둔 댓글들 */
  opened: string[];
  onReply: (target: ReplyTarget) => void;
  onToggle: (threadId: string) => void;
  onDelete: (id: string) => void;
  show: (msg: string, mood?: "think") => void;
}) {
  const [all, setAll] = useState(false);
  const threads = useMemo(() => commentThreads(comments), [comments]);
  const { shown, more } = latestComments(threads, all);
  const { likeOf, toggleLike } = useCommentLikes(comments, show);

  /** 댓글 하나 (답글도 같은 모양). threadId 는 답글이 달릴 맨 위 댓글 */
  function row(c: PlazaComment, threadId: string) {
    // 지운 댓글은 답글이 남아 있을 때만 온다: 누가 썼는지 없이 자리만 남긴다
    if (c.deleted) return <span className="text-[15px] leading-normal text-muted">지운 댓글이에요.</span>;
    const like = likeOf(c);
    const name = commentName(c, post);
    const replying = replyTo?.threadId === threadId && replyTo.name === name;
    return (
      <div className="flex flex-col gap-1">
        <span className="flex min-h-7 items-center gap-1.5 text-[13px]">
          {c.role === "owner" && <PlazaAvatar store src={post.author_image} size={22} />}
          <b className={`min-w-0 truncate ${c.role === "writer" ? "text-sage-deep" : "text-ink"}`}>{name}</b>
          {c.role === "owner" && <OwnerMark />}
          <span aria-hidden className="shrink-0 text-muted">
            ·
          </span>
          <span className="shrink-0 text-muted">
            <TimeAgo iso={c.created_at} />
          </span>
          {(c.is_mine || isAdmin) && (
            <button type="button" onClick={() => onDelete(c.id)} className="-my-3 -mr-1.5 ml-auto flex min-h-11 shrink-0 items-center px-1.5 text-[13px] font-bold text-danger underline">
              지우기
            </button>
          )}
        </span>
        <span className="text-[15px] leading-normal break-words break-keep whitespace-pre-wrap">{c.body}</span>
        <span className="-my-1.5 -ml-2 flex items-center">
          <LikeButton small on={like.on} count={like.count} onClick={() => toggleLike(c)} />
          {signedIn && (
            <button
              type="button"
              aria-pressed={replying}
              onClick={() => onReply({ threadId, name })}
              className={`flex min-h-11 min-w-11 items-center justify-center px-2 text-[13px] font-bold ${replying ? "text-sage-deep" : "text-muted"}`}
            >
              답글
            </button>
          )}
        </span>
      </div>
    );
  }

  return (
    <section aria-labelledby="comments-title" className="flex flex-col border-t-2 border-line">
      <h3 id="comments-title" className="px-4 pt-3.5 pb-2.5 font-display text-[19px] font-normal">
        댓글 <span className="font-sans text-[15px] font-bold text-muted">{count}개</span>
      </h3>
      {more > 0 && (
        <button type="button" onClick={() => setAll(true)} className="min-h-12 w-full border-t border-line font-display text-base active:!transform-none">
          댓글 더 보기 <span className="font-sans text-sm text-muted">({more}개 남음)</span>
        </button>
      )}
      {threads.length === 0 ? (
        <p className="border-t border-line px-4 py-4 text-[15px] break-keep text-muted">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line border-t border-line">
          {shown.map(({ comment, replies }) => {
            const open = repliesOpen(comment.id, opened, replyTo?.threadId ?? null);
            return (
              <li key={comment.id} className="flex flex-col gap-1.5 px-4 py-3">
                {row(comment, comment.id)}
                {replies.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => onToggle(comment.id)}
                    className="-my-1 flex min-h-11 items-center gap-1 self-start pr-2 text-[14px] font-bold text-sage-deep"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden
                      className={`transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                    {repliesLabel(replies.length, open)}
                  </button>
                )}
                {open && replies.length > 0 && (
                  // 답글: 들여 쓰고 연한 세로선으로 댓글과 잇는다 (한 단계만)
                  <ul className="mt-1 ml-1 flex flex-col gap-2.5 border-l-2 border-line pl-3">
                    {replies.map((r) => (
                      <li key={r.id}>{row(r, comment.id)}</li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * 화면 아래에 붙어 있는 댓글 칸 (ADR-039): 내 그림 · 글 칸 · "남기기".
 * 글 칸은 쓰는 만큼 위로 늘어난다 (네 줄까지, 그 뒤로는 칸 안에서 스크롤). 보내기에 성공하면(onSend 가 참) 칸을 비운다.
 * 댓글의 "답글"을 누르면 누구에게 답하는지 칸 위에 알려 주고 글 칸으로 들어간다. 그만두려면 ✕.
 * 로그인하지 않았으면 글 칸 대신 카카오 로그인 버튼을 둔다
 */
export function CommentBar({
  signedIn,
  loginHref,
  placeholder,
  avatar,
  replyTo,
  onCancelReply,
  onSend,
}: {
  signedIn: boolean;
  /** 로그인하지 않았을 때 갈 곳 (카카오 로그인 뒤 이 글로 돌아온다) */
  loginHref: string;
  /** 글 칸에 미리 적어 두는 글 (누구 이름으로 보이는지: 익명 · 글쓴이 · 사장님) */
  placeholder: string;
  /** 칸 왼쪽의 내 그림: 내 가게의 글에 다는 댓글이면 가게 사진, 아니면 누구인지 드러나지 않는 사람 그림 */
  avatar: { store: boolean; src: string | null };
  replyTo: ReplyTarget | null;
  onCancelReply: () => void;
  onSend: (body: string) => Promise<boolean>;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  useAutoGrow(input, text, BAR_MAX);

  // "답글"을 누르면 바로 쓸 수 있게 글 칸으로 들어간다
  useEffect(() => {
    if (replyTo) input.current?.focus();
  }, [replyTo]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    const ok = await onSend(body);
    setBusy(false);
    if (ok) setText("");
  }

  return (
    <div data-no-swipe className="sticky bottom-0 z-30 border-t-2 border-line bg-card px-4 pt-2 pb-[max(10px,env(safe-area-inset-bottom))]">
      {signedIn ? (
        <form className="flex flex-col" onSubmit={submit}>
          {replyTo && (
            <span className="flex items-center gap-1 pl-1 text-[13px] text-muted">
              <span className="min-w-0 flex-1 truncate">
                <b className="text-ink">{replyTo.name}</b>에게 답글 쓰는 중
              </span>
              <button type="button" aria-label="답글 그만 쓰기" onClick={onCancelReply} className="-my-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </span>
          )}
          <span className="flex items-end gap-2">
            {/* 한 줄일 때 글 칸의 가운데에 오도록 아래를 조금 띄운다 */}
            <span className="mb-1.5 flex">
              <PlazaAvatar store={avatar.store} src={avatar.src} size={36} />
            </span>
            <label className="sr-only" htmlFor={id}>
              {placeholder}
            </label>
            <textarea
              id={id}
              ref={input}
              value={text}
              rows={1}
              maxLength={200}
              onChange={(e) => setText(e.target.value)}
              placeholder={placeholder}
              className="min-h-12 min-w-0 flex-1 resize-none rounded-2xl border-2 border-line bg-white px-3 py-2.5 text-base leading-6 placeholder:text-muted"
            />
            <button type="submit" disabled={busy || !text.trim()} className="min-h-12 shrink-0 rounded-2xl border-2 border-yellow-deep bg-yellow px-4 font-bold disabled:opacity-50">
              남기기
            </button>
          </span>
        </form>
      ) : (
        <a href={loginHref} className="flex min-h-12 items-center justify-center rounded-2xl bg-[#FEE500] text-base font-bold text-black/85">
          카카오로 로그인하고 댓글 달기
        </a>
      )}
    </div>
  );
}

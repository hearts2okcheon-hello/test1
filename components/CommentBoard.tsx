"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { commentThreads, latestComments } from "@/lib/comments";
import { commentName, type PlazaComment, type PlazaPost } from "@/lib/plaza";
import { LikeButton, OwnerMark, PlazaAvatar } from "./PostParts";
import { TimeAgo } from "./TimeAgo";
import { useCommentLikes } from "./usePlazaLikes";

/** 댓글 · 답글을 쓰는 한 줄. 보내기에 성공하면(onSend 가 참) 칸을 비운다 */
function CommentForm({ placeholder, onSend, autoFocus = false }: { placeholder: string; onSend: (body: string) => Promise<boolean>; autoFocus?: boolean }) {
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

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
    <form className="flex gap-2" onSubmit={submit}>
      <label className="sr-only" htmlFor={id}>{placeholder}</label>
      <input id={id} value={text} maxLength={200} autoFocus={autoFocus} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className="min-h-12 min-w-0 flex-1 rounded-2xl border-2 border-line bg-white px-3 text-base" />
      <button type="submit" disabled={busy || !text.trim()} className="min-h-12 shrink-0 rounded-2xl border-2 border-yellow-deep bg-yellow px-4 font-bold disabled:opacity-50">
        남기기
      </button>
    </form>
  );
}

/**
 * 댓글을 게시글 모양으로 (ADR-035): 카드 하나 안에 "댓글 N개" → 댓글 목록 → 댓글 쓰기.
 * - 댓글마다 테두리를 두지 않고 얇은 선으로만 나눈다. 쓴 순서대로 놓아서 새 댓글이 맨 아래(입력칸 바로 위)에 온다.
 * - 처음에는 가장 새 댓글 세 개(와 그 답글)만 보이고, 더 있으면 목록 위의 "댓글 더 보기"로 앞의 댓글을 펼친다.
 * - 답글은 한 단계만: 댓글 아래에 들여 쓰고 연한 세로선으로 잇는다. "답글"을 누르면 그 자리에 쓰는 칸이 열린다.
 * - 댓글마다 좋아요(엄지와 수). 이름은 글마다 "익명1, 익명2 …"(같은 사람은 같은 글에서 늘 같은 번호), 글쓴이는 "익명(글쓴이)",
 *   그 가게 사장님은 가게 사진 · 가게 이름 · 사장님 표시 (ADR-037).
 * - 지운 댓글은 답글이 남아 있을 때만 "지운 댓글이에요"로 자리를 남긴다 (서버가 그렇게 준다).
 * 댓글을 쓰는 칸은 화면 아래에 붙여 두지 않고 목록 아래에 놓는다. 화면을 저절로 내리지도 않는다
 */
export function CommentBoard({
  post,
  comments,
  count,
  signedIn,
  loginHref,
  isAdmin,
  placeholder,
  onSend,
  onDelete,
  show,
}: {
  /** 이 댓글들이 달린 글 (글쓴이 이름과 가게 사진을 댓글에도 쓴다) */
  post: Pick<PlazaPost, "kind" | "author_name" | "author_image">;
  comments: PlazaComment[];
  /** 지운 것을 뺀 댓글 수 (답글 포함) */
  count: number;
  signedIn: boolean;
  /** 로그인하지 않았을 때 갈 곳 (카카오 로그인 뒤 이 글로 돌아온다) */
  loginHref: string;
  /** 관리자는 남의 댓글도 지울 수 있다 */
  isAdmin: boolean;
  /** 댓글 칸에 보일 글 (누구 이름으로 보이는지: 익명 · 글쓴이 · 가게 이름) */
  placeholder: string;
  /** 댓글 쓰기. parentId 가 있으면 그 댓글의 답글. 성공하면 참 */
  onSend: (body: string, parentId: string | null) => Promise<boolean>;
  onDelete: (id: string) => void;
  show: (msg: string, mood?: "think") => void;
}) {
  const [all, setAll] = useState(false);
  // 답글 칸이 열려 있는 댓글 (한 번에 하나)
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const threads = useMemo(() => commentThreads(comments), [comments]);
  const { shown, more } = latestComments(threads, all);
  const { likeOf, toggleLike } = useCommentLikes(comments, show);

  /** 댓글 하나 (답글도 같은 모양). threadId 는 답글이 달릴 맨 위 댓글 */
  function row(c: PlazaComment, threadId: string) {
    // 지운 댓글은 답글이 남아 있을 때만 온다: 누가 썼는지 없이 자리만 남긴다
    if (c.deleted) return <span className="text-[15px] leading-normal text-muted">지운 댓글이에요.</span>;
    const like = likeOf(c);
    const open = replyTo === threadId;
    return (
      <div className="flex flex-col gap-1">
        <span className="flex min-h-7 items-center gap-2 text-[13px]">
          <PlazaAvatar store={c.role === "owner"} src={c.role === "owner" ? post.author_image : null} size={26} />
          <b className={`min-w-0 truncate ${c.role === "writer" ? "text-sage-deep" : "text-ink"}`}>{commentName(c, post)}</b>
          {c.role === "owner" && <OwnerMark />}
          <span className="shrink-0 text-muted">
            <TimeAgo iso={c.created_at} />
          </span>
          {(c.is_mine || isAdmin) && (
            <button type="button" onClick={() => onDelete(c.id)} className="-my-3 -mr-1.5 ml-auto flex min-h-11 items-center px-1.5 text-[13px] font-bold text-danger underline">
              지우기
            </button>
          )}
        </span>
        <span className="text-[15px] leading-normal break-words whitespace-pre-wrap">{c.body}</span>
        <span className="-my-1.5 -ml-2 flex items-center">
          <LikeButton small on={like.on} count={like.count} onClick={() => toggleLike(c)} />
          {signedIn && (
            <button type="button" aria-expanded={open} onClick={() => setReplyTo(open ? null : threadId)} className="flex min-h-11 items-center px-2 text-[13px] font-bold text-muted">
              {open ? "답글 닫기" : "답글"}
            </button>
          )}
        </span>
      </div>
    );
  }

  return (
    <section aria-labelledby="comments-title" className="overflow-hidden rounded-[22px] border-2 border-line bg-card">
      <h2 id="comments-title" className="px-4 pt-3.5 pb-2.5 font-display text-[19px] font-normal">
        댓글 <span className="font-sans text-[15px] font-bold text-muted">{count}개</span>
      </h2>
      {more > 0 && (
        <button type="button" onClick={() => setAll(true)} className="min-h-12 w-full border-t border-line font-display text-base active:!transform-none">
          댓글 더 보기 <span className="font-sans text-sm text-muted">({more}개 남음)</span>
        </button>
      )}
      {threads.length === 0 ? (
        <p className="border-t border-line px-4 py-3.5 text-sm text-muted">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line border-t border-line">
          {shown.map(({ comment, replies }) => (
            <li key={comment.id} className="flex flex-col gap-2.5 px-4 py-3">
              {row(comment, comment.id)}
              {(replies.length > 0 || replyTo === comment.id) && (
                // 답글: 들여 쓰고 연한 세로선으로 댓글과 잇는다 (한 단계만)
                <ul className="ml-1 flex flex-col gap-2.5 border-l-2 border-line pl-3">
                  {replies.map((r) => (
                    <li key={r.id}>{row(r, comment.id)}</li>
                  ))}
                  {replyTo === comment.id && (
                    <li>
                      <CommentForm autoFocus placeholder="답글 달기" onSend={async (body) => {
                        const ok = await onSend(body, comment.id);
                        if (ok) setReplyTo(null);
                        return ok;
                      }} />
                    </li>
                  )}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-line px-3 py-3">
        {signedIn ? (
          <CommentForm placeholder={placeholder} onSend={(body) => onSend(body, null)} />
        ) : (
          <a href={loginHref} className="flex min-h-12 items-center justify-center rounded-2xl bg-[#FEE500] text-base font-bold text-black/85">
            카카오로 로그인하고 댓글 달기
          </a>
        )}
      </div>
    </section>
  );
}

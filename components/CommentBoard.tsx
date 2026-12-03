"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { commentThreads, firstComments, moreCommentsLabel, repliesLabel, repliesOpen } from "@/lib/comments";
import { commentName, type PlazaComment, type PlazaPost } from "@/lib/plaza";
import { MoreMenu } from "./MoreMenu";
import { LikeButton, OwnerMark, PlazaAvatar } from "./PostParts";
import { TimeAgo } from "./TimeAgo";
import { useAutoGrow } from "./useAutoGrow";
import { useCommentLikes } from "./usePlazaLikes";

/** 답글을 쓰고 있는 자리: threadId 는 답글이 달릴 맨 위 댓글, name 은 답하는 상대의 이름 */
export type ReplyTarget = { threadId: string; name: string };

/** 댓글 칸이 늘어나는 한도: 네 줄. 그 뒤로는 칸 안에서 스크롤한다 */
const BAR_LINES = 4;

/** 접고 펴는 버튼의 꺾쇠: 접혀 있으면 아래, 펼치면 위 */
function Chevron({ up = false }: { up?: boolean }) {
  return (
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
      className={`shrink-0 transition-transform duration-150 motion-reduce:transition-none ${up ? "rotate-180" : ""}`}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/** 글 화면 안의 글자 버튼: 답글 N개 보기 · 댓글 N개 더 보기 */
const TEXT_BUTTON = "flex min-h-11 items-center gap-1 self-start pr-2 text-[14px] font-bold text-sage-deep";

/**
 * 글 아래의 댓글 목록 (ADR-035, ADR-039, ADR-040). 글과 같은 카드 안에, 얇은 선 하나 아래에 놓인다: "댓글 N개" → 댓글들.
 * - 댓글마다 카드 · 테두리 · 가로선을 두지 않는다. 댓글 사이는 여백(24px)으로만 나누고, 댓글 안의 줄 사이는 그보다 좁다.
 * - 오래된 순으로 놓는다. 처음에는 먼저 쓴 다섯 개만 보이고, 더 있으면 목록 아래의 "댓글 N개 더 보기"로 나머지를 그 아래에 잇는다
 *   (앞의 댓글과 보던 자리는 그대로다).
 * - 이름과 올린 때는 한 줄에: "익명1 · 34분 전". 글마다 익명1, 익명2 …(같은 사람은 같은 글에서 늘 같은 번호),
 *   글쓴이는 초록색 "익명(글쓴이)", 그 가게 사장님만 가게 사진 · 가게 이름 · 사장님 표시가 붙는다 (ADR-037).
 * - 내용 아래에 좋아요(엄지와 수)와 "답글". 내 댓글(관리자는 남의 댓글도)에는 이름 줄 끝의 점 세 개 메뉴에 삭제가 있다.
 * - 답글은 한 단계만이고 처음에는 접혀 있다. "답글 N개 보기"를 누르면 그 댓글의 답글을 모두 펼치고 "답글 접기"로 다시 접는다.
 *   답글은 24px 들여 쓰고 답글 사이는 16px 띄운다. 세로로 잇는 선이나 @이름은 두지 않는다.
 *   "답글"을 누르면 화면 아래 댓글 칸이 그 댓글에 답하는 칸으로 바뀐다 (CommentBar).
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
  expanded,
  onReply,
  onToggle,
  onExpand,
  onDelete,
  show,
}: {
  /** 이 댓글들이 달린 글 (글쓴이 이름과 가게 사진을 댓글에도 쓴다) */
  post: Pick<PlazaPost, "kind" | "author_name" | "author_image">;
  comments: PlazaComment[];
  /** 지운 것을 뺀 댓글 수 (답글 포함). 글의 댓글 수와 같은 수다 */
  count: number;
  signedIn: boolean;
  /** 관리자는 남의 댓글도 지울 수 있다 */
  isAdmin: boolean;
  /** 지금 답글을 쓰고 있는 자리 (없으면 null) */
  replyTo: ReplyTarget | null;
  /** 답글을 펼쳐 둔 댓글들 */
  opened: string[];
  /** "댓글 N개 더 보기"를 눌러 모두 펼쳤는가 */
  expanded: boolean;
  onReply: (target: ReplyTarget) => void;
  onToggle: (threadId: string) => void;
  onExpand: () => void;
  onDelete: (id: string) => void;
  show: (msg: string, mood?: "think") => void;
}) {
  const threads = useMemo(() => commentThreads(comments), [comments]);
  const { shown, more } = firstComments(threads, expanded);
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
            // 지우기는 점 세 개 메뉴 안에 둔다 (누르는 자리는 44px, 줄 높이는 그대로 두려고 위아래로 당긴다)
            <MoreMenu label="댓글 메뉴" items={[{ label: "삭제", danger: true, onSelect: () => onDelete(c.id) }]} className="-my-2 -mr-2.5 ml-auto shrink-0" />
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
    <section aria-labelledby="comments-title" className="flex flex-col px-4 pt-4 pb-3">
      <h3 id="comments-title" className="font-display text-[19px] font-normal">
        댓글 <span className="font-sans text-[15px] font-bold text-muted">{count}개</span>
      </h3>
      {threads.length === 0 ? (
        <p className="pt-3 pb-1 text-[15px] break-keep text-muted">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>
      ) : (
        // 댓글 사이는 선 없이 24px 여백
        <ul className="flex flex-col gap-6 pt-4">
          {shown.map(({ comment, replies }) => {
            const open = repliesOpen(comment.id, opened, replyTo?.threadId ?? null);
            return (
              <li key={comment.id} className="flex flex-col">
                {row(comment, comment.id)}
                {replies.length > 0 && (
                  // 누르는 자리(44px)가 만드는 아래 빈자리는 당겨서, 다음 댓글과의 간격이 답글 없는 댓글과 비슷하게 보이게 한다
                  <button type="button" aria-expanded={open} onClick={() => onToggle(comment.id)} className={`${TEXT_BUTTON} mt-0.5 ${open ? "" : "-mb-2"}`}>
                    <Chevron up={open} />
                    {repliesLabel(replies.length, open)}
                  </button>
                )}
                {open && replies.length > 0 && (
                  // 답글: 24px 들여 쓰고 답글 사이는 16px (한 단계만, 잇는 선 없음)
                  <ul className="flex flex-col gap-4 pt-2 pl-6">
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
      {more > 0 && (
        <button type="button" onClick={onExpand} className={`${TEXT_BUTTON} mt-4`}>
          <Chevron />
          {moreCommentsLabel(more)}
        </button>
      )}
    </section>
  );
}

/**
 * 화면 아래에 붙어 있는 댓글 칸 (ADR-039, ADR-040): 내 그림 · 글 칸 · "남기기".
 * - 글 칸은 한 줄에서 시작해 쓰는 만큼 위로 늘어난다. 네 줄까지 늘어나고 그 뒤로는 칸 안에서 위아래로 스크롤한다.
 *   지우면 다시 줄어들고, 보내기에 성공하면(onSend 가 참) 칸을 비워 한 줄로 돌아온다.
 *   네 줄의 높이는 그 칸의 실제 줄 높이와 여백으로 센다 (useAutoGrow).
 * - "남기기"는 글 칸의 오른쪽 아래에 맞춘다. 글 칸이 커져도 버튼은 커지지 않는다.
 * - 바탕은 비치지 않게 채우고, 휴대폰 아래쪽 안전 영역만큼 아래를 띄운다.
 * - 이 칸은 글 아래에 제 자리를 차지하고 있어서(화면 아래에 붙어 따라올 뿐) 마지막 댓글을 가리지 않는다.
 *   화면이 맨 아래까지 내려가 있을 때 칸이 커지면 화면도 그만큼 따라 내려간다.
 * - 댓글의 "답글"을 누르면 누구에게 답하는지 칸 위에 알려 주고 글 칸으로 들어간다. 그만두려면 ✕.
 * - 로그인하지 않았으면 글 칸 대신 카카오 로그인 버튼을 둔다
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
  /** 글 칸에 미리 적어 두는 글 (기본은 "익명으로 댓글 달기") */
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
  useAutoGrow(input, text, { maxLines: BAR_LINES, pinBottom: true });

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
              className="min-h-12 min-w-0 flex-1 resize-none rounded-2xl border-2 border-line bg-white px-3 py-2.5 text-base leading-6 break-words placeholder:text-muted"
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

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TimeAgo } from "@/components/TimeAgo";
import { useToast } from "@/components/Toast";
import { askDelete } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { formatPhone } from "@/lib/hours";
import { createClient } from "@/lib/supabase/client";
import type { AdminContent, AuthorInfo, CommunityAdminComment, CommunityAdminPost } from "@/lib/types";

/** 옥천신문: 소식·댓글 살펴보고 문제 있는 글 지우기 */
export function ContentPanel({ content, community, comments }: { content: AdminContent; community: CommunityAdminPost[]; comments: CommunityAdminComment[] }) {
  const router = useRouter();
  const { node, show } = useToast();
  const [busy, setBusy] = useState(false);
  const [revealing, setRevealing] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [revealed, setRevealed] = useState<Record<string, AuthorInfo>>({});

  async function removeCommunity(id: string) {
    if (!(await askDelete({ detail: "이 글은 되돌릴 수 없어요." }))) return;
    setBusy(true);
    const { error } = await createClient().rpc("delete_community_post", { p_post_id: id });
    setBusy(false);
    if (error) return show(errorMessage(error), "think");
    show("지웠어요.", "proud");
    router.refresh();
  }

  /** 작성자 확인은 사유를 남겨야만 된다 (글: admin_reveal_community_author, 댓글: admin_reveal_community_comment_author) */
  async function reveal(kind: "post" | "comment", id: string) {
    setBusy(true);
    const { data, error } = await (kind === "post"
      ? createClient().rpc("admin_reveal_community_author", { p_post_id: id, p_reason: reason })
      : createClient().rpc("admin_reveal_community_comment_author", { p_comment_id: id, p_reason: reason }));
    setBusy(false);
    if (error) return show(errorMessage(error), "think");
    setRevealed((cur) => ({ ...cur, [id]: data as AuthorInfo }));
    setRevealing(null);
    setReason("");
  }

  async function removeComment(id: string) {
    if (!(await askDelete({ detail: "이 댓글은 되돌릴 수 없어요." }))) return;
    setBusy(true);
    const { error } = await createClient().rpc("delete_community_comment", { p_comment_id: id });
    setBusy(false);
    if (error) return show(errorMessage(error), "think");
    show("지웠어요.", "proud");
    router.refresh();
  }

  const revealProps = {
    busy,
    reason,
    revealing,
    revealed,
    onReason: setReason,
    onOpen: (id: string) => {
      setReason("");
      setRevealing(id);
    },
    onSubmit: reveal,
  };

  async function remove(rpc: "delete_store_post" | "delete_store_comment", id: string) {
    if (!(await askDelete({ detail: "이 글은 되돌릴 수 없어요." }))) return;
    setBusy(true);
    const { error } = await (rpc === "delete_store_post"
      ? createClient().rpc(rpc, { p_post_id: id })
      : createClient().rpc(rpc, { p_comment_id: id }));
    setBusy(false);
    if (error) return show(errorMessage(error), "think");
    show("지웠어요.", "proud");
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-[22px] font-normal">동네이야기 {community.length}개</h2>
        {community.length === 0 && <Empty text="아직 올라온 글이 없어요." />}
        {community.map((p) => (
          <article key={p.id} className="flex flex-col gap-1.5 rounded-[20px] border-2 border-line bg-card px-3.5 py-3">
            <span className="text-xs text-muted"><b>{p.anon_name}</b> · <TimeAgo iso={p.created_at} /></span>
            <p className="text-[15px] leading-normal break-words whitespace-pre-wrap">{p.body}</p>
            <Reveal id={p.id} kind="post" {...revealProps} />
            <div className="flex gap-2">
              <RevealButton id={p.id} {...revealProps} />
              <button type="button" disabled={busy} onClick={() => removeCommunity(p.id)} className="min-h-10 rounded-xl border-2 border-line bg-white px-3 text-sm font-bold text-danger">지우기</button>
            </div>
          </article>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-[22px] font-normal">동네이야기 댓글 {comments.length}개</h2>
        {comments.length === 0 && <Empty text="아직 달린 댓글이 없어요." />}
        {comments.map((c) => (
          <article key={c.id} className="flex flex-col gap-1.5 rounded-[20px] border-2 border-line bg-card px-3.5 py-3">
            <span className="text-xs text-muted">
              <b>{c.name}</b> · <TimeAgo iso={c.created_at} />
            </span>
            <p className="text-[15px] leading-normal break-words whitespace-pre-wrap">{c.body}</p>
            <Link
              href={c.post_kind === "store" && c.store_id ? `/stores/${c.store_id}/posts/${c.post_id}` : `/news/${c.post_id}`}
              className="truncate rounded-xl bg-cream px-2.5 py-1.5 text-xs text-muted underline"
            >
              {c.post_kind === "store" ? `${c.store_name ?? "가게"} 소식` : "동네이야기"} · {c.post_body || "(사진 글)"}
            </Link>
            <Reveal id={c.id} kind="comment" {...revealProps} />
            <div className="flex gap-2">
              <RevealButton id={c.id} {...revealProps} />
              <button type="button" disabled={busy} onClick={() => removeComment(c.id)} className="min-h-10 rounded-xl border-2 border-line bg-white px-3 text-sm font-bold text-danger">지우기</button>
            </div>
          </article>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-[22px] font-normal">사장님 소식 {content.posts.length}개</h2>
        {content.posts.length === 0 && <Empty text="아직 올라온 소식이 없어요." />}
        {content.posts.map((p) => (
          <Row key={p.id} store={p.store_name} storeId={p.store_id} at={p.created_at} body={p.body} image={p.image_url} busy={busy} onDelete={() => remove("delete_store_post", p.id)} tag={p.kind === "notice" ? "공지" : "소식"} />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-[22px] font-normal">주민 댓글 {content.comments.length}개</h2>
        {content.comments.length === 0 && <Empty text="아직 달린 댓글이 없어요." />}
        {content.comments.map((c) => (
          <Row key={c.id} store={c.store_name} storeId={c.store_id} at={c.created_at} body={c.body} busy={busy} onDelete={() => remove("delete_store_comment", c.id)} />
        ))}
      </div>
      {node}
    </section>
  );
}

type RevealProps = {
  busy: boolean;
  reason: string;
  revealing: string | null;
  revealed: Record<string, AuthorInfo>;
  onReason: (v: string) => void;
  onOpen: (id: string) => void;
  onSubmit: (kind: "post" | "comment", id: string) => void;
};

/** 확인한 작성자 정보, 또는 사유를 적는 칸 */
function Reveal({ id, kind, busy, reason, revealing, revealed, onReason, onSubmit }: RevealProps & { id: string; kind: "post" | "comment" }) {
  const info = revealed[id];
  if (info)
    return (
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-xl bg-yellow-soft px-3 py-2 text-sm">
        <dt className="text-muted">카카오 닉네임</dt>
        <dd className="font-bold break-all">{info.nickname ?? "없음"}</dd>
        <dt className="text-muted">옥!소리 이름</dt>
        <dd className="font-bold break-all">
          {info.name ?? "등록 안 함"}
          {info.oksori_nickname ? ` (${info.oksori_nickname})` : ""}
        </dd>
        <dt className="text-muted">계정</dt>
        <dd className="break-all">{info.email ?? `이메일 없음 · ${info.account}`}</dd>
        <dt className="text-muted">전화번호</dt>
        <dd>{info.phone ? formatPhone(info.phone) : "등록 안 함"}</dd>
        <dt className="text-muted">쓴 글</dt>
        <dd>{info.post_count}개</dd>
      </dl>
    );
  if (revealing !== id) return null;
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(kind, id);
      }}
    >
      <input aria-label="확인하는 이유" autoFocus value={reason} maxLength={200} onChange={(e) => onReason(e.target.value)} placeholder="확인하는 이유 (기록에 남아요)" className="min-h-11 rounded-xl border-2 border-line bg-white px-3 text-base" />
      <button type="submit" disabled={busy || !reason.trim()} className="min-h-11 rounded-xl border-2 border-yellow-deep bg-yellow text-sm font-bold disabled:opacity-50">기록을 남기고 확인</button>
    </form>
  );
}

function RevealButton({ id, busy, revealing, revealed, onOpen }: RevealProps & { id: string }) {
  if (revealed[id] || revealing === id) return null;
  return (
    <button type="button" disabled={busy} onClick={() => onOpen(id)} className="min-h-10 rounded-xl border-2 border-line bg-white px-3 text-sm font-bold">
      작성자 확인
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-[20px] border-2 border-dashed border-line px-4 py-3 text-sm text-muted">{text}</p>;
}

function Row({ store, storeId, at, body, image, tag, busy, onDelete }: { store: string; storeId: string; at: string; body: string; image?: string | null; tag?: string; busy: boolean; onDelete: () => void }) {
  return (
    <article className="flex gap-2.5 rounded-[20px] border-2 border-line bg-card px-3.5 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xs text-muted">
          <Link href={`/stores/${storeId}`} className="font-bold underline">{store}</Link>
          {tag ? ` · ${tag}` : ""} · <TimeAgo iso={at} />
        </span>
        <p className="text-[15px] leading-normal whitespace-pre-wrap">{body}</p>
        <button type="button" disabled={busy} onClick={onDelete} className="min-h-10 self-start rounded-xl border-2 border-line bg-white px-3 text-sm font-bold text-danger">
          지우기
        </button>
      </div>
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" loading="lazy" className="size-20 shrink-0 rounded-xl object-cover" />
      )}
    </article>
  );
}

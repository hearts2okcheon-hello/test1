"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { uploadStoreImage } from "@/lib/images";
import { goBack, goBackRefreshed, pushWithLoading } from "@/lib/nav";
import { postHref } from "@/lib/posts";
import { afterPostHref } from "@/lib/submit";
import { createClient } from "@/lib/supabase/client";
import type { StorePost } from "@/lib/types";
import { BackButton } from "./BackButton";
import { Osori } from "./Osori";
import { PhotoPicker } from "./PhotoPicker";
import { SubmitButton, SubmitError, useSubmit } from "./SubmitButton";
import { useToast } from "./Toast";

const BODY_MAX = 500;

/**
 * 소식·공지 쓰기·고치기. 올리면 오늘 들어온 소식에 바로 뜬다.
 * 새 글은 버튼에 "올렸어요!"가 잠깐 보인 뒤 소통광장의 동네 이야기 줄로 간다 (방금 올린 글이 맨 위에 있다, ADR-028, ADR-035).
 * 글의 첫 줄이 제목처럼 굵게 보인다 (칸을 따로 두지 않는다).
 * 고칠 때(post 가 있음)는 그 글만 고치는 따로 된 화면이고,
 * 저장하거나 취소하면 들어온 화면(글 화면 · 소통광장 · 내 가게)으로 돌아간다 (ADR-025)
 */
export function PostComposer({ storeId, storeName, post }: { storeId: string; storeName: string; post: StorePost | null }) {
  const router = useRouter();
  const { node, show } = useToast();
  const submit = useSubmit();
  const [kind, setKind] = useState<"news" | "notice">(post?.kind ?? "news");
  const [body, setBody] = useState(post?.body ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(post?.image_url ?? null);

  function send() {
    if (submit.locked) return;
    if (!body.trim()) return show("내용을 써 주세요.", "think");
    submit.run(
      async () => {
        const supabase = createClient();
        const imageUrl = file ? await uploadStoreImage(supabase, storeId, file) : preview;
        const { error } = await supabase.rpc("save_store_post", {
          p_store_id: storeId,
          p_body: body.trim(),
          p_kind: kind,
          p_image_url: imageUrl,
          p_post_id: post?.id ?? null,
        });
        if (error) throw error;
      },
      {
        then: () => {
          if (post) return goBackRefreshed(router, postHref(storeId, post.id));
          // 쓰던 화면 자리를 소통광장으로 바꾼다 ("뒤로"를 눌러도 빈 쓰기 화면으로 돌아오지 않는다). 옮긴 다음에 새로 받아야 새 글이 보인다
          router.replace(afterPostHref("store"));
          router.refresh();
        },
      },
    );
  }

  function cancel() {
    if (post) goBack(router, postHref(storeId, post.id));
    else pushWithLoading(router, "/owner/store");
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <header className="flex items-center gap-2.5">
        {post ? <BackButton fallback={postHref(storeId, post.id)} /> : <Osori mood="talk" size={76} />}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-base text-muted">{storeName}</span>
          <h1 className="font-display text-[26px] leading-tight font-normal">{post ? "소식 고치기" : "소식·공지 올리기"}</h1>
        </div>
      </header>

      <div className="flex gap-2" role="radiogroup" aria-label="글 종류">
        {(["news", "notice"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={`min-h-16 flex-1 rounded-[20px] border-2 font-display text-xl ${kind === k ? "border-yellow-deep bg-yellow" : "border-line bg-card"}`}
          >
            {k === "news" ? "가게 소식" : "공지"}
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-lg font-bold">무슨 소식인가요?</span>
        <textarea
          value={body}
          maxLength={BODY_MAX}
          rows={7}
          onChange={(e) => setBody(e.target.value)}
          placeholder="예: 오늘 갓 만든 떡볶이 나왔어요!"
          className="w-full rounded-2xl border-2 border-line bg-white p-3.5 text-lg leading-relaxed"
        />
        <span className="flex items-start justify-between gap-3 text-sm text-muted">
          <span className="break-keep">첫 줄은 제목처럼 굵게 보여요.</span>
          <span className="shrink-0">
            {body.length} / {BODY_MAX}
          </span>
        </span>
      </label>

      {/* 사진은 선택. 글이 먼저 보이도록 사진 칸은 작게 둔다 */}
      <div className="flex items-end gap-3">
        <PhotoPicker
          preview={preview}
          label="소식 사진"
          size={88}
          camera
          hint="사진 추가"
          onPick={(f) => {
            setFile(f);
            setPreview(URL.createObjectURL(f));
          }}
        />
        {preview && (
          <button
            type="button"
            onClick={() => {
              setFile(null);
              setPreview(null);
            }}
            className="min-h-12 rounded-2xl border-2 border-line bg-card px-3.5 text-base font-bold text-danger"
          >
            사진 빼기
          </button>
        )}
      </div>

      <SubmitError message={submit.error} />
      <div className="flex gap-2">
        <button type="button" onClick={cancel} className="min-h-16 shrink-0 rounded-[22px] border-2 border-line bg-card px-4 text-lg font-bold">
          취소
        </button>
        <SubmitButton kind={post ? "save" : "post"} phase={submit.phase} className="min-h-16 flex-1 rounded-[22px] font-display text-[21px]" />
      </div>
      {node}
    </form>
  );
}

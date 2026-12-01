"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PhotoPicker } from "@/components/PhotoPicker";
import { SubmitButton, SubmitError, useSubmit } from "@/components/SubmitButton";
import { useToast } from "@/components/Toast";
import { uploadStoreImage, uploadStoryImage } from "@/lib/images";
import { goBackRefreshed } from "@/lib/nav";
import { storyHref } from "@/lib/posts";
import { afterPostHref } from "@/lib/submit";
import { createClient } from "@/lib/supabase/client";

const TITLE_MAX = 60;
const BODY_MAX = 500;

type Author = "me" | "store";

/**
 * 동네 이야기 쓰기·고치기 (ADR-012, ADR-035). 카카오 로그인한 사람만 쓴다.
 * 제목(선택) · 내용 · 사진 한 장(선택). 글에는 내 닉네임이 보인다 (닉네임이 없으면 "익명의 오소리 NNN").
 * 가게가 있는 사장님은 "가게 이름으로 작성"을 고를 수 있다: 그 글은 가게 소식으로 올라가고(제목은 내용의 첫 줄이 된다) 동네 이야기에 사장님 표시와 함께 나온다.
 * 올리면 버튼에 "올렸어요!"가 잠깐 보인 뒤 소통광장의 동네 이야기 줄로 간다 (방금 올린 글이 맨 위에 있다, ADR-028).
 * post 가 있으면 그 글을 고친다 (글쓴이 본인만, ADR-025). 저장하면 들어온 화면으로 돌아간다
 */
export function CommunityComposer({
  signedIn,
  nickname = null,
  store = null,
  post = null,
}: {
  signedIn: boolean;
  nickname?: string | null;
  /** 내 가게 (사장님일 때만) */
  store?: { id: string; name: string } | null;
  post?: { id: string; title: string | null; body: string; image_url: string | null } | null;
}) {
  const router = useRouter();
  const { node, show } = useToast();
  const submit = useSubmit();
  const [as, setAs] = useState<Author>("me");
  const [title, setTitle] = useState(post?.title ?? "");
  const [body, setBody] = useState(post?.body ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(post?.image_url ?? null);

  const asStore = !post && as === "store" && store !== null;
  // 가게 이름으로 쓰면 제목이 내용의 첫 줄로 들어가므로 그만큼 내용 칸이 줄어든다 (합쳐서 500자)
  const bodyMax = BODY_MAX - (asStore && title.trim() ? title.trim().length + 1 : 0);

  function send() {
    if (submit.locked) return;
    const t = title.trim();
    const b = body.trim();
    if (!b) return show("내용을 써 주세요.", "think");
    if (b.length > bodyMax) return show("글이 너무 길어요. 조금 줄여 주세요.", "think");
    submit.run(
      async () => {
        const supabase = createClient();
        if (asStore) {
          const imageUrl = file ? await uploadStoreImage(supabase, store.id, file) : null;
          const { error } = await supabase.rpc("save_store_post", { p_store_id: store.id, p_body: t ? `${t}\n${b}` : b, p_kind: "news", p_image_url: imageUrl, p_post_id: null });
          if (error) throw error;
          return;
        }
        let imageUrl = preview;
        if (file) {
          const { data } = await supabase.auth.getUser();
          if (!data.user) throw new Error("LOGIN_REQUIRED");
          imageUrl = await uploadStoryImage(supabase, data.user.id, file);
        }
        const { error } = post
          ? await supabase.rpc("update_community_post", { p_post_id: post.id, p_body: b, p_title: t || null, p_image_url: imageUrl })
          : await supabase.rpc("post_community", { p_body: b, p_title: t || null, p_image_url: imageUrl });
        if (error) throw error;
      },
      {
        then: () => {
          if (post) return goBackRefreshed(router, storyHref(post.id));
          router.replace(afterPostHref(asStore ? "store" : "story"));
          router.refresh();
        },
      },
    );
  }

  if (!signedIn) {
    return (
      <a href="/auth/kakao?next=/write/story" className="flex min-h-14 items-center justify-center gap-2 rounded-[22px] bg-[#FEE500] text-lg font-bold text-black/85">
        카카오로 로그인하고 글쓰기
      </a>
    );
  }

  const choices: { id: Author; label: string; name: string }[] = [
    { id: "me", label: "개인 닉네임으로 작성", name: nickname ?? "익명의 오소리" },
    { id: "store", label: "가게 이름으로 작성", name: store?.name ?? "" },
  ];

  return (
    <form
      className="flex flex-col gap-3.5 rounded-[22px] border-2 border-line bg-card p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {/* 가게가 있는 사장님만: 누구 이름으로 올릴지 고른다 (새 글을 쓸 때만) */}
      {store && !post && (
        <div className="flex flex-col gap-1.5">
          <span id="author-label" className="text-[15px] font-bold">작성자 표시</span>
          <div role="radiogroup" aria-labelledby="author-label" className="grid grid-cols-2 gap-2">
            {choices.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={as === c.id}
                onClick={() => setAs(c.id)}
                className={`flex min-h-16 min-w-0 flex-col items-start justify-center gap-0.5 rounded-2xl border-2 px-3 py-2 text-left active:!transform-none ${as === c.id ? "border-sage-deep bg-sage-soft" : "border-line bg-white"}`}
              >
                <span className="text-[13px] break-keep text-muted">{c.label}</span>
                <span className="w-full truncate text-base font-bold">{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-bold">
          제목 <span className="font-normal text-muted">(안 써도 돼요)</span>
        </span>
        <input value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="예: 산책하기 좋은 길 알려 주세요" className="min-h-12 w-full rounded-2xl border-2 border-line bg-white px-3 text-[17px]" />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-bold">내용</span>
        <textarea value={body} maxLength={bodyMax} rows={7} autoFocus={!post} onChange={(e) => setBody(e.target.value)} placeholder="우리 동네 이야기를 나눠 보세요" className="w-full rounded-2xl border-2 border-line bg-white p-3 text-[17px] leading-relaxed" />
        <span className="self-end text-[13px] text-muted">
          {body.length} / {bodyMax}
        </span>
      </label>

      {/* 사진은 선택, 한 장 */}
      <div className="flex items-end gap-3">
        <PhotoPicker
          preview={preview}
          label="글에 붙일 사진"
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

      <p className="text-[13px] leading-normal break-keep text-muted">
        {asStore
          ? `가게 이름(${store.name})으로 올라가는 가게 소식이에요. 동네 이야기와 홈의 실시간 가게소식에 보여요.`
          : nickname
            ? `글에는 내 닉네임(${nickname})이 보여요. 댓글은 글마다 익명 번호로 보여요.`
            : "닉네임을 정하지 않아 “익명의 오소리”로 보여요. 내 공간의 내 정보에서 닉네임을 정할 수 있어요."}
        {!asStore && " 문제가 있는 글은 옥천신문이 작성 계정을 확인할 수 있어요."}
      </p>
      <SubmitError message={submit.error} />
      <SubmitButton kind={post ? "save" : "post"} phase={submit.phase} disabled={!body.trim()} className="min-h-14 rounded-2xl font-display text-xl disabled:opacity-50" />
      {node}
    </form>
  );
}

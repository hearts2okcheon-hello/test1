"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { PhotoPicker } from "@/components/PhotoPicker";
import { SubmitButton, SubmitError, useSubmit } from "@/components/SubmitButton";
import { useToast } from "@/components/Toast";
import { useAutoGrow } from "@/components/useAutoGrow";
import { uploadStoryImage } from "@/lib/images";
import { goBackRefreshed } from "@/lib/nav";
import { storyAuthors, type StoryAuthor } from "@/lib/plaza";
import { STORY_TITLE_MAX, storyHref } from "@/lib/posts";
import { afterPostHref } from "@/lib/submit";
import { createClient } from "@/lib/supabase/client";

const BODY_MAX = 500;

/** 칸 이름과 글자 수를 한 줄에: 왼쪽에 이름, 오른쪽에 "쓴 수/쓸 수 있는 수" */
function FieldHead({ label, note, count, max }: { label: string; note?: string; count: number; max: number }) {
  return (
    <span className="flex items-baseline justify-between gap-2">
      <span className="text-[15px] font-bold group-focus-within:text-sage-deep">
        {label}
        {note && <span className="font-normal text-muted"> {note}</span>}
      </span>
      <span className={`text-[13px] tabular-nums ${count >= max ? "font-bold text-danger" : "text-muted"}`}>
        {count}/{max}
      </span>
    </span>
  );
}

/**
 * 동네 이야기 쓰기·고치기 (ADR-012, ADR-035, ADR-039). 카카오 로그인한 사람만 쓴다.
 * 한 장의 종이처럼 위에서부터: 제목(선택, 밑줄 칸) → 내용(쓰는 만큼 아래로 늘어나는 칸) → 사진 한 장(선택) → 작성자 표시 → 올리기.
 * 작성자 표시는 "익명으로 작성"(기본값) · "개인 닉네임으로 작성" 둘이고, 고른 쪽 아래에 글에 보일 이름을 적어 준다.
 * 가게 이름으로 쓰는 글은 여기서 쓰지 않는다: 사장님은 "가게 소식·공지"로 쓰고 그 글은 사장님 소식 줄에 나온다.
 * 올리면 버튼에 "올렸어요!"가 잠깐 보인 뒤 소통광장의 동네 이야기 줄로 간다 (방금 올린 글이 맨 위에 있다, ADR-028).
 * post 가 있으면 그 글을 고친다 (글쓴이 본인만, ADR-025). 작성자 표시는 올린 뒤에는 바꾸지 못한다. 저장하면 들어온 화면으로 돌아간다
 */
export function CommunityComposer({
  signedIn,
  nickname = null,
  post = null,
}: {
  signedIn: boolean;
  /** 내 정보에 적은 닉네임 (없으면 닉네임으로는 쓸 수 없다) */
  nickname?: string | null;
  post?: { id: string; title: string | null; body: string; image_url: string | null; author_name: string } | null;
}) {
  const router = useRouter();
  const { node, show } = useToast();
  const submit = useSubmit();
  const [author, setAuthor] = useState<StoryAuthor>("anonymous");
  const [title, setTitle] = useState(post?.title ?? "");
  const [body, setBody] = useState(post?.body ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(post?.image_url ?? null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  useAutoGrow(bodyRef, body);

  // 예전에 60자까지 적은 제목을 고칠 때는 그 길이까지 둔다 (자르지 않는다)
  const titleMax = Math.max(STORY_TITLE_MAX, post?.title?.length ?? 0);
  const choices = storyAuthors(nickname);

  function send() {
    if (submit.locked) return;
    const t = title.trim();
    const b = body.trim();
    if (!b) return show("내용을 써 주세요.", "think");
    if (b.length > BODY_MAX) return show("글이 너무 길어요. 조금 줄여 주세요.", "think");
    submit.run(
      async () => {
        const supabase = createClient();
        let imageUrl = preview;
        if (file) {
          const { data } = await supabase.auth.getUser();
          if (!data.user) throw new Error("LOGIN_REQUIRED");
          imageUrl = await uploadStoryImage(supabase, data.user.id, file);
        }
        const { error } = post
          ? await supabase.rpc("update_community_post", { p_post_id: post.id, p_body: b, p_title: t || null, p_image_url: imageUrl })
          : await supabase.rpc("post_community", { p_body: b, p_title: t || null, p_image_url: imageUrl, p_anonymous: author === "anonymous" });
        if (error) throw error;
      },
      {
        then: () => {
          if (post) return goBackRefreshed(router, storyHref(post.id));
          router.replace(afterPostHref("story"));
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

  return (
    <form
      className="flex flex-col rounded-[22px] border-2 border-line bg-card"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div className="flex flex-col gap-4 px-4 pt-4 pb-4">
        {/* 제목: 밑줄 한 줄. 칸에 들어가면 밑줄과 이름이 초록으로 바뀐다 */}
        <label className="group flex flex-col">
          <FieldHead label="제목" note="(선택)" count={title.length} max={titleMax} />
          <input
            value={title}
            maxLength={titleMax}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="제목을 적어 주세요"
            className="min-h-12 w-full border-b-2 border-line bg-transparent text-lg font-bold placeholder:font-normal placeholder:text-muted focus:border-sage-deep focus-visible:outline-none"
          />
        </label>

        {/* 내용: 테두리 없이 쓰는 만큼 아래로 늘어난다 */}
        <label className="group flex flex-col gap-1.5">
          <FieldHead label="내용" count={body.length} max={BODY_MAX} />
          <textarea
            ref={bodyRef}
            value={body}
            maxLength={BODY_MAX}
            rows={6}
            autoFocus={!post}
            onChange={(e) => setBody(e.target.value)}
            placeholder="우리 동네 이야기를 나눠 보세요"
            className="min-h-[164px] w-full resize-none bg-transparent text-[17px] leading-relaxed placeholder:text-muted focus-visible:outline-none"
          />
        </label>

        {/* 사진은 선택, 한 장 */}
        <div className="flex items-center gap-3">
          <PhotoPicker
            preview={preview}
            label="글에 붙일 사진"
            size={76}
            camera
            hint="사진 추가"
            onPick={(f) => {
              setFile(f);
              setPreview(URL.createObjectURL(f));
            }}
          />
          {preview ? (
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPreview(null);
              }}
              className="min-h-12 rounded-2xl border-2 border-line bg-white px-3.5 text-base font-bold text-danger"
            >
              사진 빼기
            </button>
          ) : (
            <span className="text-[14px] leading-snug break-keep text-muted">사진은 안 붙여도 돼요. 한 장까지 붙일 수 있어요.</span>
          )}
        </div>
      </div>

      {/* 작성자 표시: 새 글을 쓸 때만 고른다. 고른 쪽 아래에 글에 보일 이름을 적어 준다 */}
      <div className="flex flex-col gap-2 border-t-2 border-line px-4 pt-4">
        <span id="author-label" className="text-[15px] font-bold">
          작성자 표시
        </span>
        {post ? (
          <p className="text-[15px] leading-normal break-keep text-muted">
            이 글은 <b className="text-ink">{post.author_name}</b>(으)로 올라가 있어요. 작성자 표시는 올린 뒤에는 바꿀 수 없어요.
          </p>
        ) : (
          <div role="radiogroup" aria-labelledby="author-label" className="flex flex-col gap-2">
            {choices.map((c) => {
              const on = author === c.id;
              return (
                <label
                  key={c.id}
                  className={`flex min-h-16 items-center gap-3 rounded-2xl border-2 px-3.5 py-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sage-deep ${
                    c.disabled ? "border-dashed border-line bg-transparent" : on ? "cursor-pointer border-sage-deep bg-sage-soft" : "cursor-pointer border-line bg-white"
                  }`}
                >
                  <input type="radio" name="story-author" value={c.id} checked={on} disabled={c.disabled} onChange={() => setAuthor(c.id)} className="sr-only" />
                  <span aria-hidden className={`flex size-[22px] shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-sage-deep bg-card" : "border-line-strong bg-card"}`}>
                    {on && <span className="size-2.5 rounded-full bg-sage-deep" />}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className={`text-base font-bold ${c.disabled ? "text-muted" : ""}`}>{c.label}</span>
                    <span className={`text-[14px] leading-snug break-keep text-muted ${c.disabled ? "" : "truncate"}`}>{c.name}</span>
                  </span>
                </label>
              );
            })}
          </div>
        )}

        {/* 누르면 그 자리에서 펼쳐진다 */}
        <details className="group/info">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[14px] font-bold text-sage-deep [&::-webkit-details-marker]:hidden">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5.5" />
              <path d="M12 7.6v.1" />
            </svg>
            작성자 표시 및 운영 안내
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="transition-transform duration-150 group-open/info:rotate-180 motion-reduce:transition-none">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </summary>
          <ul className="flex list-disc flex-col gap-1.5 pb-2 pl-5 text-[14px] leading-normal break-keep text-muted">
            <li>익명으로 작성하면 글에 &ldquo;익명&rdquo;으로만 보여요.</li>
            <li>개인 닉네임으로 작성하면 내 정보에 적은 닉네임이 글에 보여요.</li>
            <li>댓글은 글마다 익명1, 익명2 …로 보여요. 글쓴이가 단 댓글에는 (글쓴이)가 붙어요.</li>
            <li>욕설 · 비방 · 광고처럼 문제가 있는 글은 옥천신문이 지울 수 있고, 필요하면 작성 계정을 확인할 수 있어요.</li>
          </ul>
        </details>
      </div>

      <div className="flex flex-col gap-2 px-4 pt-1 pb-4">
        <SubmitError message={submit.error} />
        <SubmitButton kind={post ? "save" : "post"} phase={submit.phase} disabled={!body.trim()} className="min-h-14 rounded-2xl font-display text-xl disabled:opacity-50" />
      </div>
      {node}
    </form>
  );
}

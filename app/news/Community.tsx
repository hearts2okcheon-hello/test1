"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { practiceDone, usePractice } from "@/components/practice";
import { SubmitButton, SubmitError, useSubmit } from "@/components/SubmitButton";
import { useToast } from "@/components/Toast";
import { useAutoGrow } from "@/components/useAutoGrow";
import { uploadStoryImage } from "@/lib/images";
import { goBackRefreshed } from "@/lib/nav";
import { storyAuthors, storyNotice, type StoryAuthor } from "@/lib/plaza";
import { STORY_TITLE_MAX, storyHref } from "@/lib/posts";
import { afterPostHref } from "@/lib/submit";
import { createClient } from "@/lib/supabase/client";
import { PRACTICE_BODY } from "@/lib/tour";

const BODY_MAX = 500;
/** 제목의 글자 수는 한도에 가까워졌을 때(열 글자가 남았을 때)부터만 보여 준다 */
const TITLE_HINT_FROM = STORY_TITLE_MAX - 10;

/**
 * 동네이야기 쓰기·고치기 (ADR-012, ADR-035, ADR-039, ADR-040). 카카오 로그인한 사람만 쓴다.
 * 문서처럼 쓰는 한 장: 흰 바탕의 한 칸 안에 위에서부터
 *   제목("제목 (선택)", 내용보다 크고 굵게) → 얇은 선 → 내용(테두리 없이 넉넉한 칸, 쓰는 만큼 아래로 늘어난다)
 *   → 사진 줄(왼쪽 "사진 추가", 오른쪽 글자 수 "0 / 500") → 얇은 선 → 작성자 표시 → 안내문 → 올리기.
 * 칸마다 네모 테두리를 두지 않는다. 사진은 선택이고 한 장: 붙이면 사진 줄 위에 작게 보이고 "사진 빼기"로 뺀다.
 * 작성자 표시는 세로로 놓인 두 줄("익명으로 작성"(기본값) · "개인 닉네임으로 작성")이고, 줄마다 바로 아래에 글에 실제로 보일 이름을 적는다.
 * 줄 어디를 눌러도 고를 수 있다. 그 아래의 안내문은 줄이거나 따로 펼치는 글로 숨기지 않고 모두 보여 준다.
 * 가게 이름으로 쓰는 글은 여기서 쓰지 않는다: 사장님은 "가게 소식·공지"로 쓰고 그 글은 사장님 소식 줄에 나온다.
 * 올리기 버튼은 화면 아래에 붙이지 않고 내용 맨 아래에 둔다. 내용을 써야 눌리고, 올리는 동안에는 버튼 안에서 알려 주며 두 번 올라가지 않는다.
 * 올리면 "올렸어요!"가 잠깐 보인 뒤 소통광장의 동네이야기 줄로 간다 (방금 올린 글이 맨 위에 있다, ADR-028).
 * post 가 있으면 그 글을 고친다 (글쓴이 본인만, ADR-025). 작성자 표시는 올린 뒤에는 바꾸지 못한다. 저장하면 들어온 화면으로 돌아간다.
 * 동네이야기 체험(ADR-045) 중에는 올리지 않는다: 올리기는 연습 성공만 알리고, 내용이 비어 있으면 예시 문장을 채우며,
 * 연습이 끝나면 연습 전의 칸으로 되돌린다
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

  // 연습: 시작할 때의 칸을 적어 두었다가 끝나면 되돌린다. 내용 다음 단계로 넘어올 때 비어 있으면 예시를 채운다
  const practice = usePractice("story");
  const practicing = practice !== null && !post;
  const before = useRef<{ title: string; body: string; author: StoryAuthor } | null>(null);
  useEffect(() => {
    if (post) return;
    if (practice && !before.current) before.current = { title, body, author };
    if ((practice === "author" || practice === "post") && !body.trim()) setBody(PRACTICE_BODY);
    if (!practice && before.current) {
      setTitle(before.current.title);
      setBody(before.current.body);
      setAuthor(before.current.author);
      before.current = null;
    }
    // 단계가 바뀔 때만 본다
  }, [practice]);

  function send() {
    if (submit.locked) return;
    const t = title.trim();
    const b = body.trim();
    if (!b) return show("내용을 써 주세요.", "think");
    if (b.length > BODY_MAX) return show("글이 너무 길어요. 조금 줄여 주세요.", "think");
    // 연습 중에는 올리지 않는다
    if (practicing) return practiceDone();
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
      {/* 제목: 테두리 없는 한 줄. 칸에 들어가 있으면 아래의 얇은 선이 초록으로 바뀐다 */}
      <div className="group/title flex flex-col px-4 pt-2">
        <span className="flex items-center gap-2">
          <label className="sr-only" htmlFor="story-title">
            제목 (안 써도 돼요)
          </label>
          <input
            id="story-title"
            value={title}
            maxLength={titleMax}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="제목 (선택)"
            className="min-h-12 min-w-0 flex-1 bg-transparent text-[19px] font-bold placeholder:font-normal placeholder:text-muted focus-visible:outline-none"
          />
          {title.length >= TITLE_HINT_FROM && (
            <span className={`shrink-0 text-[13px] tabular-nums ${title.length >= titleMax ? "font-bold text-danger" : "text-muted"}`}>
              {title.length} / {titleMax}
            </span>
          )}
        </span>
        <span aria-hidden className="h-px bg-line group-focus-within/title:bg-sage-deep" />
      </div>

      {/* 내용: 테두리 없이 넉넉한 칸. 쓰는 만큼 아래로 늘어난다. 그 아래 사진 줄까지가 한 묶음이다 */}
      <div className="group/body flex flex-col px-4 pt-3">
        <label className="sr-only" htmlFor="story-body">
          내용
        </label>
        <textarea
          id="story-body"
          data-tour="story-body"
          ref={bodyRef}
          value={body}
          maxLength={BODY_MAX}
          rows={7}
          autoFocus={!post}
          onChange={(e) => setBody(e.target.value)}
          placeholder="우리 동네 이야기를 자유롭게 나눠 보세요."
          className="min-h-[190px] w-full resize-none bg-transparent text-[17px] leading-relaxed break-words break-keep placeholder:text-muted focus-visible:outline-none"
        />

        {/* 붙인 사진 (한 장): 작게 보여 주고, 빼는 버튼을 곁에 둔다 */}
        {preview && (
          <span className="flex items-end gap-2 pt-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="글에 붙인 사진" className="size-[76px] rounded-xl border border-line bg-sand object-cover" />
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPreview(null);
              }}
              className="min-h-11 rounded-xl px-2 text-[15px] font-bold text-danger"
            >
              사진 빼기
            </button>
          </span>
        )}

        {/* 사진 줄: 왼쪽에 사진 추가, 오른쪽에 내용의 글자 수 */}
        <span className="flex items-center">
          <label className="-ml-1.5 flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-1.5 text-[15px] font-bold text-sage-deep has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sage-deep">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 8.5h3.2l1.5-2.3h6.6l1.5 2.3H20V19H4z" />
              <circle cx="12" cy="13.5" r="3.2" />
            </svg>
            {preview ? "사진 바꾸기" : "사진 추가"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setFile(f);
                  setPreview(URL.createObjectURL(f));
                }
                e.target.value = "";
              }}
            />
          </label>
          <span className={`ml-auto text-[13px] tabular-nums ${body.length >= BODY_MAX ? "font-bold text-danger" : "text-muted"}`}>
            {body.length} / {BODY_MAX}
          </span>
        </span>
        <span aria-hidden className="h-px bg-line group-focus-within/body:bg-sage-deep" />
      </div>

      {/* 작성자 표시: 새 글을 쓸 때만 고른다. 줄마다 바로 아래에 글에 실제로 보일 이름을 적는다 */}
      <div className="flex flex-col gap-2 px-4 pt-4">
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
                  data-tour={c.disabled ? undefined : `story-author-${c.id}`}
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

        {/* 안내문은 늘 모두 보여 준다 (고른 작성자 표시에 따라 첫 문장만 달라진다) */}
        <p className="text-[13px] leading-normal break-keep text-muted">{post ? "댓글은 글마다 익명1, 익명2 …로 보여요. 문제가 있는 글은 옥천신문이 작성 계정을 확인할 수 있어요." : storyNotice(author, nickname)}</p>
      </div>

      <div className="flex flex-col gap-2 px-4 pt-3 pb-4">
        <SubmitError message={submit.error} />
        <div data-tour="story-post" className="flex flex-col">
          <SubmitButton kind={post ? "save" : "post"} phase={submit.phase} disabled={!body.trim()} className="min-h-14 rounded-2xl font-display text-xl disabled:opacity-50" />
        </div>
      </div>
      {node}
    </form>
  );
}

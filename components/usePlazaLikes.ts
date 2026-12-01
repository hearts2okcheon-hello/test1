"use client";

import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/errors";
import type { PlazaComment, PlazaPost } from "@/lib/plaza";
import { createClient, ensureSession } from "@/lib/supabase/client";

type Likeable = { id: string; like_count: number; liked_by_me: boolean };
type Show = (msg: string, mood?: "think") => void;
type Supabase = ReturnType<typeof createClient>;

/**
 * 공감(좋아요): 누르는 즉시 화면에 반영하고, 저장은 뒤에서 차례로 한다. 실패하면 되돌리고 알린다.
 * 로그인하지 않은 사람도 누를 수 있다 (익명 세션을 만든다). items 를 새로 받으면 서버가 준 값으로 돌아간다
 */
function useLikes<T extends Likeable>(items: T[], save: (supabase: Supabase, item: T, on: boolean) => PromiseLike<{ error: unknown }>, show: Show) {
  const [likes, setLikes] = useState<Record<string, { on: boolean; count: number }>>({});
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => setLikes({}), [items]);

  const likeOf = (item: Likeable) => likes[item.id] ?? { on: item.liked_by_me, count: item.like_count };

  function toggleLike(item: T) {
    const cur = likeOf(item);
    const next = { on: !cur.on, count: Math.max(0, cur.count + (cur.on ? -1 : 1)) };
    setLikes((m) => ({ ...m, [item.id]: next }));
    queue.current = queue.current.then(async () => {
      try {
        const supabase = createClient();
        await ensureSession(supabase);
        const { error } = await save(supabase, item, next.on);
        if (error) throw error;
      } catch (e) {
        setLikes((m) => ({ ...m, [item.id]: cur }));
        show(errorMessage(e), "think");
      }
    });
  }
  return { likeOf, toggleLike };
}

/** 동네 이야기 글의 공감. 주민 글과 사장님 글은 공감을 적는 곳이 다르다 (toggle_community_like · toggle_post_like) */
export function usePlazaLikes<T extends Likeable & Pick<PlazaPost, "kind">>(posts: T[], show: Show) {
  return useLikes(posts, (supabase, p, on) => supabase.rpc(p.kind === "store" ? "toggle_post_like" : "toggle_community_like", { p_post_id: p.id, p_on: on }), show);
}

/** 댓글 좋아요 (toggle_comment_like) */
export function useCommentLikes(comments: PlazaComment[], show: Show) {
  return useLikes(comments, (supabase, c, on) => supabase.rpc("toggle_comment_like", { p_comment_id: c.id, p_on: on }), show);
}

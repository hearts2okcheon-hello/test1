"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * 글 칸(textarea)의 높이를 내용에 맞춘다: 쓰는 만큼 아래로 늘어나고, 지우면 다시 줄어든다.
 * 가장 낮은 높이는 그 칸의 min-height 가 정한다. max(px)를 주면 거기까지만 늘어나고 그 뒤로는 칸 안에서 스크롤한다
 */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string, max?: number) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 줄어들 때도 맞추려면 높이를 먼저 풀고 다시 잰다
    el.style.height = "auto";
    const border = el.offsetHeight - el.clientHeight;
    const full = el.scrollHeight + border;
    const over = max !== undefined && full > max;
    el.style.height = `${over ? max : full}px`;
    el.style.overflowY = over ? "auto" : "hidden";
  }, [ref, value, max]);
}

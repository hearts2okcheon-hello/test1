"use client";

import { useLayoutEffect, type RefObject } from "react";
import { fieldHeight, maxFieldHeight } from "@/lib/autogrow";

/**
 * 글 칸(textarea)의 높이를 내용에 맞춘다: 쓰는 만큼 늘어나고, 지우면 다시 줄어든다 (ADR-039, ADR-040).
 * 가장 낮은 높이는 그 칸의 min-height 가 정한다.
 * - maxLines 를 주면 그 줄 수까지만 늘어나고 그 뒤로는 칸 안에서 스크롤한다.
 *   줄 수는 그 칸의 실제 줄 높이 · 안쪽 여백 · 테두리로 센다 (lib/autogrow).
 * - pinBottom 이면, 화면이 맨 아래까지 내려가 있을 때 칸이 커져도 맨 아래에 그대로 붙어 있게 한다
 *   (화면 아래에 붙은 댓글 칸이 커지면서 마지막 댓글을 가리지 않는다)
 */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string, { maxLines, pinBottom = false }: { maxLines?: number; pinBottom?: boolean } = {}) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const page = document.documentElement;
    const atBottom = pinBottom && window.innerHeight + window.scrollY >= page.scrollHeight - 2;
    const inner = el.scrollTop;

    // 줄어들 때도 맞추려면 높이를 먼저 풀고 다시 잰다
    el.style.height = "auto";
    const style = getComputedStyle(el);
    const border = el.offsetHeight - el.clientHeight;
    const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
    const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const max = maxLines ? maxFieldHeight(line, padding, border, maxLines) : null;
    const { height, scroll } = fieldHeight(el.scrollHeight + border, max);
    el.style.height = `${height}px`;
    el.style.overflowY = scroll ? "auto" : "hidden";
    // 높이를 풀었다 다시 잡는 동안 칸 안의 스크롤 자리가 바뀌지 않게 한다 (쓰던 줄이 그대로 보인다)
    if (scroll) el.scrollTop = inner;

    if (atBottom) window.scrollTo({ top: page.scrollHeight });
  }, [ref, value, maxLines, pinBottom]);
}

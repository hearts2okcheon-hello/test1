"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { NEAR_MESSAGE, SORTS, SORT_LABEL, type SortId } from "@/lib/near";
import type { StatusFilter } from "@/lib/storeFilter";
import { StatusSelect } from "./StatusSelect";
import { useToast } from "./Toast";
import { pickSort, useNearby } from "./useNearby";

/**
 * 가게 놓는 순서 고르기: 기본 순 · 가까운 순 (ADR-041).
 * 가까운 순을 누르면 그때 위치를 묻고, 허용하면 가까운 가게부터 놓이며 가게마다 거리가 보인다.
 * 기본 순으로 돌아가면 내 자리를 잊는다. 고른 순서는 홈과 가게 목록이 함께 쓴다 (components/useNearby)
 */
export function SortTabs() {
  const { sort, locating } = useNearby();
  const { node, show } = useToast();
  // 오소리의 말은 화면 맨 위층(body)에 띄운다: 옆으로 넘기는 홈 화면 안에서도 제자리에 뜬다
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function choose(next: SortId) {
    const said = await pickSort(next);
    if (said) show(NEAR_MESSAGE[said], said === "on" ? "smile" : "think", undefined, 5000);
  }

  return (
    <>
      {/* 바탕 줄 안에 두 칸. 누르는 자리는 줄 높이(44px)를 다 쓰고, 고른 칸에만 테두리와 색이 든다 */}
      <div role="group" aria-label="가게 놓는 순서" className="inline-flex h-11 shrink-0 rounded-full bg-sand font-display text-[15px]">
        {SORTS.map((s) => {
          const on = s === sort;
          const busy = s === "near" && locating;
          return (
            <button key={s} type="button" aria-pressed={on} aria-busy={busy || undefined} onClick={() => void choose(s)} className="flex h-11 items-center rounded-full px-px first:pl-1 last:pr-1">
              <span
                className={`flex h-9 items-center rounded-full border-2 px-3 whitespace-nowrap ${on ? "border-sage-deep bg-sage-soft text-sage-deep" : "border-transparent"} ${busy ? "animate-pulse motion-reduce:animate-none" : ""}`}
              >
                {SORT_LABEL[s]}
              </span>
              {busy && <span className="sr-only"> (내 위치를 찾는 중)</span>}
            </button>
          );
        })}
      </div>
      {ready && createPortal(node, document.body)}
    </>
  );
}

/**
 * 목록 위의 고르기 줄: 순서(기본 순 · 가까운 순)와 상태(전체 · 영업중 · 휴무중 · 외출중).
 * 좁은 화면에서는 제목 줄 아래에 한 줄을 다 쓰고(왼쪽 순서, 오른쪽 상태), 넓은 화면에서는 제목과 같은 줄에 놓인다.
 * 쓰는 쪽의 줄은 flex flex-wrap 이고, 이 줄을 맨 뒤에 둔다
 */
export function ListControls({ status, onStatus }: { status: StatusFilter; onStatus: (next: StatusFilter) => void }) {
  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
      <SortTabs />
      {/* 아주 좁은 화면에서 줄이 넘치면 상태 고르기만 아래 줄 오른쪽으로 내려간다 */}
      <span className="ml-auto flex shrink-0">
        <StatusSelect value={status} onChange={onStatus} />
      </span>
    </div>
  );
}

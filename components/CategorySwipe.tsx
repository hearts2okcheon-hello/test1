"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { HOME_TABS, listHref, neighborHomeTab, type HomeTabId } from "@/lib/homeTabs";
import { swipeLock } from "@/lib/swipe";
import { TabIcon, categoryTabClass } from "./CategoryTab";

const MIN_DX = 70;
// 넘긴 뒤 새 목록이 들어올 방향
let enterFrom: "left" | "right" | null = null;

/**
 * 가게 목록 위의 분류 줄. 홈의 탭 줄과 같은 탭 · 같은 모양이다 (전체 · 식당 · 카페·디저트 · 미용 … — ADR-049).
 * 줄에서 눌러 바꾸거나, 화면을 옆으로 밀어 앞뒤 탭으로 넘긴다.
 * narrowed 는 그 탭 안의 한 분류만 보고 있을 때(홈의 "한식 더 보기"): 켜진 탭을 누르면 그 탭의 가게를 모두 본다
 */
export function CategorySwipe({ current, narrowed = false }: { current: HomeTabId; narrowed?: boolean }) {
  const router = useRouter();
  const row = useRef<HTMLDivElement>(null);

  // 지금 카테고리가 줄 가운데에 오게 하고, 밀어서 왔으면 미끄러져 들어온다
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
    const from = enterFrom;
    enterFrom = null;
    const list = document.getElementById("store-list");
    if (!from || !list || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cls = from === "right" ? "ok-slide-in-right" : "ok-slide-in-left";
    list.classList.add(cls);
    const done = () => list.classList.remove(cls);
    list.addEventListener("animationend", done, { once: true });
    return done;
  }, [current]);

  // 이웃 카테고리를 미리 받아 둔다
  useEffect(() => {
    for (const dir of [-1, 1] as const) {
      const to = neighborHomeTab(current, dir);
      if (to) router.prefetch(listHref(to));
    }
  }, [current, router]);

  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    let locked: boolean | null = null;

    function onStart(e: TouchEvent) {
      locked = null;
      const el = e.target as Element | null;
      // 카테고리 줄처럼 옆으로 넘기는 곳, 입력칸, 창 안에서는 넘기지 않는다
      start = e.touches.length !== 1 || el?.closest("input, textarea, [role=dialog], [data-no-swipe]") ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    function onMove(e: TouchEvent) {
      if (!start || locked !== null) return;
      locked = swipeLock(e.touches[0].clientX - start.x, e.touches[0].clientY - start.y);
    }
    function onEnd(e: TouchEvent) {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const wasLocked = locked;
      start = null;
      locked = null;
      if (!wasLocked || Math.abs(dx) < MIN_DX) return;
      const to = neighborHomeTab(current, dx < 0 ? 1 : -1);
      if (!to) return;
      enterFrom = dx < 0 ? "right" : "left";
      router.replace(listHref(to), { scroll: false });
    }

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
    };
  }, [current, router]);

  return (
    <nav aria-label="카테고리" className="-mx-5">
      <div ref={row} data-no-swipe className="ok-scroll-x relative flex gap-1 overflow-x-auto px-5 pb-1">
        {HOME_TABS.map((t) => {
          const on = t.id === current;
          return (
            <Link
              key={t.id}
              href={listHref(t.id)}
              replace
              scroll={false}
              // 한 분류만 보고 있을 때는 이 탭의 주소(묶음 전체)가 지금 화면과 다르다: "지금 화면"이 아니라 "켜진 것"으로만 알린다
              aria-current={on ? (narrowed ? "true" : "page") : undefined}
              className={categoryTabClass(on)}
            >
              <TabIcon id={t.id} />
              {t.name}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

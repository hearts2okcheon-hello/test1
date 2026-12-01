"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NAV_START, navLoading, noteArrival, type NavLoadingPlan } from "@/lib/nav";
import { LoadingGauge } from "./LoadingGauge";
import { PageSkeleton } from "./Skeleton";
import { SkeletonTarget } from "./SkeletonParts";

const SHOW_AFTER_MS = 500; // 금방 넘어가는 화면에서는 로딩 창을 띄우지 않는다
const MIN_VISIBLE_MS = 600;
const GIVE_UP_MS = 10000; // 이동이 실패해도 화면이 막히지 않게
// 뼈대는 누르자마자 보여 주되, 기억해 둔 화면처럼 곧바로 바뀔 때는 띄우지 않는다 (깜빡임 방지)
const SKELETON_AFTER_MS = 150;

type Bridge = Extract<NavLoadingPlan, { kind: "skeleton" }> & { from: string };

/**
 * 화면을 옮기는 동안 지금 보는 화면 위에 띄운다 (ADR-031).
 * 뼈대가 있는 화면(lib/skeleton)으로 들어갈 때는 그 화면의 뼈대를, 그 밖의 화면으로 갈 때는 오소리 로딩 창을 띄운다.
 * 뼈대는 그 화면의 loading.tsx 가 이어받는다: 주소가 바뀌는 순간 여기서 띄운 것은 사라지고 같은 모양의 뼈대가 그 자리에 있다.
 * 그래서 뼈대에는 최소 표시 시간을 두지 않는다 (다 받아 오면 바로 실제 화면이다)
 */
export function NavLoading() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const here = `${pathname}?${search}`;
  const [visible, setVisible] = useState(false);
  const [bridge, setBridge] = useState<Bridge | null>(null);
  const timers = useRef({ pending: false, shownAt: 0, show: 0, giveUp: 0, hide: 0, bridge: 0, bridgeGiveUp: 0 });
  const at = useRef(here);
  at.current = here;

  function finish() {
    const t = timers.current;
    // 뼈대: 주소가 바뀌었으니 바로 치운다
    window.clearTimeout(t.bridge);
    window.clearTimeout(t.bridgeGiveUp);
    setBridge(null);
    if (!t.pending) return;
    t.pending = false;
    window.clearTimeout(t.show);
    window.clearTimeout(t.giveUp);
    if (!t.shownAt) return;
    t.hide = window.setTimeout(() => {
      t.shownAt = 0;
      setVisible(false);
    }, Math.max(0, MIN_VISIBLE_MS - (Date.now() - t.shownAt)));
  }

  useEffect(() => {
    function begin() {
      const t = timers.current;
      if (t.pending) return;
      t.pending = true;
      window.clearTimeout(t.hide);
      if (!t.shownAt) {
        t.show = window.setTimeout(() => {
          t.shownAt = Date.now();
          setVisible(true);
        }, SHOW_AFTER_MS);
      }
      t.giveUp = window.setTimeout(finish, GIVE_UP_MS);
    }

    function beginSkeleton(plan: Extract<NavLoadingPlan, { kind: "skeleton" }>) {
      const t = timers.current;
      const from = at.current;
      window.clearTimeout(t.bridge);
      window.clearTimeout(t.bridgeGiveUp);
      t.bridge = window.setTimeout(() => {
        // 그 사이에 이미 화면이 바뀌었으면 띄우지 않는다
        if (at.current === from) setBridge({ ...plan, from });
      }, SKELETON_AFTER_MS);
      t.bridgeGiveUp = window.setTimeout(() => setBridge(null), GIVE_UP_MS);
    }

    function start(href: string) {
      const plan = navLoading(href, window.location.href);
      if (plan.kind === "osori") begin();
      if (plan.kind === "skeleton") beginSkeleton(plan);
    }

    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      // 여기서 미리 띄운 뼈대 안의 링크는 눌리지 않는다 (아래 onClickCapture)
      if (a.closest("[data-nav-skeleton]")) return;
      start(a.href);
    }

    function onNavStart(e: Event) {
      const href = (e as CustomEvent<string>).detail;
      if (typeof href === "string") start(href);
    }

    document.addEventListener("click", onClick);
    window.addEventListener(NAV_START, onNavStart);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener(NAV_START, onNavStart);
    };
  }, []);

  useEffect(() => {
    // "뒤로"가 앱 안의 앞 화면으로 돌아갈 수 있는지 알 수 있게, 화면을 옮긴 것을 세어 둔다 (lib/nav)
    noteArrival(here);
    finish();
  }, [here]);

  return (
    <>
      {/* 가는 화면의 뼈대. 주소가 바뀐 그 순간부터는 그리지 않는다 (그 화면의 loading.tsx 나 실제 화면이 바로 보인다).
          주소가 아직 앞 화면이라, 이 안의 뒤로 가기 · 탭은 눌러도 아무 일이 없게 한다 (잠깐 뒤 loading.tsx 의 뼈대에서는 눌린다) */}
      {bridge && bridge.from === here && (
        <div
          data-nav-skeleton={bridge.view}
          onClickCapture={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="fixed inset-0 z-[60] overflow-hidden overscroll-contain bg-paper"
        >
          {/* 화면 틀(app/layout.tsx 의 ok-shell)과 같은 폭으로 놓는다 */}
          <div className="ok-shell mx-auto flex min-h-dvh max-w-[480px] flex-col">
            <SkeletonTarget.Provider value={bridge}>
              <PageSkeleton view={bridge.view} />
            </SkeletonTarget.Provider>
          </div>
        </div>
      )}

      {visible ? (
        <div role="status" aria-live="polite" className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/20 px-6">
          <span className="sr-only">오늘 소식을 모으고 있어요</span>
          <div className="ok-pop w-full max-w-[320px] rounded-[28px] border-2 border-line bg-card px-5 pt-3 pb-5 shadow-lg">
            <LoadingGauge />
          </div>
        </div>
      ) : (
        // 로딩 화면은 잠깐만 뜨므로 그림을 미리 받아 둔다
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/osori/move.webp" alt="" aria-hidden className="hidden" />
      )}
    </>
  );
}

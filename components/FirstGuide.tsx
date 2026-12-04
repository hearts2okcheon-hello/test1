"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { inAppBrowser } from "@/lib/inapp";
import { isStandalone } from "@/lib/push";
import { SPLASH_ID } from "@/lib/splash";
import { TOUR_KEY, shouldStartTour, tourSteps, type TourStep } from "@/lib/tour";

/** 시작 화면이 사라지기를 이만큼까지만 기다린다 */
const SPLASH_WAIT_MS = 6000;
/** 짚어 줄 곳이 화면에 나타나기를 이만큼까지만 기다리고, 없으면 가운데에 말풍선만 띄운다 */
const TARGET_WAIT_MS = 3000;
/** 짚은 곳 둘레의 여백 · 말풍선 꼬리 길이 · 화면 끝과의 간격 */
const PAD = 6;
const TAIL = 14;
const EDGE = 16;
const MAX_WIDTH = 380;

type Box = { left: number; top: number; width: number; height: number };

/** 화면에 실제로 보이는 첫 번째 자리 (화면을 옮기는 동안의 뼈대 화면에도 아래 탭 줄이 하나 더 있을 수 있다) */
function findTarget(targets: string[]): HTMLElement | null {
  for (const t of targets) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${t}"]`)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

function markDone() {
  try {
    window.localStorage.setItem(TOUR_KEY, "1");
  } catch {}
}

/**
 * 처음 쓰는 사람 안내 (ADR-043). 홈을 처음 열면 시작 화면이 사라진 뒤 화면을 어둡게 하고,
 * 짚어 줄 곳만 밝게 남겨 그 옆에 말풍선을 띄운다: 앱 설치(홈 화면 앱이 아닐 때만) → 소통광장 → 내 공간.
 * 띄우는 순간 이 기기에 적어 두어, 끝까지 보든 건너뛰든 중간에 나가든 다시 나오지 않는다
 */
export function FirstGuide() {
  const path = usePathname();
  const router = useRouter();
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);
  const [view, setView] = useState({ w: 0, h: 0 });
  // 안내가 다음 화면으로 옮겨 가는 중이다 (그 사이 화면이 바뀌어도 안내를 끝내지 않는다)
  const moving = useRef(false);
  const step = steps?.[index] ?? null;

  const close = useCallback(() => {
    moving.current = false;
    setSteps(null);
    setBox(null);
  }, []);

  // 띄울지 정한다. 시작 화면(오소리가 달려가는 화면)이 사라진 뒤에 띄운다
  useEffect(() => {
    if (steps) return;
    let done = true;
    try {
      done = window.localStorage.getItem(TOUR_KEY) === "1";
    } catch {}
    if (!shouldStartTour({ done, path, inApp: inAppBrowser(navigator.userAgent) !== null })) return;
    const since = Date.now();
    let timer = 0;
    const wait = () => {
      const splash = document.getElementById(SPLASH_ID);
      if (splash && splash.dataset.state !== "off" && Date.now() - since < SPLASH_WAIT_MS) {
        timer = window.setTimeout(wait, 150);
        return;
      }
      markDone();
      setIndex(0);
      setSteps(tourSteps({ standalone: isStandalone() }));
    };
    timer = window.setTimeout(wait, 300);
    return () => window.clearTimeout(timer);
  }, [path, steps]);

  // 안내가 옮겨 가지 않았는데 다른 화면으로 갔으면(옆으로 밀기 등) 안내를 끝낸다
  useEffect(() => {
    if (!step) return;
    if (path === step.page) moving.current = false;
    else if (!moving.current) close();
  }, [path, step, close]);

  // 짚어 줄 곳을 찾아 자리를 잰다. 화면이 움직이거나 크기가 바뀌면 다시 잰다
  useEffect(() => {
    setBox(null);
    setMissing(false);
    if (!step || path !== step.page) return;
    const since = Date.now();
    let scrolled = false;
    const measure = () => {
      setView({ w: window.innerWidth, h: window.innerHeight });
      const el = findTarget(step.targets);
      if (!el) {
        if (Date.now() - since > TARGET_WAIT_MS) setMissing(true);
        return;
      }
      let r = el.getBoundingClientRect();
      if (!scrolled && (r.top < 0 || r.bottom > window.innerHeight)) {
        el.scrollIntoView({ block: "center" });
        r = el.getBoundingClientRect();
      }
      scrolled = true;
      setMissing(false);
      setBox((b) => (b && b.left === r.left && b.top === r.top && b.width === r.width && b.height === r.height ? b : { left: r.left, top: r.top, width: r.width, height: r.height }));
    };
    measure();
    const timer = window.setInterval(measure, 200);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step, path]);

  const go = useCallback(
    (to: number) => {
      if (!steps) return;
      const next = steps[to];
      if (!next) return close();
      if (next.page !== path) {
        moving.current = true;
        router.push(next.page);
      }
      setIndex(to);
    },
    [steps, path, router, close],
  );

  // 글쇠 Esc 로 닫는다
  useEffect(() => {
    if (!step) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, close]);

  if (!steps || !step || path !== step.page || (!box && !missing)) return null;

  const last = index === steps.length - 1;
  const width = Math.min(view.w - EDGE * 2, MAX_WIDTH);
  let bubble: React.CSSProperties = { width, left: (view.w - width) / 2, top: "50%", transform: "translateY(-50%)" };
  let tail: { x: number; side: "top" | "bottom" } | null = null;
  if (box) {
    const center = box.left + box.width / 2;
    const left = Math.min(Math.max(center - width / 2, EDGE), view.w - EDGE - width);
    const below = box.top + box.height / 2 < view.h / 2;
    bubble = below ? { width, left, top: box.top + box.height + PAD + TAIL } : { width, left, bottom: view.h - box.top + PAD + TAIL };
    tail = { x: Math.min(Math.max(center - left, 32), width - 32), side: below ? "top" : "bottom" };
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="ok-tour-title" data-no-swipe className="fixed inset-0 z-[150]">
      {box ? (
        // 짚은 곳만 밝게 남기고 나머지는 어둡게 (둘레의 큰 그림자로 덮는다)
        <div
          aria-hidden
          className="pointer-events-none absolute ring-4 ring-card"
          style={{
            left: box.left - PAD,
            top: box.top - PAD,
            width: box.width + PAD * 2,
            height: box.height + PAD * 2,
            borderRadius: Math.min((box.height + PAD * 2) / 2, 28),
            boxShadow: "0 0 0 200vmax rgb(91 70 54 / 0.55)",
          }}
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-ink/55" />
      )}

      <div key={step.id} className="ok-pop absolute flex flex-col items-center gap-2.5 rounded-[28px] bg-card px-5 pt-5 pb-3 text-center shadow-lg" style={bubble}>
        {tail && (
          <span
            aria-hidden
            className="absolute size-5 rotate-45 bg-card"
            style={{ left: tail.x - 10, ...(tail.side === "top" ? { top: -9 } : { bottom: -9 }) }}
          />
        )}
        <span className="rounded-full bg-sage-soft px-3.5 py-0.5 font-display text-[16px] text-sage-deep">
          {index + 1} / {steps.length}
        </span>
        <h2 id="ok-tour-title" className="font-display text-[23px] font-normal break-keep">
          {step.title}
        </h2>
        <p className="text-[17px] leading-relaxed break-keep">{step.body}</p>
        <button
          type="button"
          autoFocus
          onClick={() => (last ? close() : go(index + 1))}
          className="mt-1.5 min-h-14 w-full rounded-[20px] border-2 border-sage-deep bg-sage font-display text-[19px] text-white"
        >
          {last ? "시작하기" : "다음"}
        </button>
        {last && index > 0 ? (
          <button type="button" onClick={() => go(index - 1)} className="min-h-11 px-4 text-[16px] text-muted">
            이전
          </button>
        ) : (
          <button type="button" onClick={close} className="min-h-11 px-4 text-[16px] text-muted underline underline-offset-4">
            건너뛰기
          </button>
        )}
      </div>
    </div>
  );
}

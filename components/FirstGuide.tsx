"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { inAppBrowser } from "@/lib/inapp";
import { isStandalone } from "@/lib/push";
import { SPLASH_ID } from "@/lib/splash";
import { createClient } from "@/lib/supabase/client";
import {
  GUIDES,
  GUIDE_RECORDS_KEY,
  LEGACY_BASIC_KEY,
  LEGACY_OWNER_KEY,
  basicSteps,
  guideToStart,
  isFinished,
  readRecords,
  stepNumber,
  withRecord,
  type GuideId,
  type GuideRecords,
  type GuideStatus,
  type TourStep,
} from "@/lib/tour";
import { onPracticeDone, setPractice } from "./practice";
import { useToast } from "./Toast";

/** 시작 화면이 사라지기를 · 짚을 곳이 나타나기를 이만큼까지만 기다린다 */
const START_WAIT_MS = 6000;
/** 짚어 줄 곳이 화면에 나타나기를 이만큼까지만 기다리고, 없으면 가운데에 말풍선만 띄운다 */
const TARGET_WAIT_MS = 3000;
/** 단계가 바뀐 뒤 이만큼은 대상이 밀려나면 다시 보이는 자리로 옮긴다 */
const SETTLE_MS = 1500;
/** 짚은 곳 둘레의 여백 · 말풍선 꼬리 길이 · 화면 끝과의 간격 */
const PAD = 6;
/** 아래 탭처럼 아이콘과 글자만 감싸 밝게 남길 때(data-tour-part)의 여백 · 모서리 */
const PART_PAD = 8;
const PART_RADIUS = 16;
/** 아래 탭 강조의 좌우 여백과 가장 작은 너비 (팀 시안: 탭 칸의 약 3/4 너비) */
const PART_PAD_X = 20;
const PART_MIN_WIDTH = 96;
/** 밝게 남긴 곳의 얇은 흰 선 · 은은한 바깥 빛 · 나머지를 덮는 반투명 검정 (깜빡이지 않는다) */
const SPOT_SHADOW = "0 0 0 1.5px rgb(255 255 255 / 0.95), 0 0 14px 4px rgb(255 255 255 / 0.4), 0 0 0 200vmax rgb(0 0 0 / 0.55)";
const TAIL = 14;
const EDGE = 16;
const MAX_WIDTH = 380;
/** 말풍선이 이만큼 들어갈 자리가 있으면 대상 아래에 둔다 */
const FITS_BELOW = 260;
/** 말풍선 버튼을 두 번 빨리 눌러 단계를 건너뛰지 않게 */
const TAP_GAP_MS = 400;
/** 안내를 띄울 수 있는 화면 */
const START_PAGES = ["/", "/news", "/owner", "/owner/store"];

type Box = { left: number; top: number; width: number; height: number; radius: number; pad: number };

/** 밝게 남길 사각형. 대상 안에 data-tour-part 가 있으면 그것들(아이콘 · 글자)을 합친 자리만 쓴다 */
function spotOf(el: HTMLElement): Box {
  const parts = [...el.querySelectorAll<Element>("[data-tour-part]")].map((p) => p.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
  if (parts.length) {
    const left = Math.min(...parts.map((r) => r.left));
    const top = Math.min(...parts.map((r) => r.top));
    const right = Math.max(...parts.map((r) => r.right));
    const bottom = Math.max(...parts.map((r) => r.bottom));
    // 위아래는 아이콘 · 글자에서 8px. 좌우는 더 넉넉하게, 탭마다 비슷한 너비로 (탭 칸을 넘지 않게)
    const full = Math.min(Math.max(right - left + PART_PAD_X * 2, PART_MIN_WIDTH), el.getBoundingClientRect().width - 8);
    const width = Math.max(full - PART_PAD * 2, right - left);
    const center = (left + right) / 2;
    return { left: center - width / 2, top, width, height: bottom - top, radius: PART_RADIUS, pad: PART_PAD };
  }
  const r = el.getBoundingClientRect();
  const radius = Math.min((parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0) + PAD, (r.height + PAD * 2) / 2);
  return { left: r.left, top: r.top, width: r.width, height: r.height, radius, pad: PAD };
}

const sameBox = (a: Box, b: Box) =>
  Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5 && a.radius === b.radius && a.pad === b.pad;
type View = { w: number; h: number; top: number; layoutH: number };

/** 화면에 실제로 보이는 첫 번째 자리 (앞의 이름부터 찾는다) */
function findTarget(targets: readonly string[]): HTMLElement | null {
  for (const t of targets) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${t}"]`)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

/** 이 기기의 안내 기록. 기기 저장소를 못 쓰면 null (그때는 안내를 띄우지 않는다: 매번 뜨면 안 된다) */
function loadRecords(): GuideRecords | null {
  try {
    const s = window.localStorage;
    return readRecords(s.getItem(GUIDE_RECORDS_KEY), { basic: s.getItem(LEGACY_BASIC_KEY) === "1", owner: s.getItem(LEGACY_OWNER_KEY) === "1" });
  } catch {
    return null;
  }
}

function saveRecord(id: GuideId, status: GuideStatus, step: TourStep["id"]) {
  const records = loadRecords();
  if (!records) return;
  try {
    window.localStorage.setItem(GUIDE_RECORDS_KEY, JSON.stringify(withRecord(records, GUIDES[id], status, step, new Date().toISOString())));
  } catch {}
}

/** 로그인했나 (익명 세션은 로그인으로 치지 않는다). 기기에 있는 것을 읽을 뿐 서버에 묻지 않는다 */
async function signedIn(): Promise<boolean> {
  try {
    const { data } = await createClient().auth.getSession();
    return !!data.session && !data.session.user.is_anonymous;
  } catch {
    return false;
  }
}

function readView(): View {
  const vv = window.visualViewport;
  return { w: window.innerWidth, h: vv?.height ?? window.innerHeight, top: vv?.offsetTop ?? 0, layoutH: window.innerHeight };
}

/**
 * 단계별 안내 (ADR-043, ADR-044, ADR-045). 시작 화면이 사라진 뒤 화면을 어둡게 하고,
 * 짚어 줄 곳 하나만 밝게 남겨 그 옆에 흰 말풍선을 띄운다. 띄울 안내와 단계는 lib/tour.ts 가 정한다.
 * - 기본 안내는 설명만 한다: 화면 전체를 막고 말풍선으로만 넘어간다 (내 공간 · 카카오 버튼은 눌러도 된다)
 * - 체험(동네이야기 · 내 가게 · 가게 캘린더)은 밝게 남긴 곳만 눌러 쓸 수 있다. 그 화면들은 연습 중임을 알고
 *   (components/practice.ts) 실제로 올리거나 저장하지 않는다. 마지막 버튼을 누르면 연습 성공을 보여 주고 "완료"로 끝낸다
 * 시작하면 "진행 중", 완료 · 건너뛰기(다른 화면으로 나가기 · Esc 포함)는 그대로 기기에 적는다
 */
export function FirstGuide() {
  const path = usePathname();
  const router = useRouter();
  const { node, show } = useToast();
  const [guide, setGuide] = useState<{ id: GuideId; steps: TourStep[] } | null>(null);
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);
  const [view, setView] = useState<View>({ w: 0, h: 0, top: 0, layoutH: 0 });
  const [succeeded, setSucceeded] = useState(false);
  // 안내가 다음 화면으로 옮겨 가는 중이다 (그 사이 화면이 바뀌어도 안내를 끝내지 않는다)
  const moving = useRef(false);
  const lastTap = useRef(0);
  const step = guide?.steps[index] ?? null;
  const info = guide ? GUIDES[guide.id] : null;

  const end = useCallback(
    (status: GuideStatus) => {
      if (guide && step) saveRecord(guide.id, status, step.id);
      moving.current = false;
      setGuide(null);
      setIndex(0);
      setBox(null);
      setSucceeded(false);
    },
    [guide, step],
  );

  // 연습할 화면에 지금 연습 중인 단계를 알린다
  useEffect(() => {
    setPractice(guide && step && GUIDES[guide.id].practice ? { guide: guide.id, step: step.id } : null);
  }, [guide, step]);
  useEffect(() => () => setPractice(null), []);

  // 띄울지 정한다. 시작 화면(오소리가 달려가는 화면)이 사라지고, 짚을 곳이 그려진 뒤에 띄운다
  useEffect(() => {
    if (guide || !START_PAGES.includes(path)) return;
    const records = loadRecords();
    if (!records) return;
    const finished = { basic: isFinished(records, GUIDES.basic), story: isFinished(records, GUIDES.story), store: isFinished(records, GUIDES.store), calendar: isFinished(records, GUIDES.calendar) };
    const login = path === "/" || path === "/news" ? signedIn() : Promise.resolve(false);
    const since = Date.now();
    let timer = 0;
    let cancelled = false;
    const wait = async () => {
      const late = Date.now() - since > START_WAIT_MS;
      const splash = document.getElementById(SPLASH_ID);
      if (splash && splash.dataset.state !== "off" && !late) {
        timer = window.setTimeout(wait, 150);
        return;
      }
      const isIn = await login;
      if (cancelled) return;
      const id = guideToStart({
        path,
        inApp: inAppBrowser(navigator.userAgent) !== null,
        signedIn: isIn,
        finished,
        hasNoticeOut: findTarget(["notice-out"]) !== null,
        hasCalendarMenu: findTarget(["my-calendar"]) !== null,
      });
      if (!id) {
        // 사장님 화면은 버튼이 그려지기를 조금 기다린다 (가게가 없으면 끝내 띄우지 않는다)
        if (!late && (path === "/owner" || path === "/owner/store")) timer = window.setTimeout(wait, 250);
        return;
      }
      const steps = id === "basic" ? basicSteps({ standalone: isStandalone(), signedIn: isIn }) : [...GUIDES[id].steps];
      saveRecord(id, "in_progress", steps[0].id);
      setIndex(0);
      setSucceeded(false);
      setGuide({ id, steps });
    };
    timer = window.setTimeout(wait, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [path, guide]);

  // 안내가 옮겨 가지 않았는데 다른 화면으로 갔으면(옆으로 밀기 · 뒤로 가기 등) 건너뛴 것으로 끝낸다
  useEffect(() => {
    if (!step) return;
    if (path === step.page) moving.current = false;
    else if (!moving.current) end("skipped");
  }, [path, step, end]);

  // 짚어 줄 곳을 찾아 자리를 잰다. 스크롤 · 회전 · 키보드 · 열리고 닫히는 칸에 맞춰 다시 잰다
  useEffect(() => {
    setBox(null);
    setMissing(false);
    if (!step || path !== step.page) return;
    const since = Date.now();
    let scrolledFor: HTMLElement | null = null;
    const measure = () => {
      setView((v) => {
        const n = readView();
        return v.w === n.w && v.h === n.h && v.top === n.top && v.layoutH === n.layoutH ? v : n;
      });
      const el = findTarget(step.targets);
      if (!el) {
        if (Date.now() - since > TARGET_WAIT_MS) setMissing(true);
        return;
      }
      const r = el.getBoundingClientRect();
      // 대상이 화면 밖에 있으면 먼저 보이는 자리로 옮긴다. 강조가 다른 대상으로 옮겨 가면 한 번 더,
      // 단계가 바뀐 직후에는 화면이 다시 그려지며 대상이 밀려날 수 있어 잠깐 더 맞춘다 (그 뒤로는 사람이 스크롤한 자리를 따른다)
      if (scrolledFor !== el || Date.now() - since < SETTLE_MS) {
        scrolledFor = el;
        const vv = readView();
        if (r.top < vv.top || r.bottom > vv.top + vv.h) el.scrollIntoView({ block: "center" });
      }
      setMissing(false);
      const next = spotOf(el);
      setBox((b) => (b && sameBox(b, next) ? b : next));
    };
    // 주소창이 나타나고 사라지거나 화면 크기가 바뀌면 다음 그림 차례에 바로 다시 잰다 (어긋난 채로 흔들리지 않게)
    let frame = 0;
    const soon = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    measure();
    const timer = window.setInterval(measure, 200);
    const vv = window.visualViewport;
    window.addEventListener("resize", soon);
    window.addEventListener("scroll", soon, true);
    vv?.addEventListener("resize", soon);
    vv?.addEventListener("scroll", soon);
    return () => {
      window.clearInterval(timer);
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", soon);
      window.removeEventListener("scroll", soon, true);
      vv?.removeEventListener("resize", soon);
      vv?.removeEventListener("scroll", soon);
    };
  }, [step, path]);

  const go = useCallback(
    (to: number) => {
      if (!guide) return;
      const next = guide.steps[to];
      if (!next) return end("done");
      if (next.page !== path) {
        moving.current = true;
        router.push(next.page);
      }
      setIndex(to);
    },
    [guide, path, router, end],
  );

  // 짚은 곳을 직접 눌렀을 때: 그 자리가 넘어가는 자리면 다음 단계로 (화면을 여는 것은 그 버튼이 한다)
  useEffect(() => {
    if (!guide || !step?.advanceOn?.length) return;
    const names = step.advanceOn;
    const onClick = (e: MouseEvent) => {
      const hit = names.some((n) => [...document.querySelectorAll(`[data-tour="${n}"]`)].some((el) => el.contains(e.target as Node)));
      if (!hit) return;
      const next = guide.steps[index + 1];
      if (!next) return end("done");
      if (next.page !== path) moving.current = true;
      setIndex(index + 1);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [guide, step, index, path, end]);

  // 연습의 마지막 버튼을 눌렀다: 실제로 저장하지 않고 성공만 보여 준다. "완료"를 누르면 끝난다
  useEffect(() => {
    if (!guide || !info?.practice || index !== guide.steps.length - 1) return onPracticeDone(null);
    onPracticeDone(() => {
      setSucceeded(true);
      show(`${info.doneMessage} 실제로는 올라가지 않았어요.`, "proud");
    });
    return () => onPracticeDone(null);
  }, [guide, info, index, show]);

  // 안내가 떠 있는 동안 뒤 화면이 스크롤되지 않게 잠근다 (주소창이 들락거리며 강조가 흔들리는 것도 막는다).
  // 안내가 짚을 곳을 보이는 자리로 옮기는 스크롤(scrollIntoView)은 잠가도 된다
  const active = !!guide;
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    const before = { overflow: html.style.overflow, overscroll: html.style.overscrollBehavior };
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    return () => {
      html.style.overflow = before.overflow;
      html.style.overscrollBehavior = before.overscroll;
    };
  }, [active]);

  // 글쇠 Esc 로 닫는다
  useEffect(() => {
    if (!step) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") end("skipped");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, end]);

  if (!guide || !info || !step || path !== step.page) return node;

  const ready = box !== null || missing;
  const last = index === guide.steps.length - 1;
  const { n, total } = stepNumber(guide.steps, index);
  const interactive = !!step.interactive && box !== null && !succeeded;

  /** 말풍선 버튼: 두 번 빨리 눌러도 한 번만 */
  const tap = (fn: () => void) => () => {
    const now = Date.now();
    if (now - lastTap.current < TAP_GAP_MS) return;
    lastTap.current = now;
    fn();
  };
  const next = () => {
    if (last) return end("done");
    // 화면을 여는 단계: 짚은 곳을 대신 눌러 준다 (누른 것과 똑같이 넘어간다)
    if (step.clickOnNext) {
      const el = findTarget(step.advanceOn ?? step.targets);
      if (el) return el.click();
    }
    go(index + 1);
  };

  // 말풍선 자리: 대상 위아래 중 넉넉한 쪽. 화면 밖으로 나가거나 대상을 덮지 않게 높이를 줄이고 안에서 스크롤한다
  const width = Math.min(view.w - EDGE * 2, MAX_WIDTH);
  let bubble: React.CSSProperties = { width, left: (view.w - width) / 2, top: view.top + view.h / 2, transform: "translateY(-50%)" };
  let maxHeight = view.h - EDGE * 2;
  let tail: { x: number; side: "top" | "bottom" } | null = null;
  if (box) {
    const center = box.left + box.width / 2;
    const left = Math.min(Math.max(center - width / 2, EDGE), view.w - EDGE - width);
    const below = view.top + view.h - (box.top + box.height + box.pad + TAIL) - EDGE;
    const above = box.top - box.pad - TAIL - (view.top + EDGE);
    const putBelow = below >= FITS_BELOW || below >= above;
    bubble = putBelow ? { width, left, top: box.top + box.height + box.pad + TAIL } : { width, left, top: box.top - box.pad - TAIL, transform: "translateY(-100%)" };
    maxHeight = Math.max(putBelow ? below : above, 120);
    tail = { x: Math.min(Math.max(center - left, 32), width - 32), side: putBelow ? "top" : "bottom" };
  }

  // 밝게 남긴 곳(구멍)만 누를 수 있게, 그 둘레를 네 조각으로 막는다. 설명만 하는 단계는 화면 전체를 막는다
  const hole = box && { left: box.left - box.pad, top: box.top - box.pad, right: box.left + box.width + box.pad, bottom: box.top + box.height + box.pad };
  const blockers: React.CSSProperties[] =
    interactive && hole
      ? [
          { left: 0, top: 0, right: 0, height: Math.max(hole.top, 0) },
          { left: 0, top: hole.bottom, right: 0, bottom: 0 },
          { left: 0, top: hole.top, width: Math.max(hole.left, 0), height: hole.bottom - hole.top },
          { left: hole.right, top: hole.top, right: 0, height: hole.bottom - hole.top },
        ]
      : [{ inset: 0 }];

  return (
    <>
      <div role="dialog" aria-modal={!interactive} aria-labelledby="ok-tour-title" data-no-swipe className="pointer-events-none fixed inset-0 z-[150]">
        {blockers.map((s, i) => (
          <div key={i} aria-hidden className="pointer-events-auto absolute touch-none" style={s} />
        ))}

        {ready &&
          (box ? (
            // 짚은 곳만 밝게 남기고 나머지는 반투명 검정으로 (둘레의 큰 그림자로 덮는다).
            // 테두리는 얇은 흰 선과 네 방향 고르게 퍼지는 은은한 빛. 모서리는 대상을 따른다 (아래 탭은 작은 둥근 네모)
            <div
              aria-hidden
              className="pointer-events-none absolute"
              style={{
                left: box.left - box.pad,
                top: box.top - box.pad,
                width: box.width + box.pad * 2,
                height: box.height + box.pad * 2,
                borderRadius: box.radius,
                boxShadow: SPOT_SHADOW,
              }}
            />
          ) : (
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-black/55" />
          ))}

        {ready && (
          // 바깥 칸이 자리를 잡고(transform 포함), 안쪽 칸만 튀어나오듯 나타난다 (나타나는 동안 자리가 튀지 않게)
          <div key={step.id} className="pointer-events-auto absolute" style={bubble}>
          <div className="ok-pop relative rounded-[28px] bg-white shadow-lg">
            {tail && <span aria-hidden className="absolute size-5 rotate-45 bg-white" style={{ left: tail.x - 10, ...(tail.side === "top" ? { top: -9 } : { bottom: -9 }) }} />}
            <div className="relative flex flex-col items-center gap-2.5 overflow-y-auto px-5 pt-5 pb-3 text-center" style={{ maxHeight }}>
              <span className="rounded-full bg-sage-soft px-3.5 py-0.5 font-display text-[16px] text-sage-deep">
                {n} / {total}
              </span>
              <h2 id="ok-tour-title" className="font-display text-[23px] font-normal break-keep">
                {step.title}
              </h2>
              {succeeded ? (
                <p role="status" className="text-[17px] leading-relaxed font-bold break-keep text-sage-deep">
                  {info.doneMessage}
                </p>
              ) : (
                <p className="text-[17px] leading-relaxed break-keep">{step.body}</p>
              )}
              {step.note && <p className="rounded-full border border-line bg-white px-3.5 py-1 text-[15px] break-keep text-ink">{step.note}</p>}
              <button
                type="button"
                autoFocus={!step.interactive}
                onClick={tap(next)}
                className="mt-1.5 min-h-14 w-full shrink-0 rounded-[20px] border-2 border-sage-deep bg-sage font-display text-[19px] text-white"
              >
                {last ? info.finish : "다음"}
              </button>
              {!succeeded && (
                <button type="button" onClick={tap(() => end("skipped"))} className="min-h-11 shrink-0 px-4 text-[16px] text-muted underline underline-offset-4">
                  건너뛰기
                </button>
              )}
            </div>
          </div>
          </div>
        )}
      </div>
      {node}
    </>
  );
}

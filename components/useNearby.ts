"use client";

import { useEffect, useSyncExternalStore } from "react";
import { hereIsStale, nearProblem, type NearProblem, type Point, type SortId } from "@/lib/near";

/**
 * 가까운 순 (ADR-041): 고른 순서와 내 자리를 화면들이 함께 쓴다 (홈 · 가게 목록 · 검색 결과).
 *
 * 내 자리는 이 기기의 메모리에만 둔다. 서버로 보내지 않고, 저장소(localStorage · 쿠키)에도 적지 않는다.
 * 적어 두는 것은 "지난번에 가까운 순으로 봤다"는 표시 하나뿐이다 (다시 열었을 때 이어서 켜려고).
 * 위치는 가까운 순을 누를 때 처음 묻는다. 다시 열었을 때는 위치를 이미 허용해 둔 기기에서만, 묻지 않고 이어서 켠다
 */
export type Nearby = {
  /** 고른 순서 */
  sort: SortId;
  /** 내 자리. 가까운 순일 때만 있다 */
  here: Point | null;
  /** 내 자리를 찾는 중 */
  locating: boolean;
};

const OFF: Nearby = { sort: "default", here: null, locating: false };
/** 지난번에 가까운 순으로 봤다 */
const NEAR_KEY = "ok-near";
/** "내 위치는 저장하지 않아요"를 이미 알렸다 */
const TOLD_KEY = "ok-near-told";

let state: Nearby = OFF;
/** 내 자리를 잰 때 */
let measuredAt = 0;
/** 고르기가 바뀔 때마다 올라간다. 자리를 찾는 사이에 다른 것을 골랐으면 그 결과는 버린다 */
let turn = 0;
let resumed = false;
let wired = false;
const listeners = new Set<() => void>();

function set(next: Nearby) {
  state = next;
  listeners.forEach((l) => l());
}

/** 이미 가까운 순이거나, 내 자리를 찾는 중인가 */
function busyOrNear(): boolean {
  return state.locating || state.sort === "near";
}

function saved(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function save(key: string, on: boolean) {
  try {
    if (on) window.localStorage.setItem(key, "1");
    else window.localStorage.removeItem(key);
  } catch {
    // 저장소를 못 쓰는 브라우저: 이번에 열어 둔 동안만 기억한다
  }
}

function ask(options: PositionOptions): Promise<Point> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), reject, options);
  });
}

/** 내 자리를 잰다. 먼저 정확하게(GPS), 안 되면 대강(와이파이 · 기지국)으로 한 번 더. 못 쟀으면 그 까닭 */
async function locate(): Promise<Point | NearProblem> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return "unsupported";
  try {
    return await ask({ enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 });
  } catch (e) {
    if (nearProblem((e as GeolocationPositionError).code) === "denied") return "denied";
  }
  try {
    return await ask({ enableHighAccuracy: false, timeout: 6000, maximumAge: 5 * 60_000 });
  } catch (e) {
    return nearProblem((e as GeolocationPositionError).code);
  }
}

/**
 * 순서를 고른다. 가까운 순은 내 자리를 재고 나서 켜진다 (이때 브라우저가 위치를 써도 되는지 묻는다).
 * 기본 순으로 돌아가면 내 자리를 잊는다.
 * 돌려주는 값: 이 기기에서 처음 켰으면 "on", 못 켰으면 그 까닭, 알릴 것이 없으면 null (lib/near 의 NEAR_MESSAGE 로 말한다)
 */
export async function pickSort(sort: SortId): Promise<NearProblem | "on" | null> {
  if (sort === "default") {
    turn++;
    measuredAt = 0;
    save(NEAR_KEY, false);
    if (state !== OFF) set(OFF);
    return null;
  }
  if (busyOrNear()) return null;
  const mine = ++turn;
  set({ ...state, locating: true });
  const got = await locate();
  if (mine !== turn) return null; // 찾는 사이에 기본 순으로 돌아갔다
  if (typeof got === "string") {
    if (got === "denied") save(NEAR_KEY, false);
    set(OFF);
    return got;
  }
  measuredAt = Date.now();
  set({ sort: "near", here: got, locating: false });
  save(NEAR_KEY, true);
  if (saved(TOLD_KEY)) return null;
  save(TOLD_KEY, true);
  return "on";
}

/** 지난번에 가까운 순으로 보던 기기: 위치를 이미 허용해 두었을 때에만, 묻지 않고 이어서 켠다 */
async function resume() {
  if (resumed) return;
  resumed = true;
  if (busyOrNear() || !saved(NEAR_KEY)) return;
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    if (status.state !== "granted") return;
  } catch {
    return; // 허용했는지 알려 주지 않는 브라우저: 묻는 창이 뜰 수 있으니 켜지 않는다
  }
  // 허용 여부를 알아보는 사이에 손님이 직접 눌렀을 수 있다
  if (busyOrNear()) return;
  const mine = ++turn;
  set({ ...state, locating: true });
  const got = await locate();
  if (mine !== turn) return;
  if (typeof got === "string") return set(OFF);
  measuredAt = Date.now();
  set({ sort: "near", here: got, locating: false });
}

/** 가까운 순으로 보는 동안 자리를 옮겼을 수 있으니, 잰 지 오래됐으면 다시 잰다. 못 쟀으면 있던 자리를 그대로 쓴다 */
async function refresh() {
  if (state.sort !== "near" || state.locating || !hereIsStale(measuredAt, Date.now())) return;
  const mine = turn;
  measuredAt = Date.now(); // 겹쳐서 재지 않게 먼저 적어 둔다
  const got = await locate();
  if (mine !== turn || state.sort !== "near") return;
  if (got === "denied") {
    // 그 사이에 위치 허용을 거두었다: 내 자리를 잊고 기본 순으로 돌아간다
    save(NEAR_KEY, false);
    return set(OFF);
  }
  if (typeof got === "string") return;
  measuredAt = Date.now();
  set({ ...state, here: got });
}

function wire() {
  if (wired) return;
  wired = true;
  // 다른 앱에 다녀오면(그동안 걸었을 수 있다) 자리를 다시 본다
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void refresh();
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** 지금 고른 순서와 내 자리. 서버에서는 늘 기본 순이다 (요청끼리 섞이지 않는다) */
export function useNearby(): Nearby {
  useEffect(() => {
    wire();
    void resume();
    void refresh();
  }, []);
  return useSyncExternalStore(subscribe, () => state, () => OFF);
}

"use client";

import { useSyncExternalStore } from "react";
import type { GuideId, StepId } from "@/lib/tour";

/**
 * 지금 하고 있는 연습(체험 안내, ADR-045). 안내(FirstGuide)가 적고, 연습할 화면이 읽는다.
 * 연습 중인 화면은 실제로 올리거나 저장하지 않고, 마지막 버튼에서 practiceDone()만 부른다.
 * 연습이 끝나면(null) 화면은 연습 때 넣은 값을 지우고 원래대로 돌아간다
 */
export type Practice = { guide: GuideId; step: StepId } | null;

let current: Practice = null;
const listeners = new Set<() => void>();
let onDone: (() => void) | null = null;

export function setPractice(next: Practice) {
  if (current?.guide === next?.guide && current?.step === next?.step) return;
  current = next;
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** 지금 이 안내(guide)를 연습하는 중이면 그 단계, 아니면 null */
export function usePractice(guide: GuideId): StepId | null {
  const p = useSyncExternalStore(subscribe, () => current, () => null);
  return p?.guide === guide ? p.step : null;
}

/** 안내가 연습을 마친 것을 받아 둔다 */
export function onPracticeDone(fn: (() => void) | null) {
  onDone = fn;
}

/** 연습의 마지막 버튼을 눌렀다 (실제 저장 대신 부른다) */
export function practiceDone() {
  onDone?.();
}

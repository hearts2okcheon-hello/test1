import { SCHEDULE_STYLES, SIGN_STYLES, signChip } from "./signs";
import type { ScheduleStatus, SignKind } from "./types";

/** 내 가게 화면 "오늘의 가게 상태"에 보여 줄 것 */
export type OwnerStatus = {
  label: string;
  bg: string;
  fg: string;
  /** 영업시간으로 계산한 상태인가 (오늘 알린 것이 없다) */
  auto: boolean;
  /** 상태 아래 한 줄 안내 */
  hint: string | null;
  /** 두 칸(영업 중 · 오늘 휴무) 가운데 켜져 보일 칸 */
  on: "open" | "closed_today" | null;
};

/**
 * 내 가게의 오늘 상태 (ADR-033). 평소에는 등록한 영업시간대로 영업중 · 영업종료가 자동으로 바뀌므로,
 * 오늘 알린 것이 없어도 "상태 미확인"이라고 묻지 않고 계산한 상태를 그대로 보여 준다.
 * 상태를 여기서 다시 계산하지 않는다: 팻말(sign)은 current_sign, 영업 상태(schedule_status)는 okc_schedule_status 가 정한 값이다.
 * picked 는 방금 누른 칸 (저장이 끝나기 전에 화면을 먼저 바꾼다)
 */
export function ownerStatus(store: { sign: SignKind; at_time: string | null; schedule_status: ScheduleStatus }, picked: "open" | "closed_today" | null): OwnerStatus {
  const sign = picked ?? store.sign;

  if (sign === "none" || sign === "checking") {
    const s = SCHEDULE_STYLES[store.schedule_status];
    return {
      label: s.label,
      bg: s.bg,
      fg: s.fg,
      auto: true,
      hint:
        store.schedule_status === "unknown"
          ? "영업시간을 등록하면 시간에 맞춰 영업중 · 영업종료로 자동으로 바뀌어요."
          : "등록한 영업시간대로 자동으로 바뀌어요. 평소와 다를 때만 눌러 주세요.",
      on: store.schedule_status === "open" ? "open" : null,
    };
  }

  const s = SIGN_STYLES[sign];
  return {
    label: signChip(sign, picked ? null : store.at_time),
    bg: s.bg,
    fg: s.fg,
    auto: false,
    hint: sign === "open" ? "닫는 시각이 되면 자동으로 영업종료로 바뀌어요." : null,
    on: sign === "open" ? "open" : sign === "closed_today" || sign === "temp_closed" ? "closed_today" : null,
  };
}

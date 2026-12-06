// 사장님 캘린더와 가게 화면의 "날짜별 영업 일정" 문구.
// 날짜는 "YYYY-MM-DD" 문자열로만 다룬다. 지금 영업 중인지는 여기서 판단하지 않는다 (DB okc_schedule_status 몫)

import { NOTICE_KINDS, SIGN_STYLES, formatClock, sourceNote } from "./signs";
import type { DayPlan, RegularHours, SignKind, StoreSign, TempClosure, Weekday } from "./types";

/** 내 정보에서 고르는 사는 곳 (옥천군 읍·면) */
export const AREAS = ["옥천읍", "동이면", "안남면", "안내면", "청성면", "청산면", "이원면", "군서면", "군북면"];

const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const KO: Record<Weekday, string> = { sun: "일", mon: "월", tue: "화", wed: "수", thu: "목", fri: "금", sat: "토" };

export function weekdayOf(day: string): Weekday {
  const [y, m, d] = day.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** n달 뒤 같은 날. 그 달에 그 날짜가 없으면 말일 (1/31 + 1달 = 2/28) */
export function addMonthsClamped(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, days))).toISOString().slice(0, 10);
}

/** 오늘부터 한 달 뒤 같은 날까지 (DB save_schedule · set_day_plan 과 같은 범위) */
export function lastPlanDay(today: string): string {
  return addMonthsClamped(today, 1);
}

/** "2026-11-16" → "11/16 (월)" */
export function dayLabel(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${m}/${d} (${KO[weekdayOf(day)]})`;
}

/** "금요일" */
export function weekdayName(day: string): string {
  return `${KO[weekdayOf(day)]}요일`;
}

/** 그날 평소 영업시간 "09:00 - 20:00". 쉬는 요일이면 null, 정보가 없으면 undefined */
export function regularText(hours: RegularHours | null, day: string): string | null | undefined {
  if (!hours) return undefined;
  const w = weekdayOf(day);
  if (!(w in hours)) return undefined;
  const ranges = hours[w];
  if (!ranges || ranges.length === 0) return null;
  return ranges.map(([a, b]) => `${a} - ${b}`).join(", ");
}

/** 일정 한 줄: "오전 11시에 열어요" · "오후 5시에 일찍 닫아요" · "오후 2시 ~ 오후 4시 외출" */
export function planText(p: Pick<DayPlan, "kind" | "start_time" | "end_time">): string {
  if (p.kind === "late_open" && p.start_time) return `${formatClock(p.start_time)}에 늦게 열어요`;
  if (p.kind === "early_close" && p.end_time) return `${formatClock(p.end_time)}에 일찍 닫아요`;
  if (p.kind === "out" && p.start_time && p.end_time) return `${formatClock(p.start_time)} ~ ${formatClock(p.end_time)} 외출`;
  return "";
}

export function closureOn(closures: TempClosure[], day: string): TempClosure | undefined {
  return closures.find((c) => c.start_date <= day && day <= c.end_date);
}

/** 달력 글자색: 휴무(임시휴무·쉬는 요일)는 빨강, 일정이 있으면 파랑, 평소대로면 검정 */
export type DayTone = "closed" | "plan" | "normal";
export function dayTone(day: string, hours: RegularHours | null, closures: TempClosure[], plans: DayPlan[]): DayTone {
  if (closureOn(closures, day) || regularText(hours, day) === null) return "closed";
  return plans.some((p) => p.day === day) ? "plan" : "normal";
}

export type DayLine = { day: string; label: string; text: string; tone: DayTone; note: string | null };

/** 그날 한 줄: "11/16 (월) 휴무" · "11/16 (월) 09:00 - 20:00 · 오후 2시 ~ 오후 4시 외출" */
export function dayLine(day: string, hours: RegularHours | null, closures: TempClosure[], plans: DayPlan[]): DayLine {
  const label = dayLabel(day);
  const closure = closureOn(closures, day);
  if (closure) return { day, label, text: "휴무", tone: "closed", note: closure.reason };
  const regular = regularText(hours, day);
  if (regular === null) return { day, label, text: "휴무 (쉬는 요일)", tone: "closed", note: null };
  const mine = plans.filter((p) => p.day === day);
  const base = regular ?? "영업시간 정보 없음";
  if (mine.length === 0) return { day, label, text: base, tone: "normal", note: null };
  return {
    day,
    label,
    text: [base, ...mine.map(planText)].join(" · "),
    tone: "plan",
    note: mine.map((p) => p.note).filter(Boolean).join(" · ") || null,
  };
}

/** "17:20:00" → "17:20" */
function hm(time: string): string {
  return time.slice(0, 5);
}

/** 시간대 하나: "10:00–17:20" */
function rangeText([a, b]: [string, string]): string {
  return `${hm(a)}–${hm(b)}`;
}

/**
 * 평소 시간대에 캘린더의 "늦게 열어요 · 일찍 닫아요"를 적용한 그날의 시간대.
 * DB 의 okc_schedule_status 와 같은 셈이다: 늦게 열어요는 가장 늦은 시각, 일찍 닫아요는 가장 이른 시각을 쓰고,
 * 그 사이에 남는 것이 없는 시간대는 뺀다. 자정을 넘기는 시간대는 일찍 닫는 시각이 있으면 그 시각까지다.
 * 지금 열려 있는지는 여기서 판단하지 않는다 (그것은 DB 의 몫이다)
 */
function plannedRanges(ranges: [string, string][], late: string | null, early: string | null): [string, string][] {
  const out: [string, string][] = [];
  for (const [a0, b0] of ranges.map(([a, b]): [string, string] => [hm(a), hm(b)])) {
    const a = late && late > a0 ? late : a0;
    if (a0 < b0) {
      const b = early && early < b0 ? early : b0;
      if (a < b) out.push([a, b]);
    } else if (early) {
      if (a < early) out.push([a, early]);
    } else {
      out.push([a, b0]);
    }
  }
  return out;
}

/**
 * "일찍 열어요"로 알린 시각을 적용한 시간대: 그 시각 뒤에 처음 여는 시간대를 그 시각부터로 당긴다.
 * 그 시각에 이미 열려 있거나(앞 시간대 안 · 어제부터 이어진 새벽 시간 안) 그 뒤에 여는 시간대가 없으면 바꾸지 않는다 (null)
 */
function openedEarly(ranges: [string, string][], at: string): [string, string][] | null {
  const i = ranges.findIndex(([a]) => a > at);
  if (i < 0) return null;
  const [a, b] = ranges[i];
  if (a >= b && at <= b) return null;
  if (i > 0) {
    const [pa, pb] = ranges[i - 1];
    if (pa >= pb || at < pb) return null;
  }
  return ranges.map((r, j): [string, string] => (j === i ? [at, b] : r));
}

/** 캘린더 일정 옆에 적는 "누가 넣었는지" */
export const PLAN_BY = "사장님 등록";

/** 시각을 고르지 않은 알림 곁에 적는 말: 큰 시간이 평소 그대로인 까닭을 알려 준다 */
export const HINT_OPEN = "몇 시에 여는지는 아직 몰라요";
export const HINT_CLOSE = "몇 시에 닫는지는 아직 몰라요";

/**
 * 오늘 알린 팻말: DB 의 current_sign 이 고른 값 그대로 받는다.
 * 사장님 · 옥천신문이 "오늘 소식" 버튼으로 알린 것만 오늘 영업 예정에 쓴다. 확인 전 이웃 제보("checking")는 쓰지 않는다
 */
export type TodayNotice = Pick<StoreSign, "sign" | "at_time" | "source">;

export type TodayChip = { text: string; tone: "plan" | "closed" };
export type TodayHours = {
  /** 크게 적는 글자의 종류: 영업시간 · 쉬는 날 · 영업시간을 모름 */
  kind: "hours" | "closed" | "unknown";
  /** 크게 적는 글자. 영업시간은 시간대마다 하나씩: ["10:00–14:00", "17:00–21:00"] */
  main: string[];
  /** 오늘만의 일정: "오늘 일찍 닫아요" · "오후 2시 ~ 오후 4시 외출" · "임시휴무" · "쉬는 요일" · "오늘 휴무" */
  chips: TodayChip[];
  /** 칩 옆에 적는 출처: 캘린더 일정은 "사장님 등록", 오늘 알린 것은 "사장님 알림" · "옥천신문 확인". 둘 다 있으면 " · "로 잇는다 */
  by: string | null;
  /** 사장님이 적어 둔 메모 · 임시휴무 사유 */
  note: string | null;
  /** 시각을 고르지 않은 알림이라 큰 시간을 바꾸지 못했을 때: "몇 시에 여는지는 아직 몰라요" */
  hint: string | null;
  /** 오늘 시간이 평소와 다를 때만: "평소 일요일 10:00–18:00" */
  regular: string | null;
};

/** 오늘의 영업시간을 바꾸는 것 하나: 오늘 알린 팻말 또는 캘린더 일정 */
type Change = {
  kind: "early_open" | "late_open" | "early_close" | "out";
  /** 여는 · 닫는 시각 "HH:MM". 외출과, 시각을 고르지 않은 알림은 null */
  at: string | null;
  /** 시각까지 적은 칩 문구: "오후 5시에 일찍 닫아요". 시각을 고르지 않은 알림은 버튼 문구 그대로: "오늘 일찍 닫아요" */
  text: string;
  by: string | null;
};

/** 오늘 알린 팻말 가운데 영업시간을 바꾸는 것: 일찍 열어요 · 늦게 열어요 · 일찍 닫아요 */
function noticeChange(n: TodayNotice): Change | null {
  if (n.sign !== "early_open" && n.sign !== "late_open" && n.sign !== "early_close") return null;
  const at = n.at_time ? hm(n.at_time) : null;
  const text = !at ? SIGN_STYLES[n.sign].button : n.sign === "early_open" ? `${formatClock(at)}에 일찍 열어요` : planText({ kind: n.sign, start_time: at, end_time: at });
  return { kind: n.sign, at, text, by: n.source ? sourceNote(n.source) : null };
}

function planChange(p: DayPlan): Change {
  const at = p.kind === "late_open" ? p.start_time : p.kind === "early_close" ? p.end_time : null;
  return { kind: p.kind, at: at ? hm(at) : null, text: planText(p), by: PLAN_BY };
}

/**
 * 가게 화면 홈 탭의 "오늘 영업 예정" 칸에 적을 것 (ADR-047).
 * 캘린더 일정과 오늘 알린 팻말로 바뀐 오늘의 시간을 크게 적고, 무엇이 달라졌는지는 칩으로, 평소 시간은 따로 적는다.
 * 큰 글자에 그 시각이 들어간 것(일찍 열어요 · 늦게 열어요 · 일찍 닫아요)은 칩에 시각을 다시 적지 않는다.
 *
 * 오늘 알린 팻말(notice)은 DB 의 okc_schedule_status 가 보는 것과 같게 쓴다:
 * - "오늘 쉬어요"는 휴무.
 * - 시각을 고른 "일찍 닫아요 · 늦게 열어요"는 캘린더 일정과 함께 가장 이른 닫는 시각 · 가장 늦은 여는 시각을 쓰고, "일찍 열어요"는 여는 시각을 당긴다.
 * - 시각을 고르지 않은 것은 시간을 바꾸지 못한다: 칩만 붙이고 시각을 모른다고 적는다.
 * - 그 밖의 알림(영업 중 · 외출 중 · 잠깐 쉬어요 · 재료 소진)은 시간을 바꾸지 않는다. 다만 "오늘 쉬어요"가 아닌 알림은 모두 오늘 가게를 연다는 뜻이라,
 *   그보다 먼저 넣어 둔 임시휴무나 쉬는 요일을 크게 "휴무"라고 적지 않는다 (current_sign 이 휴무보다 새 알림을 고르는 것과 같다).
 * 확인 전 이웃 제보는 아무것도 바꾸지 않는다. 지금 열려 있는지는 여기서 판단하지 않는다 (그것은 DB 의 몫이다)
 */
export function todayHours(day: string, hours: RegularHours | null, closures: TempClosure[], plans: DayPlan[], notice: TodayNotice | null = null): TodayHours {
  const w = weekdayOf(day);
  const ranges = hours && w in hours ? (hours[w] ?? null) : undefined;
  const regularLine = ranges && ranges.length > 0 ? `평소 ${weekdayName(day)} ${ranges.map(rangeText).join(", ")}` : null;

  // 사장님 · 옥천신문이 알린 것만 쓴다 (임시휴무 · 확인 전 제보 · 소식 없음은 알림이 아니다)
  const told = notice && (NOTICE_KINDS as SignKind[]).includes(notice.sign) ? notice : null;
  const toldClosed = told?.sign === "closed_today";
  const opens = told !== null && !toldClosed;

  const closure = opens ? undefined : closureOn(closures, day);
  if (closure) return { kind: "closed", main: ["휴무"], chips: [{ text: "임시휴무", tone: "closed" }], by: null, note: closure.reason, hint: null, regular: regularLine };
  const dayOff = ranges === null || (ranges !== undefined && ranges.length === 0);
  if (dayOff && !opens) return { kind: "closed", main: ["휴무"], chips: [{ text: "쉬는 요일", tone: "closed" }], by: null, note: null, hint: null, regular: null };
  if (told && toldClosed) {
    return { kind: "closed", main: ["휴무"], chips: [{ text: SIGN_STYLES.closed_today.chip, tone: "closed" }], by: told.source ? sourceNote(told.source) : null, note: null, hint: null, regular: regularLine };
  }

  const mine = plans.filter((p) => p.day === day);
  const note = mine.map((p) => p.note).filter(Boolean).join(" · ") || null;
  const toldChange = told ? noticeChange(told) : null;
  // 오늘 알린 것을 먼저, 그 뒤에 캘린더 일정
  const changes: Change[] = [...(toldChange ? [toldChange] : []), ...mine.map(planChange)];
  const withTime = changes.map((c) => c.text);
  /** texts[i] 는 changes[i] 의 칩 문구. 빈 문구(시각이 빠진 일정)는 버리고, 같은 문구는 한 번만 적는다. 출처는 칩이 된 것들의 출처를 겹치지 않게 잇는다 */
  const build = (kind: TodayHours["kind"], main: string[], texts: string[], hint: string | null, regular: string | null): TodayHours => {
    const shown = changes.map((c, i) => ({ text: texts[i], by: c.by })).filter((c) => c.text !== "");
    const chips = [...new Set(shown.map((c) => c.text))].map((text): TodayChip => ({ text, tone: "plan" }));
    const by = [...new Set(shown.map((c) => c.by).filter((b): b is string => !!b))].join(" · ") || null;
    return { kind, main, chips, by, note, hint, regular };
  };

  // 영업시간을 모르는 날, 평소 쉬는 요일인데 연다고 알린 날: 오늘 몇 시부터 몇 시까지인지는 적을 수 없다
  if (!ranges || ranges.length === 0) return build("unknown", [dayOff ? "평소 쉬는 요일" : "영업시간 정보 없음"], withTime, null, null);

  const base = ranges.map(([a, b]): [string, string] => [hm(a), hm(b)]);
  const regularMain = base.map(rangeText);
  if (changes.length === 0) return build("hours", regularMain, [], null, null);

  const times = (kind: Change["kind"]) => changes.filter((c) => c.kind === kind && c.at !== null).map((c) => c.at as string);
  const lates = times("late_open");
  const earlies = times("early_close");
  const late = lates.length > 0 ? lates.reduce((a, b) => (a > b ? a : b)) : null;
  const early = earlies.length > 0 ? earlies.reduce((a, b) => (a < b ? a : b)) : null;
  const earlyOpen = times("early_open")[0] ?? null;
  const opened = earlyOpen ? openedEarly(base, earlyOpen) : null;

  // 시각을 고르지 않은 알림은 큰 시간을 바꾸지 못한다. 캘린더가 그 시각을 알려 주는 날이 아니면 시각을 모른다고 적는다
  const untimed = toldChange && toldChange.at === null ? toldChange.kind : null;
  const hint = untimed === "early_close" ? (early === null ? HINT_CLOSE : null) : untimed === "late_open" ? (late === null ? HINT_OPEN : null) : untimed === "early_open" ? HINT_OPEN : null;

  const planned = plannedRanges(opened ?? base, late, early);
  // 영업시간을 모두 지우는 날(여는 시각보다 이른 "일찍 닫아요" 같은)은 평소 시간을 그대로 두고, 알린 것 · 일정을 시각과 함께 적는다
  if (planned.length === 0) return build("hours", regularMain, withTime, hint, null);

  const lateShown = late !== null && planned.some(([a]) => a === late);
  const earlyShown = early !== null && planned.some(([, b]) => b === early);
  const earlyOpenShown = opened !== null && planned.some(([a]) => a === earlyOpen);
  const texts = changes.map((c) => {
    const inMain = (c.kind === "late_open" && lateShown && c.at === late) || (c.kind === "early_close" && earlyShown && c.at === early) || (c.kind === "early_open" && earlyOpenShown);
    return inMain ? SIGN_STYLES[c.kind].button : c.text;
  });
  const main = planned.map(rangeText);
  return build("hours", main, texts, hint, main.join() !== regularMain.join() ? regularLine : null);
}

const FROM_MONDAY: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export type WeekRow = {
  weekday: Weekday;
  /** "월" */
  label: string;
  /** 평소 영업시간, 시간대마다 하나씩: ["11:00–14:00", "17:00–21:00"]. 쉬는 요일 · 등록하지 않은 요일은 비어 있다 */
  ranges: string[];
  /** 쉬는 요일 */
  closed: boolean;
  /** 오늘의 요일 */
  today: boolean;
};

/**
 * 가게 화면 "요일별 영업시간 보기"의 표 (ADR-048): 월요일부터 일요일까지의 평소 영업시간.
 * 등록한 영업시간을 그대로 적을 뿐이다. 캘린더 일정 · 오늘 알린 것은 넣지 않는다 (오늘 것은 todayHours, 앞으로의 것은 weekChanges)
 */
export function weekHours(hours: RegularHours | null, today: string): WeekRow[] {
  const now = weekdayOf(today);
  return FROM_MONDAY.map((w) => {
    const ranges = hours && w in hours ? (hours[w] ?? null) : undefined;
    return {
      weekday: w,
      label: KO[w],
      ranges: (ranges ?? []).map(rangeText),
      closed: ranges === null || (ranges !== undefined && ranges.length === 0),
      today: w === now,
    };
  });
}

/**
 * 내일부터 1주일 뒤 같은 요일까지, 평소와 달라지는 날만 날짜순 (ADR-048).
 * 임시휴무는 "휴무"(사유는 note), 캘린더 일정은 그 일정 문구. 평소 시간은 요일별 표에 있으므로 다시 적지 않는다.
 * 평소 쉬는 요일에 넣은 일정은 적지 않는다 (그날은 어차피 쉰다)
 */
export function weekChanges(today: string, hours: RegularHours | null, closures: TempClosure[], plans: DayPlan[]): DayLine[] {
  const out: DayLine[] = [];
  for (const day of nextDays(today, 8).slice(1)) {
    const label = dayLabel(day);
    const closure = closureOn(closures, day);
    if (closure) {
      out.push({ day, label, text: "휴무", tone: "closed", note: closure.reason });
      continue;
    }
    if (regularText(hours, day) === null) continue;
    const mine = plans.filter((p) => p.day === day);
    const text = mine.map(planText).filter(Boolean).join(" · ");
    const note = mine.map((p) => p.note).filter(Boolean).join(" · ") || null;
    if (text || note) out.push({ day, label, text, tone: "plan", note });
  }
  return out;
}

/** 오늘부터 n일 */
export function nextDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i));
}

/** from 뒤로 잡혀 있는 특별한 날(휴무·일정)만, 날짜순 */
export function specialDays(from: string, until: string, hours: RegularHours | null, closures: TempClosure[], plans: DayPlan[]): DayLine[] {
  const days = new Set<string>();
  for (const p of plans) if (p.day >= from && p.day <= until) days.add(p.day);
  for (const c of closures) {
    for (let d = c.start_date < from ? from : c.start_date; d <= c.end_date && d <= until; d = addDays(d, 1)) days.add(d);
  }
  return [...days].sort().map((d) => dayLine(d, hours, closures, plans));
}

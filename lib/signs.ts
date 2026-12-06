// 팻말 코드 → 문구·색·오소리 표정 (design-system.md §2, §7)
// 상태를 "계산"하지 않는다. 계산은 DB(get_store_signs)에서만 한다. (ADR-001)

import { CATEGORIES } from "./categories";
import type { FeedItem, NoticeKind, PhotoCategory, ReportKind, ScheduleStatus, SignKind, Source, StoreReport, StoreSign } from "./types";

/** 오소리 표정. 이름마다 `public/osori/<이름>.webp` 그림이 있다 (design-system.md §7) */
export const MOODS = ["basic", "happy", "curious", "surprise", "proud", "smile", "move", "rest", "talk", "together", "think", "find", "work", "squint"] as const;
export type Mood = (typeof MOODS)[number];

export type SignStyle = {
  chip: string;
  title: string;
  /** 사장님 공지 버튼 문구 */
  button: string;
  bg: string;
  fg: string;
  border: string;
  /** 팻말 안의 동그라미 */
  dot: string;
  mood: Mood;
  moodAlt: string;
};

// 팻말 색은 세 갈래: 영업 / 주의 / 닫힘
const TONE_OPEN = { bg: "#DDF3DF", fg: "#2F6E3B", border: "#6DBA78", dot: "#3FA052" };
const TONE_WARN = { bg: "#FFE9CC", fg: "#8A4A0B", border: "#E7A35A", dot: "#E58A2E" };
const TONE_CLOSED = { bg: "#EFE9DF", fg: "#5E5246", border: "#BFB19A", dot: "#A8987F" };
const TONE_HOLIDAY = { bg: "#FBE3E1", fg: "#A4423F", border: "#E5A29E", dot: "#D9706F" };

export const SIGN_STYLES: Record<SignKind, SignStyle> = {
  open: { chip: "영업중", title: "오늘도 열었어요", button: "영업 중이에요", ...TONE_OPEN, mood: "happy", moodAlt: "신난 오소리" },
  closed_today: { chip: "오늘 휴무", title: "오늘은 쉬어요", button: "오늘 쉬어요", ...TONE_HOLIDAY, mood: "rest", moodAlt: "쉬고 있는 오소리" },
  early_open: { chip: "일찍 열어요", title: "오늘은 일찍 열어요", button: "오늘 일찍 열어요", ...TONE_WARN, mood: "happy", moodAlt: "신난 오소리" },
  late_open: { chip: "늦게 열어요", title: "조금 늦게 열어요", button: "오늘 늦게 열어요", ...TONE_WARN, mood: "move", moodAlt: "가게로 가는 오소리" },
  break: { chip: "잠깐 쉬어요", title: "잠깐 쉬고 있어요", button: "잠깐 쉬어요", ...TONE_WARN, mood: "rest", moodAlt: "쉬고 있는 오소리" },
  sold_out: { chip: "재료 소진", title: "재료가 다 떨어졌어요", button: "재료 소진", ...TONE_WARN, mood: "surprise", moodAlt: "놀란 오소리" },
  early_close: { chip: "일찍 닫아요", title: "오늘은 일찍 닫아요", button: "오늘 일찍 닫아요", ...TONE_WARN, mood: "smile", moodAlt: "웃는 오소리" },
  out: { chip: "외출 중", title: "잠깐 외출 중이에요", button: "외출 중", ...TONE_WARN, mood: "move", moodAlt: "나가는 오소리" },
  temp_closed: { chip: "임시휴무", title: "임시휴무 중이에요", button: "", ...TONE_HOLIDAY, mood: "rest", moodAlt: "쉬고 있는 오소리" },
  checking: { chip: "확인 중", title: "사장님께 확인 중이에요", button: "", ...TONE_WARN, mood: "curious", moodAlt: "궁금한 오소리" },
  none: { chip: "소식 없음", title: "아직 오늘 소식이 없어요", button: "", ...TONE_CLOSED, mood: "basic", moodAlt: "오소리" },
};

/** 팻말의 문구와 색. DB 에 새 종류가 먼저 생겨 모르는 값이 와도 화면이 깨지지 않게 "소식 없음"으로 받는다 */
export function signStyle(sign: SignKind): SignStyle {
  return SIGN_STYLES[sign] ?? SIGN_STYLES.none;
}

/** 영업 상태 칩. 공지 칩과 같은 색을 써서 어디서 나온 상태든 같은 모양으로 보인다 */
function scheduleChip(label: string, s: SignStyle) {
  return { label, bg: s.bg, fg: s.fg, border: s.border, dot: s.dot };
}
/**
 * 영업 상태의 글자와 색 (ADR-038). 문을 열지 않은 때를 셋으로 나눠 말한다:
 * 오늘 여는 시각 전은 "영업 전", 영업시간과 영업시간 사이는 "쉬는 시간", 오늘 영업을 마친 뒤는 "영업종료"
 */
export const SCHEDULE_STYLES: Record<ScheduleStatus, { label: string; bg: string; fg: string; border: string; dot: string }> = {
  open: scheduleChip(SIGN_STYLES.open.chip, SIGN_STYLES.open),
  before_open: scheduleChip("영업 전", SIGN_STYLES.none),
  break_time: scheduleChip("쉬는 시간", SIGN_STYLES.break),
  closed: scheduleChip("영업종료", SIGN_STYLES.none),
  regular_holiday: scheduleChip("정기휴일", SIGN_STYLES.late_open),
  temp_closed: scheduleChip(SIGN_STYLES.temp_closed.chip, SIGN_STYLES.temp_closed),
  unknown: scheduleChip("영업시간 정보 없음", SIGN_STYLES.none),
};

/** 영업 상태의 글자와 색. 모르는 값이 와도 화면이 깨지지 않게 "영업시간 정보 없음"으로 받는다 */
export function scheduleStyle(status: ScheduleStatus) {
  return SCHEDULE_STYLES[status] ?? SCHEDULE_STYLES.unknown;
}

/** 어디서 나온 상태인지 함께 보여 준다. 시간으로 계산한 값은 실제와 다를 수 있다 */
export const SCHEDULE_BASIS = { hours: "등록한 영업시간 기준", notice: "오늘 알림 기준" } as const;

/**
 * 영업 상태 곁에 적는 근거 글자. 계산한 상태에는 늘 붙인다 — 영업중만이 아니라 영업 전 · 쉬는 시간 · 영업종료 · 정기휴일에도 (ADR-007).
 * 영업시간을 몰라 계산하지 못한 상태("영업시간 정보 없음")에는 붙일 근거가 없다. 모르는 근거 값이 와도 깨지지 않게 빈 값으로 받는다
 */
export function scheduleBasisLabel(status: ScheduleStatus, basis: keyof typeof SCHEDULE_BASIS | null | undefined): string | null {
  if (!basis || status === "unknown") return null;
  return SCHEDULE_BASIS[basis] ?? null;
}

/**
 * 가게 칸(StoreCard)에서 영업시간 아래에 따로 한 줄로 두는 근거 글자 (ADR-042).
 * 오늘 알린 것이 없어서(팻말 "소식 없음") 영업시간으로 계산한 상태를 보여 주는 가게에만 있다.
 * 오늘 알린 팻말이 있는 가게는 그 줄에 출처와 시각을 적으므로 없다.
 * 영업시간과 한 줄에 잇지 않는다: 휴대폰 폭에서는 한 줄에 다 들어가지 않아 이 말의 끝이 잘렸다
 */
export function cardBasisLine(store: Pick<StoreSign, "sign" | "schedule_status" | "schedule_basis">): string | null {
  return store.sign === "none" ? scheduleBasisLabel(store.schedule_status, store.schedule_basis) : null;
}

export const PHOTO_CATEGORIES: { id: PhotoCategory; label: string }[] = [
  { id: "store", label: "매장" },
  { id: "food", label: "음식" },
  { id: "daily", label: "일상" },
];

export const STORE_CATEGORIES = CATEGORIES.map((c) => c.name);

/**
 * 내 가게의 "오늘 소식" 버튼 순서 (ADR-038). 영업 중 · 오늘 휴무는 그 위 "오늘의 가게 상태"의 두 칸으로 고른다.
 * 눌려 있는 버튼을 다시 누르면 그 알림을 취소한다 (cancel_notice)
 */
export const QUICK_KINDS: NoticeKind[] = ["early_open", "late_open", "break", "sold_out", "out", "early_close"];

/** 옥천신문이 대신 올릴 때의 버튼 순서: 가게 상태 두 칸이 없는 화면이라 영업 중 · 오늘 쉬어요까지 함께 둔다 */
export const NOTICE_KINDS: NoticeKind[] = ["open", "closed_today", ...QUICK_KINDS];

/** 시각을 함께 고를 수 있는 공지 */
export const TIMED_KINDS: NoticeKind[] = ["early_open", "late_open", "break", "out", "early_close"];

/** 시각을 고를 때 묻는 말 (몰라도 된다) */
export const TIME_QUESTIONS: Partial<Record<NoticeKind, string>> = {
  early_open: "몇 시에 여세요?",
  late_open: "몇 시에 여세요?",
  break: "몇 시까지 쉬세요?",
  out: "몇 시에 돌아오세요?",
  early_close: "몇 시에 닫으세요?",
};

export const SOURCE_STYLES: Record<Source, { label: string; fg: string; bg: string }> = {
  owner: { label: "사장님", fg: "#4E6E44", bg: "#E6F0DF" },
  okcheon: { label: "옥천신문 확인", fg: "#7E5810", bg: "#FFF1CF" },
  neighbor: { label: "이웃 제보", fg: "#6B5D52", bg: "#EFE9DF" },
};

export type ReportStyle = {
  label: string;
  /** 가게 화면 머리말: 확인 전 제보는 "…다는 제보가 있어요"라고만 말한다 (ADR-047) */
  headline: string;
  color: string;
  /** 사장님에게 묻는 질문. 없으면 확인 질문을 만들지 않는다 */
  question: string | null;
  yes: string;
  no: string;
};

export const REPORT_STYLES: Record<ReportKind, ReportStyle> = {
  seen_closed: { label: "문 닫혀 있었어요", headline: "문이 닫혀 있다는 제보가 있어요", color: "#D9706F", question: "오늘 가게 문 닫았나요?", yes: "네, 오늘 쉬어요", no: "아니요, 열었어요" },
  seen_open: { label: "열려 있었어요", headline: "문이 열려 있다는 제보가 있어요", color: "#7E9F72", question: "지금 가게 열려 있나요?", yes: "네, 열었어요", no: "아니요, 쉬어요" },
  seen_sold_out: { label: "재료 다 떨어졌대요", headline: "재료가 다 떨어졌다는 제보가 있어요", color: "#E59A55", question: "재료가 다 떨어졌나요?", yes: "네, 다 팔렸어요", no: "아니요, 있어요" },
  seen_long_line: { label: "줄이 길어요", headline: "줄이 길다는 제보가 있어요", color: "#D9A132", question: null, yes: "", no: "" },
};

export const REPORT_KINDS: ReportKind[] = ["seen_closed", "seen_open", "seen_sold_out", "seen_long_line"];

/** 사장님 쪽지 빠른 문구 */
export const MEMO_CHIPS = ["마감 할인해요", "새 메뉴 나왔어요", "내일은 정상 영업해요"];
/** 옥천신문 대리 등록에서만 더 보이는 쪽지 */
export const PROXY_MEMO_CHIPS = [...MEMO_CHIPS, "개인 사정으로 휴무합니다"];

export const MEMO_MAX = 40;

/** "11:00:00" → "11시", "13:30" → "오후 1시 30분" */
export function formatClock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const ampm = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ampm} ${h12}시${m ? ` ${m}분` : ""}`;
}

/** 시각 뒤에 "로"를 붙인다: "오후 3시로" · "오후 6시 30분으로" (받침 있는 "분" 뒤에는 "으로") */
export function clockWithRo(time: string): string {
  const text = formatClock(time);
  return `${text}${text.endsWith("분") ? "으로" : "로"}`;
}

/** 팻말 큰 문구. 시각이 있으면 덧붙인다 */
export function signTitle(sign: SignKind, atTime: string | null): string {
  const base = signStyle(sign).title;
  if (!atTime) return base;
  if (sign === "late_open" || sign === "early_open") return `${formatClock(atTime)}에 열어요`;
  if (sign === "early_close") return `${formatClock(atTime)}에 닫아요`;
  if (sign === "out") return `${formatClock(atTime)}에 돌아와요`;
  if (sign === "break") return `${formatClock(atTime)}까지 쉬어요`;
  return base;
}

/** 가게 화면 머리말에서 확인 전 제보 옆에 붙이는 칩. 누가 아직 확인하지 않았는지를 말한다 (ADR-047) */
export const CHECKING_CHIP = "사장님 확인 전";

/**
 * 가게 화면 머리말의 주의 색 칩에 쓰는 글자색 (ADR-048 보충).
 * 주의 색 글자(#8A4A0B)는 테두리 · 동그라미와 함께 있는 팻말 도장에서는 주황 묶음으로 읽히지만, 글자만 놓이는 칩에서는 갈색으로 보인다.
 * 이 색은 시안의 주황과 같은 색조(22°)에서, 주의 색 바탕 위 4.5:1 을 지키는 가장 밝은 값이다.
 * 더 밝히면 작은 굵은 글자가 흐려지고, 색조를 더 붉게 하면 휴무의 빨강처럼, 더 누렇게 하면 다시 갈색처럼 보인다
 */
const WARN_CHIP_FG = "#BA4400";

/**
 * 가게 화면 머리말 칩의 색 (ADR-048 보충). 그 팻말의 바탕 · 글자색 그대로인데, 주의 색 팻말만 글자가 주황이다:
 * 사장님이 알린 일찍 · 늦게 열어요, 잠깐 쉬어요, 재료 소진, 일찍 닫아요, 외출 중과 확인 전 제보("사장님 확인 전").
 * 테두리와 동그라미가 있는 팻말 도장(가게 칸 · SignChip)은 이 색을 쓰지 않는다
 */
export function headChipStyle(sign: SignKind): { bg: string; fg: string } {
  const s = signStyle(sign);
  const warn = s.bg === TONE_WARN.bg && s.fg === TONE_WARN.fg;
  return { bg: s.bg, fg: warn ? WARN_CHIP_FG : s.fg };
}

/** 확인 전 제보가 하나뿐일 때 칩 뒤에 적는 말 (ADR-048) */
export const CHECKING_ADVICE = "방문 전 참고해 주세요";

/**
 * 가게 화면 머리말에서 "사장님 확인 전" 칩 뒤에 적는 말 (ADR-048).
 * 같은 내용의 확인 전 제보가 여럿이면 몇 건인지("제보 6건"), 하나뿐이면 "방문 전 참고해 주세요"
 */
export function checkingNote(sameReports: number): string {
  return sameReports > 1 ? `제보 ${sameReports}건` : CHECKING_ADVICE;
}

/**
 * 머리말이 말하는 제보와 같은 내용이고 아직 확인을 기다리는 제보의 수 (ADR-048).
 * 머리말 아래의 "제보 N건"은 "문이 닫혀 있다는 제보"가 몇 건인지로 읽힌다. 그래서 다른 내용의 제보, 이미 확인됐거나 시간이 지나 끝난 제보는 세지 않는다.
 * 어떤 제보가 팻말이 되는지는 여기서 고르지 않는다: kind 는 DB current_sign 이 고른 값(report_kind)이다
 */
export function sameReportCount(reports: Pick<StoreReport, "kind" | "status">[], kind: ReportKind | null): number {
  if (!kind) return 0;
  return reports.filter((r) => r.kind === kind && r.status === "pending").length;
}

/** 가게 화면 "오늘 이웃들의 제보"에서 한 쪽에 보이는 제보 수 (ADR-048) */
export const REPORTS_PER_PAGE = 3;

/** 제보를 세 개씩 한 쪽으로 나눈다. 순서(새 제보부터)는 바꾸지 않는다 */
export function reportPages<T>(reports: T[]): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < reports.length; i += REPORTS_PER_PAGE) pages.push(reports.slice(i, i + REPORTS_PER_PAGE));
  return pages;
}

/**
 * 가게 화면 홈 탭 맨 위의 소식 머리말 (ADR-047). 오늘 알린 팻말이 있을 때만 있다.
 * 확인 전 제보는 누가 무엇을 봤다고 했는지만 말하고, 사장님 · 옥천신문이 알린 것은 큰 팻말 문구를 쓴다.
 * 오늘 알린 것이 없으면 null: 영업시간으로 계산한 상태는 큰 문구로 말하지 않고 칩 + "등록한 영업시간 기준"으로만 보여 준다 (ADR-007)
 */
export function statusHeadline(store: Pick<StoreSign, "sign" | "at_time" | "report_kind">): string | null {
  if (store.sign === "none") return null;
  if (store.sign === "checking") return store.report_kind ? (REPORT_STYLES[store.report_kind]?.headline ?? SIGN_STYLES.checking.title) : SIGN_STYLES.checking.title;
  return signTitle(store.sign, store.at_time);
}

/** 가게 화면 머리말에서 시각 뒤에 적는 출처: "사장님 알림" · "옥천신문 확인" · "이웃 제보". 모르는 값이 와도 깨지지 않게 받는다 */
export function sourceNote(source: Source): string {
  const label = (SOURCE_STYLES[source] ?? SOURCE_STYLES.neighbor).label;
  return source === "owner" ? `${label} 알림` : label;
}

/** 칩 문구 (목록용, 짧게) */
export function signChip(sign: SignKind, atTime: string | null): string {
  const base = signStyle(sign).chip;
  if (!atTime) return base;
  const clock = formatClock(atTime).replace(/^(오전|오후) /, "");
  if (sign === "late_open" || sign === "early_open") return `${clock} 오픈`;
  if (sign === "early_close") return `${clock} 마감`;
  if (sign === "out") return `${clock}까지 외출`;
  if (sign === "break") return `${clock}까지 쉬어요`;
  return base;
}

/** 마을방송 한 줄: 쪽지가 있으면 쪽지, 없으면 공지 문구 */
export function castLine(kind: NoticeKind, atTime: string | null, memo: string | null): string {
  if (memo) return memo;
  if (atTime && TIMED_KINDS.includes(kind)) return signTitle(kind, atTime);
  return signStyle(kind).button;
}

/** "2026-11-07" → "11월 7일" */
export function formatDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${m}월 ${d}일`;
}

/** 임시휴무 기간 문구. 하루면 하루만 */
export function formatRange(start: string, end: string): string {
  return start === end ? formatDate(start) : `${formatDate(start)} ~ ${formatDate(end)}`;
}

/** 오늘 들어온 소식 한 줄 */
export function feedLine(f: Pick<FeedItem, "item_type" | "kind" | "at_time" | "memo" | "closure_start" | "closure_end">): string {
  if (f.item_type === "closure" && f.closure_start && f.closure_end) {
    return `${formatRange(f.closure_start, f.closure_end)} 임시휴무${f.memo ? ` · ${f.memo}` : ""}`;
  }
  if (f.item_type === "post") return f.memo ?? "";
  return castLine(f.kind as NoticeKind, f.at_time, f.memo);
}

/**
 * 홈 "실시간 가게소식"의 글마다 붙는 종류 표시 (ADR-022): 사장님 글은 공지 · 소식을 구별하고,
 * 임시휴무와 팻말 알림(늦게 열어요 · 외출 중 …)은 그 이름과 색을 쓴다
 */
export function feedTag(f: Pick<FeedItem, "item_type" | "kind">): { label: string; bg: string; fg: string } {
  if (f.item_type === "post") {
    // 공지는 노랑(yellow · ink), 소식은 연초록(sage-soft · sage-deep)
    return f.kind === "notice" ? { label: "공지", bg: "#F5C96A", fg: "#5B4636" } : { label: "소식", bg: "#E6F0DF", fg: "#4A6340" };
  }
  const s = f.item_type === "closure" ? SIGN_STYLES.temp_closed : signStyle(f.kind as SignKind);
  return { label: s.chip, bg: s.bg, fg: s.fg };
}

/** 실시간 가게소식 한 줄의 내용. 쪽지 없는 팻말 알림은 종류 표시와 같은 말이 겹치지 않게, 풀어 쓴 문구를 쓴다 */
export function feedDetail(f: Pick<FeedItem, "item_type" | "kind" | "at_time" | "memo" | "closure_start" | "closure_end">): string {
  if (f.item_type === "notice" && !f.memo) return signTitle(f.kind as SignKind, f.at_time);
  return feedLine(f);
}

/** 30분 단위 시각 버튼 (오전 7시 ~ 오후 10시) */
export function timeOptions(from = 7, to = 22): string[] {
  const out: string[] = [];
  for (let h = from; h <= to; h++) {
    out.push(`${String(h).padStart(2, "0")}:00`);
    if (h < to) out.push(`${String(h).padStart(2, "0")}:30`);
  }
  return out;
}

/** 가게마다 가장 최근 것 하나만, 최신순으로 (홈 마을방송이 한 가게로 도배되지 않게) */
export function latestPerStore<T extends { store_id: string; created_at: string }>(items: T[]): T[] {
  const best = new Map<string, T>();
  for (const it of items) {
    const cur = best.get(it.store_id);
    if (!cur || it.created_at > cur.created_at) best.set(it.store_id, it);
  }
  return [...best.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** 사장님 소식 글: 첫 줄은 제목처럼 크게, 나머지는 본문으로 보여 준다 */
export function postParts(body: string): { title: string; rest: string } {
  const text = body.trim();
  const i = text.indexOf("\n");
  return i < 0 ? { title: text, rest: "" } : { title: text.slice(0, i).trim(), rest: text.slice(i + 1).trim() };
}

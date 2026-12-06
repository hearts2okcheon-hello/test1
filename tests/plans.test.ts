import { describe, expect, it } from "vitest";
import { dayLabel, dayLine, dayTone, lastPlanDay, nextDays, planText, specialDays, todayHours, weekChanges, weekHours, weekdayOf, type TodayNotice } from "@/lib/plans";
import type { DayPlan, RegularHours, SignKind, Source, TempClosure } from "@/lib/types";

// 2026-11-13 은 금요일
const HOURS: RegularHours = { mon: [["09:00", "20:00"]], tue: [["09:00", "20:00"]], fri: [["09:00", "20:00"]], sun: null };
const CLOSURES: TempClosure[] = [{ id: "c1", start_date: "2026-11-16", end_date: "2026-11-16", reason: "가족 행사" }];
const PLANS: DayPlan[] = [
  { id: "p1", day: "2026-11-17", kind: "out", start_time: "14:00:00", end_time: "16:00:00", note: "은행" },
  { id: "p2", day: "2026-11-20", kind: "early_close", start_time: null, end_time: "17:00:00", note: null },
];

describe("캘린더 날짜 (T-CAL-07)", () => {
  it("요일과 날짜 문구", () => {
    expect(weekdayOf("2026-11-13")).toBe("fri");
    expect(dayLabel("2026-11-16")).toBe("11/16 (월)");
    expect(nextDays("2026-11-29", 3)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });
  it("오늘부터 한 달 뒤까지", () => {
    expect(lastPlanDay("2026-11-13")).toBe("2026-12-13");
    expect(lastPlanDay("2027-01-31")).toBe("2027-02-28");
  });
});

describe("일정 문구와 색 (T-CAL-08)", () => {
  it("일정 한 줄", () => {
    expect(planText({ kind: "late_open", start_time: "11:00", end_time: null })).toBe("오전 11시에 늦게 열어요");
    expect(planText(PLANS[1])).toBe("오후 5시에 일찍 닫아요");
    expect(planText(PLANS[0])).toBe("오후 2시 ~ 오후 4시 외출");
  });
  it("휴무는 빨강, 일정은 파랑, 평소는 검정", () => {
    expect(dayTone("2026-11-16", HOURS, CLOSURES, PLANS)).toBe("closed");
    expect(dayTone("2026-11-15", HOURS, CLOSURES, PLANS)).toBe("closed"); // 일요일은 쉬는 요일
    expect(dayTone("2026-11-17", HOURS, CLOSURES, PLANS)).toBe("plan");
    expect(dayTone("2026-11-13", HOURS, CLOSURES, PLANS)).toBe("normal");
  });
  it("그날 한 줄", () => {
    expect(dayLine("2026-11-16", HOURS, CLOSURES, PLANS)).toMatchObject({ label: "11/16 (월)", text: "휴무", note: "가족 행사" });
    expect(dayLine("2026-11-17", HOURS, CLOSURES, PLANS).text).toBe("09:00 - 20:00 · 오후 2시 ~ 오후 4시 외출");
    expect(dayLine("2026-11-13", HOURS, CLOSURES, PLANS).text).toBe("09:00 - 20:00");
  });
  it("앞으로 잡힌 특별한 날만 날짜순", () => {
    expect(specialDays("2026-11-13", "2026-12-13", HOURS, CLOSURES, PLANS).map((d) => d.day)).toEqual(["2026-11-16", "2026-11-17", "2026-11-20"]);
  });
});

// 가게 화면 "요일별 영업시간 보기"를 펼친 표와 그 아래 "달라지는 날" (ADR-048). 2026-11-13 은 금요일
describe("요일별 영업시간 표와 1주일 안에 달라지는 날 (T-WEEK-01~02)", () => {
  it("월요일부터 일요일까지 평소 영업시간을 적고, 오늘 요일을 표시한다 (T-WEEK-01)", () => {
    const hours: RegularHours = {
      mon: [["09:00", "20:00"]],
      tue: [
        ["11:00:00", "14:00:00"],
        ["17:00", "21:00"],
      ],
      fri: [["09:00", "20:00"]],
      sat: [],
      sun: null,
    };
    const rows = weekHours(hours, "2026-11-13");
    expect(rows.map((r) => r.label)).toEqual(["월", "화", "수", "목", "금", "토", "일"]);
    expect(rows[0]).toEqual({ weekday: "mon", label: "월", ranges: ["09:00–20:00"], closed: false, today: false });
    // 시간대가 둘이면 둘 다, 초까지 온 시각은 분까지만
    expect(rows[1].ranges).toEqual(["11:00–14:00", "17:00–21:00"]);
    // 등록하지 않은 요일은 비워 둔다: 쉰다고 말하지 않는다
    expect(rows[2]).toMatchObject({ label: "수", ranges: [], closed: false });
    expect(rows[4]).toMatchObject({ label: "금", ranges: ["09:00–20:00"], today: true });
    expect(rows.filter((r) => r.today).map((r) => r.label)).toEqual(["금"]);
    // 쉬는 요일 (빈 목록으로 저장된 것도 쉬는 요일이다 — todayHours 와 같은 기준)
    expect(rows[5]).toMatchObject({ label: "토", ranges: [], closed: true });
    expect(rows[6]).toMatchObject({ label: "일", ranges: [], closed: true });
  });

  it("영업시간을 등록하지 않은 가게는 모든 요일이 비어 있다 (T-WEEK-01)", () => {
    for (const hours of [null, {}] as (RegularHours | null)[]) {
      const rows = weekHours(hours, "2026-11-13");
      expect(rows).toHaveLength(7);
      expect(rows.every((r) => r.ranges.length === 0 && !r.closed)).toBe(true);
    }
  });

  it("내일부터 1주일 안에 평소와 달라지는 날만 날짜순으로 적는다 (T-WEEK-02)", () => {
    // CLOSURES: 11-16(월) 가족 행사. PLANS: 11-17(화) 외출 · 은행, 11-20(금) 일찍 닫아요
    expect(weekChanges("2026-11-13", HOURS, CLOSURES, PLANS)).toEqual([
      { day: "2026-11-16", label: "11/16 (월)", text: "휴무", tone: "closed", note: "가족 행사" },
      { day: "2026-11-17", label: "11/17 (화)", text: "오후 2시 ~ 오후 4시 외출", tone: "plan", note: "은행" },
      { day: "2026-11-20", label: "11/20 (금)", text: "오후 5시에 일찍 닫아요", tone: "plan", note: null },
    ]);
    // 오늘 것은 위의 "오늘 영업 예정"이 말하므로 넣지 않고, 1주일 뒤 같은 요일까지만 본다
    expect(weekChanges("2026-11-16", HOURS, CLOSURES, PLANS).map((d) => d.day)).toEqual(["2026-11-17", "2026-11-20"]);
    expect(weekChanges("2026-11-09", HOURS, CLOSURES, PLANS).map((d) => d.day)).toEqual(["2026-11-16"]);
    expect(weekChanges("2026-11-08", HOURS, CLOSURES, PLANS)).toEqual([]);
    expect(weekChanges("2026-11-13", HOURS, [], [])).toEqual([]);
  });

  it("평소 쉬는 요일에 넣은 일정은 적지 않고, 같은 날 일정이 여럿이면 잇는다 (T-WEEK-02)", () => {
    const plans: DayPlan[] = [
      { id: "a", day: "2026-11-15", kind: "early_close", start_time: null, end_time: "17:00:00", note: null }, // 일요일은 쉬는 요일
      { id: "b", day: "2026-11-17", kind: "late_open", start_time: "11:00:00", end_time: null, note: "병원" },
      { id: "c", day: "2026-11-17", kind: "early_close", start_time: null, end_time: "18:00:00", note: null },
    ];
    expect(weekChanges("2026-11-13", HOURS, [], plans)).toEqual([
      { day: "2026-11-17", label: "11/17 (화)", text: "오전 11시에 늦게 열어요 · 오후 6시에 일찍 닫아요", tone: "plan", note: "병원" },
    ]);
    // 여러 날 이어지는 임시휴무는 날마다 한 줄 (쉬는 요일이 끼어 있어도 그대로 휴무)
    const closures: TempClosure[] = [{ id: "c9", start_date: "2026-11-14", end_date: "2026-11-16", reason: null }];
    expect(weekChanges("2026-11-13", HOURS, closures, []).map((d) => `${d.label} ${d.text}`)).toEqual(["11/14 (토) 휴무", "11/15 (일) 휴무", "11/16 (월) 휴무"]);
  });
});

// 가게 화면 홈 탭의 "오늘 영업 예정" 칸 (ADR-047). 2026-11-18 은 수요일, 11-19 는 목요일, 11-23 은 월요일
describe("가게 화면의 오늘 영업 예정 (T-TODAY-01~04)", () => {
  const plan = (kind: DayPlan["kind"], start: string | null, end: string | null, day = "2026-11-18", note: string | null = null): DayPlan => ({
    id: `${kind}-${start}-${end}`,
    day,
    kind,
    start_time: start,
    end_time: end,
    note,
  });
  const main = (hours: RegularHours, plans: DayPlan[], day = "2026-11-18") => todayHours(day, hours, [], plans).main;

  it("평소대로인 날은 영업시간만 크게 적는다 (T-TODAY-01)", () => {
    expect(todayHours("2026-11-13", HOURS, CLOSURES, PLANS)).toEqual({ kind: "hours", main: ["09:00–20:00"], chips: [], by: null, note: null, hint: null, regular: null });
  });

  it("일찍 닫는 날은 바뀐 시간을 크게, 일정은 칩으로, 평소 시간은 따로 적는다 (T-TODAY-02)", () => {
    expect(todayHours("2026-11-20", HOURS, CLOSURES, PLANS)).toEqual({
      kind: "hours",
      main: ["09:00–17:00"],
      chips: [{ text: "오늘 일찍 닫아요", tone: "plan" }],
      by: "사장님 등록",
      note: null,
      hint: null,
      regular: "평소 금요일 09:00–20:00",
    });
  });

  it("늦게 여는 날, 늦게 열고 일찍 닫는 날 (T-TODAY-02)", () => {
    const late = plan("late_open", "11:00:00", null, "2026-11-23", "병원");
    expect(todayHours("2026-11-23", HOURS, CLOSURES, [late])).toEqual({
      kind: "hours",
      main: ["11:00–20:00"],
      chips: [{ text: "오늘 늦게 열어요", tone: "plan" }],
      by: "사장님 등록",
      note: "병원",
      hint: null,
      regular: "평소 월요일 09:00–20:00",
    });
    const both = todayHours("2026-11-23", HOURS, CLOSURES, [late, plan("early_close", null, "17:20:00", "2026-11-23")]);
    expect(both.main).toEqual(["11:00–17:20"]);
    expect(both.chips.map((c) => c.text)).toEqual(["오늘 늦게 열어요", "오늘 일찍 닫아요"]);
  });

  it("외출은 영업시간을 바꾸지 않고, 칩에 시각을 적는다 (T-TODAY-02)", () => {
    expect(todayHours("2026-11-17", HOURS, CLOSURES, PLANS)).toEqual({
      kind: "hours",
      main: ["09:00–20:00"],
      chips: [{ text: "오후 2시 ~ 오후 4시 외출", tone: "plan" }],
      by: "사장님 등록",
      note: "은행",
      hint: null,
      regular: null,
    });
  });

  it("쉬는 날은 휴무라고 적는다: 임시휴무에는 사유와 평소 시간, 쉬는 요일에는 그 말만 (T-TODAY-03)", () => {
    expect(todayHours("2026-11-16", HOURS, CLOSURES, PLANS)).toEqual({
      kind: "closed",
      main: ["휴무"],
      chips: [{ text: "임시휴무", tone: "closed" }],
      by: null,
      note: "가족 행사",
      hint: null,
      regular: "평소 월요일 09:00–20:00",
    });
    expect(todayHours("2026-11-15", HOURS, CLOSURES, PLANS)).toEqual({ kind: "closed", main: ["휴무"], chips: [{ text: "쉬는 요일", tone: "closed" }], by: null, note: null, hint: null, regular: null });
  });

  it("영업시간을 모르는 날 (T-TODAY-03)", () => {
    expect(todayHours("2026-11-13", null, [], [])).toEqual({ kind: "unknown", main: ["영업시간 정보 없음"], chips: [], by: null, note: null, hint: null, regular: null });
    // 토요일은 적어 둔 영업시간이 없다
    expect(todayHours("2026-11-14", HOURS, CLOSURES, PLANS).kind).toBe("unknown");
  });

  it("시간대가 둘인 날: DB(okc_schedule_status)와 같은 셈으로 줄인다 (T-TODAY-04)", () => {
    const two: RegularHours = { wed: [["10:00", "14:00"], ["17:00", "21:00"]] };
    expect(main(two, [])).toEqual(["10:00–14:00", "17:00–21:00"]);
    expect(main(two, [plan("early_close", null, "20:00:00")])).toEqual(["10:00–14:00", "17:00–20:00"]);
    // 뒤 시간대가 시작하기 전에 닫으면 뒤 시간대는 없다
    expect(main(two, [plan("early_close", null, "13:00:00")])).toEqual(["10:00–13:00"]);
    expect(main(two, [plan("late_open", "11:00:00", null)])).toEqual(["11:00–14:00", "17:00–21:00"]);
    // 앞 시간대가 끝난 뒤에 열면 앞 시간대는 없다. 큰 글자에 그 시각이 없으니 칩에 시각을 적는다
    const late = todayHours("2026-11-18", two, [], [plan("late_open", "15:00:00", null)]);
    expect(late.main).toEqual(["17:00–21:00"]);
    expect(late.chips).toEqual([{ text: "오후 3시에 늦게 열어요", tone: "plan" }]);
    expect(late.regular).toBe("평소 수요일 10:00–14:00, 17:00–21:00");
  });

  it("일정이 영업시간을 모두 지우면 평소 시간을 그대로 두고, 일정을 시각과 함께 적는다 (T-TODAY-04)", () => {
    const one: RegularHours = { wed: [["09:00", "20:00"]] };
    const t = todayHours("2026-11-18", one, [], [plan("early_close", null, "08:00:00")]);
    expect(t.main).toEqual(["09:00–20:00"]);
    expect(t.chips).toEqual([{ text: "오전 8시에 일찍 닫아요", tone: "plan" }]);
    expect(t.regular).toBeNull();
  });

  it("자정을 넘기는 영업시간, 초까지 온 시각 (T-TODAY-04)", () => {
    const night: RegularHours = { wed: [["18:00", "02:00"]] };
    expect(main(night, [])).toEqual(["18:00–02:00"]);
    expect(main(night, [plan("early_close", null, "23:00:00")])).toEqual(["18:00–23:00"]);
    expect(main(night, [plan("late_open", "20:00:00", null)])).toEqual(["20:00–02:00"]);
    expect(main({ wed: [["10:00:00", "18:00:00"]] }, [plan("early_close", null, "17:20:00")])).toEqual(["10:00–17:20"]);
  });
});

// "오늘 소식" 버튼으로 알린 것(DB current_sign 이 고른 팻말)도 오늘 영업 예정에 반영한다 (ADR-047).
// DB 의 okc_schedule_status 가 알림을 보는 것과 같은 셈이다. 확인 전 이웃 제보는 아무것도 바꾸지 않는다.
// 2026-11-13 은 금요일(09:00–20:00, 일정 없음), 11-14 는 토요일(영업시간 모름), 11-15 는 일요일(쉬는 요일), 11-16 은 월요일(임시휴무)
describe("오늘 알린 소식을 반영한 오늘 영업 예정 (T-TODAY-05~07)", () => {
  const FRI = "2026-11-13";
  const notice = (sign: SignKind, at: string | null = null, source: Source | null = "owner"): TodayNotice => ({ sign, at_time: at, source });
  const plan = (kind: DayPlan["kind"], start: string | null, end: string | null, day: string): DayPlan => ({ id: `${kind}-${start}-${end}`, day, kind, start_time: start, end_time: end, note: null });
  /** 알림이 없는 평소 금요일 */
  const plain = { kind: "hours", main: ["09:00–20:00"], chips: [], by: null, note: null, hint: null, regular: null };

  it("시각을 고른 일찍 닫아요 · 늦게 열어요 · 일찍 열어요는 큰 시간을 바꾸고, 누가 알렸는지 적는다 (T-TODAY-05)", () => {
    expect(todayHours(FRI, HOURS, [], [], notice("early_close", "17:00:00"))).toEqual({
      kind: "hours",
      main: ["09:00–17:00"],
      chips: [{ text: "오늘 일찍 닫아요", tone: "plan" }],
      by: "사장님 알림",
      note: null,
      hint: null,
      regular: "평소 금요일 09:00–20:00",
    });
    expect(todayHours(FRI, HOURS, [], [], notice("late_open", "11:30:00", "okcheon"))).toEqual({
      kind: "hours",
      main: ["11:30–20:00"],
      chips: [{ text: "오늘 늦게 열어요", tone: "plan" }],
      by: "옥천신문 확인",
      note: null,
      hint: null,
      regular: "평소 금요일 09:00–20:00",
    });
    expect(todayHours(FRI, HOURS, [], [], notice("early_open", "08:00:00"))).toEqual({
      kind: "hours",
      main: ["08:00–20:00"],
      chips: [{ text: "오늘 일찍 열어요", tone: "plan" }],
      by: "사장님 알림",
      note: null,
      hint: null,
      regular: "평소 금요일 09:00–20:00",
    });
  });

  it("시간대가 둘이거나 자정을 넘기는 날도 DB 와 같은 셈으로 (T-TODAY-05)", () => {
    const two: RegularHours = { fri: [["10:00", "14:00"], ["17:00", "21:00"]] };
    const of = (hours: RegularHours, n: TodayNotice) => todayHours(FRI, hours, [], [], n);
    // 닫는다고 알린 시각 뒤의 시간대는 없다
    expect(of(two, notice("early_close", "13:00:00")).main).toEqual(["10:00–13:00"]);
    // 앞 시간대가 끝난 뒤에 열면 앞 시간대는 없다. 큰 글자에 그 시각이 없으니 칩에 시각을 적는다
    const late = of(two, notice("late_open", "15:00:00"));
    expect(late.main).toEqual(["17:00–21:00"]);
    expect(late.chips).toEqual([{ text: "오후 3시에 늦게 열어요", tone: "plan" }]);
    // 일찍 열어요는 그 시각 뒤에 처음 여는 시간대를 그 시각으로 당긴다
    expect(of(two, notice("early_open", "08:00:00")).main).toEqual(["08:00–14:00", "17:00–21:00"]);
    const gap = of(two, notice("early_open", "15:30:00"));
    expect(gap.main).toEqual(["10:00–14:00", "15:30–21:00"]);
    expect(gap.chips).toEqual([{ text: "오늘 일찍 열어요", tone: "plan" }]);
    // 그 시각에 이미 열려 있는 날은 바꾸지 않는다
    const inside = of(two, notice("early_open", "12:00:00"));
    expect(inside.main).toEqual(["10:00–14:00", "17:00–21:00"]);
    expect(inside.chips).toEqual([{ text: "오후 12시에 일찍 열어요", tone: "plan" }]);
    expect(inside.regular).toBeNull();
    // 자정을 넘기는 영업시간
    const night: RegularHours = { fri: [["18:00", "02:00"]] };
    expect(of(night, notice("early_close", "23:00:00")).main).toEqual(["18:00–23:00"]);
    expect(of(night, notice("late_open", "20:00:00")).main).toEqual(["20:00–02:00"]);
    expect(of(night, notice("early_open", "16:00:00")).main).toEqual(["16:00–02:00"]);
    // 어제부터 이어진 새벽 시간 안의 "일찍 열어요"는 바꾸지 않는다
    expect(of(night, notice("early_open", "01:00:00")).main).toEqual(["18:00–02:00"]);
  });

  it("알린 시각이 영업시간을 바꾸지 못하면 평소 시간을 두고, 칩에 시각을 적는다 (T-TODAY-05)", () => {
    // 여는 시각보다 이른 "일찍 닫아요", 이미 열려 있는 시각의 "일찍 열어요", 여는 시각보다 이른 "늦게 열어요"
    const cases: [TodayNotice, string][] = [
      [notice("early_close", "08:00:00"), "오전 8시에 일찍 닫아요"],
      [notice("early_open", "10:00:00"), "오전 10시에 일찍 열어요"],
      [notice("late_open", "08:30:00"), "오전 8시 30분에 늦게 열어요"],
    ];
    for (const [n, text] of cases) {
      expect(todayHours(FRI, HOURS, [], [], n)).toEqual({ ...plain, chips: [{ text, tone: "plan" }], by: "사장님 알림" });
    }
  });

  it("오늘 쉬어요를 알리면 휴무라고 적는다 (T-TODAY-06)", () => {
    const closed = { kind: "closed", main: ["휴무"], chips: [{ text: "오늘 휴무", tone: "closed" }], by: "사장님 알림", note: null, hint: null, regular: "평소 금요일 09:00–20:00" };
    expect(todayHours(FRI, HOURS, [], [], notice("closed_today"))).toEqual(closed);
    // 캘린더에 넣어 둔 그날 일정(11-20 일찍 닫아요)은 쉬는 날에는 적지 않는다
    expect(todayHours("2026-11-20", HOURS, [], PLANS, notice("closed_today", null, "okcheon"))).toEqual({ ...closed, by: "옥천신문 확인" });
  });

  it("시각을 고르지 않은 알림은 시간을 그대로 두고, 칩과 함께 시각을 모른다고 적는다 (T-TODAY-06)", () => {
    expect(todayHours(FRI, HOURS, [], [], notice("late_open"))).toEqual({ ...plain, chips: [{ text: "오늘 늦게 열어요", tone: "plan" }], by: "사장님 알림", hint: "몇 시에 여는지는 아직 몰라요" });
    expect(todayHours(FRI, HOURS, [], [], notice("early_open"))).toEqual({ ...plain, chips: [{ text: "오늘 일찍 열어요", tone: "plan" }], by: "사장님 알림", hint: "몇 시에 여는지는 아직 몰라요" });
    expect(todayHours(FRI, HOURS, [], [], notice("early_close", null, "okcheon"))).toEqual({ ...plain, chips: [{ text: "오늘 일찍 닫아요", tone: "plan" }], by: "옥천신문 확인", hint: "몇 시에 닫는지는 아직 몰라요" });
  });

  it("영업시간과 상관없는 팻말 · 확인 전 제보 · 소식 없음은 아무것도 바꾸지 않는다 (T-TODAY-06)", () => {
    const cases: (TodayNotice | null)[] = [
      notice("open"),
      notice("out", "15:00:00"),
      notice("break", "14:00:00"),
      notice("sold_out"),
      // 확인 전 이웃 제보는 확정처럼 적으면 안 된다
      notice("checking", null, "neighbor"),
      notice("none", null, null),
      notice("temp_closed"),
      null,
    ];
    for (const n of cases) {
      expect(todayHours(FRI, HOURS, [], [], n)).toEqual(plain);
      // 캘린더 일정이 있는 날도 그대로
      expect(todayHours("2026-11-20", HOURS, CLOSURES, PLANS, n)).toEqual(todayHours("2026-11-20", HOURS, CLOSURES, PLANS));
    }
  });

  it("알림과 캘린더 일정이 함께 있으면 DB 처럼 가장 늦게 여는 · 가장 일찍 닫는 시각을 쓴다 (T-TODAY-07)", () => {
    // 11-17(화): 캘린더의 외출 일정 + 일찍 닫아요 알림
    expect(todayHours("2026-11-17", HOURS, CLOSURES, PLANS, notice("early_close", "17:00:00"))).toEqual({
      kind: "hours",
      main: ["09:00–17:00"],
      chips: [
        { text: "오늘 일찍 닫아요", tone: "plan" },
        { text: "오후 2시 ~ 오후 4시 외출", tone: "plan" },
      ],
      by: "사장님 알림 · 사장님 등록",
      note: "은행",
      hint: null,
      regular: "평소 화요일 09:00–20:00",
    });
    // 11-20(금): 캘린더는 오후 5시, 알림은 오후 6시 → 더 이른 오후 5시에 닫는다
    const both = todayHours("2026-11-20", HOURS, CLOSURES, PLANS, notice("early_close", "18:00:00"));
    expect(both.main).toEqual(["09:00–17:00"]);
    expect(both.chips.map((c) => c.text)).toEqual(["오후 6시에 일찍 닫아요", "오늘 일찍 닫아요"]);
    expect(both.by).toBe("사장님 알림 · 사장님 등록");
    // 같은 시각을 캘린더와 알림으로 두 번 알렸으면 칩은 하나
    const same = todayHours("2026-11-20", HOURS, CLOSURES, PLANS, notice("early_close", "17:00:00"));
    expect(same.main).toEqual(["09:00–17:00"]);
    expect(same.chips).toEqual([{ text: "오늘 일찍 닫아요", tone: "plan" }]);
    expect(same.by).toBe("사장님 알림 · 사장님 등록");
    // 늦게 열어요: 캘린더 오전 11시 + 알림 낮 12시 → 더 늦은 낮 12시에 연다
    const lateP = plan("late_open", "11:00:00", null, FRI);
    const late = todayHours(FRI, HOURS, [], [lateP], notice("late_open", "12:00:00"));
    expect(late.main).toEqual(["12:00–20:00"]);
    expect(late.chips.map((c) => c.text)).toEqual(["오늘 늦게 열어요", "오전 11시에 늦게 열어요"]);
    // 시각을 고르지 않은 알림이어도 캘린더에 시각이 있으면 모른다고 적지 않는다
    const untimed = todayHours(FRI, HOURS, [], [lateP], notice("late_open"));
    expect(untimed.main).toEqual(["11:00–20:00"]);
    expect(untimed.chips).toEqual([{ text: "오늘 늦게 열어요", tone: "plan" }]);
    expect(untimed.hint).toBeNull();
  });

  it("쉬는 날로 등록된 날: 오늘 쉬어요는 그대로 휴무, 연다는 알림이 있으면 크게 휴무라고 적지 않는다 (T-TODAY-07)", () => {
    const SUN = "2026-11-15"; // 쉬는 요일
    const MON = "2026-11-16"; // 임시휴무 "가족 행사"
    const holiday = todayHours(SUN, HOURS, CLOSURES, PLANS);
    const closure = todayHours(MON, HOURS, CLOSURES, PLANS);
    expect(holiday.main).toEqual(["휴무"]);
    expect(closure.main).toEqual(["휴무"]);
    // 오늘 쉬어요 · 확인 전 제보 · 소식 없음은 등록한 휴무를 바꾸지 않는다
    for (const n of [notice("closed_today"), notice("checking", null, "neighbor"), notice("none", null, null), notice("temp_closed")]) {
      expect(todayHours(SUN, HOURS, CLOSURES, PLANS, n)).toEqual(holiday);
      expect(todayHours(MON, HOURS, CLOSURES, PLANS, n)).toEqual(closure);
    }
    // 임시휴무를 넣어 둔 뒤에 사장님 · 옥천신문이 연다고 알렸으면(current_sign 이 알림을 고른 날) 그 요일의 영업시간을 적는다
    expect(todayHours(MON, HOURS, CLOSURES, PLANS, notice("open"))).toEqual(plain);
    expect(todayHours(MON, HOURS, CLOSURES, PLANS, notice("early_close", "15:00:00")).main).toEqual(["09:00–15:00"]);
    // 쉬는 요일에 연다고 알렸으면 "휴무" 대신 평소 쉬는 요일이라고만 적는다 (오늘 몇 시까지 여는지는 모른다)
    expect(todayHours(SUN, HOURS, CLOSURES, PLANS, notice("open"))).toEqual({ kind: "unknown", main: ["평소 쉬는 요일"], chips: [], by: null, note: null, hint: null, regular: null });
    expect(todayHours(SUN, HOURS, CLOSURES, PLANS, notice("late_open", "11:00:00"))).toEqual({
      kind: "unknown",
      main: ["평소 쉬는 요일"],
      chips: [{ text: "오전 11시에 늦게 열어요", tone: "plan" }],
      by: "사장님 알림",
      note: null,
      hint: null,
      regular: null,
    });
  });

  it("영업시간을 모르는 날에 올린 알림 (T-TODAY-07)", () => {
    const SAT = "2026-11-14";
    expect(todayHours(SAT, HOURS, [], [], notice("early_close", "17:00:00"))).toEqual({
      kind: "unknown",
      main: ["영업시간 정보 없음"],
      chips: [{ text: "오후 5시에 일찍 닫아요", tone: "plan" }],
      by: "사장님 알림",
      note: null,
      hint: null,
      regular: null,
    });
    // 큰 시간이 없으니 "시각을 모른다"는 말도 붙이지 않는다
    expect(todayHours(SAT, HOURS, [], [], notice("late_open"))).toEqual({
      kind: "unknown",
      main: ["영업시간 정보 없음"],
      chips: [{ text: "오늘 늦게 열어요", tone: "plan" }],
      by: "사장님 알림",
      note: null,
      hint: null,
      regular: null,
    });
    expect(todayHours(SAT, null, [], [], notice("closed_today"))).toEqual({
      kind: "closed",
      main: ["휴무"],
      chips: [{ text: "오늘 휴무", tone: "closed" }],
      by: "사장님 알림",
      note: null,
      hint: null,
      regular: null,
    });
  });
});

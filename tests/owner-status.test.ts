import { describe, expect, it } from "vitest";
import { ownerStatus } from "@/lib/ownerStatus";
import type { ScheduleStatus, SignKind } from "@/lib/types";

const store = (sign: SignKind, schedule_status: ScheduleStatus, at_time: string | null = null) => ({ sign, schedule_status, at_time });

// T-AUTO-06
describe("ownerStatus: 오늘 알린 것이 없으면 영업시간으로 계산한 상태를 보여 준다", () => {
  it("영업시간 안이면 영업중, 영업 중 칸이 켜져 보인다", () => {
    const s = ownerStatus(store("none", "open"), null);
    expect(s).toMatchObject({ label: "영업중", auto: true, on: "open" });
    expect(s.hint).toContain("자동");
  });

  it("영업시간 밖이면 영업종료, 켜진 칸이 없다", () => {
    expect(ownerStatus(store("none", "closed"), null)).toMatchObject({ label: "영업종료", auto: true, on: null });
  });

  it("쉬는 요일이면 정기휴일", () => {
    expect(ownerStatus(store("none", "regular_holiday"), null)).toMatchObject({ label: "정기휴일", auto: true, on: null });
  });

  it("영업시간을 적지 않았으면 등록하라고 알려 준다 (상태 미확인이라고 하지 않는다)", () => {
    const s = ownerStatus(store("none", "unknown"), null);
    expect(s.auto).toBe(true);
    expect(s.label).not.toContain("미확인");
    expect(s.hint).toContain("영업시간을 등록");
  });

  it("이웃 제보를 확인 중일 때도 영업시간으로 계산한 상태를 보여 준다", () => {
    expect(ownerStatus(store("checking", "open"), null)).toMatchObject({ label: "영업중", auto: true, on: "open" });
  });
});

// T-AUTO-07
describe("ownerStatus: 오늘 알린 것이 있으면 그 알림을 보여 준다", () => {
  it("영업 중이에요: 닫는 시각에 자동으로 끝난다고 알려 준다", () => {
    const s = ownerStatus(store("open", "open"), null);
    expect(s).toMatchObject({ label: "영업중", auto: false, on: "open" });
    expect(s.hint).toContain("닫는 시각");
  });

  it("오늘 쉬어요 · 임시휴무는 오늘 휴무 칸이 켜져 보인다", () => {
    expect(ownerStatus(store("closed_today", "temp_closed"), null)).toMatchObject({ label: "오늘 휴무", auto: false, on: "closed_today" });
    expect(ownerStatus(store("temp_closed", "temp_closed"), null).on).toBe("closed_today");
  });

  it("늦게 열어요처럼 시각이 있는 알림은 시각을 함께 보여 주고, 켜진 칸이 없다", () => {
    const s = ownerStatus(store("late_open", "closed", "10:30:00"), null);
    expect(s.label).toBe("10시 30분 오픈");
    expect(s).toMatchObject({ auto: false, on: null, hint: null });
  });
});

// T-AUTO-08
describe("ownerStatus: 방금 누른 것이 먼저다", () => {
  it("영업시간 밖이어도 영업 중을 누르면 바로 영업중", () => {
    expect(ownerStatus(store("none", "closed"), "open")).toMatchObject({ label: "영업중", auto: false, on: "open" });
  });

  it("영업 중이어도 오늘 휴무를 누르면 바로 오늘 휴무", () => {
    expect(ownerStatus(store("open", "open"), "closed_today")).toMatchObject({ label: "오늘 휴무", auto: false, on: "closed_today" });
  });

  it("늦게 열어요(시각 있음) 뒤에 영업 중을 누르면 앞 알림의 시각은 붙지 않는다", () => {
    expect(ownerStatus(store("late_open", "closed", "10:30:00"), "open").label).toBe("영업중");
  });
});

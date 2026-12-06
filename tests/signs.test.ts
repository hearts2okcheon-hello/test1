import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHECKING_CHIP,
  MOODS,
  clockWithRo,
  NOTICE_KINDS,
  QUICK_KINDS,
  REPORT_KINDS,
  REPORT_STYLES,
  SCHEDULE_STYLES,
  SIGN_STYLES,
  TIMED_KINDS,
  TIME_QUESTIONS,
  cardBasisLine,
  castLine,
  formatClock,
  scheduleBasisLabel,
  scheduleStyle,
  signChip,
  signStyle,
  signTitle,
  sourceNote,
  statusHeadline,
  timeOptions,
} from "@/lib/signs";
import type { ScheduleStatus, SignKind } from "@/lib/types";

describe("팻말 문구", () => {
  it("모든 상태에 칩·제목·색이 있다 (T-BADGE-04: 색 + 글자)", () => {
    for (const s of Object.values(SIGN_STYLES)) {
      expect(s.chip).not.toBe("");
      expect(s.title).not.toBe("");
      expect(s.fg).not.toBe(s.bg);
    }
  });

  it("소식 없음은 '영업 중'이라고 말하지 않는다 (T-SIGN-01)", () => {
    expect(SIGN_STYLES.none.chip).toBe("소식 없음");
    expect(SIGN_STYLES.none.title).not.toContain("영업");
  });

  it("내 가게의 오늘 소식 버튼 6종: 영업 중 · 오늘 휴무는 위의 '오늘의 가게 상태'에 있다 (T-QUICK-06)", () => {
    expect(QUICK_KINDS.map((k) => SIGN_STYLES[k].button)).toEqual(["오늘 일찍 열어요", "오늘 늦게 열어요", "잠깐 쉬어요", "재료 소진", "외출 중", "오늘 일찍 닫아요"]);
  });

  it("옥천신문이 대신 올릴 때는 영업 중 · 오늘 쉬어요까지 8종 (T-QUICK-06)", () => {
    expect(NOTICE_KINDS.map((k) => SIGN_STYLES[k].button)).toEqual([
      "영업 중이에요",
      "오늘 쉬어요",
      "오늘 일찍 열어요",
      "오늘 늦게 열어요",
      "잠깐 쉬어요",
      "재료 소진",
      "외출 중",
      "오늘 일찍 닫아요",
    ]);
  });

  it("시각이 있으면 덧붙인다 (T-SIGN-09)", () => {
    expect(signTitle("late_open", "11:00:00")).toBe("오전 11시에 열어요");
    expect(signTitle("early_close", "17:30")).toBe("오후 5시 30분에 닫아요");
    expect(signTitle("late_open", null)).toBe("조금 늦게 열어요");
    expect(signChip("late_open", "11:00")).toBe("11시 오픈");
    expect(signChip("open", null)).toBe("영업중");
  });

  it("일찍 열어요 · 잠깐 쉬어요도 외출 중처럼 시각을 고를 수 있다 (T-QUICK-07)", () => {
    expect(TIMED_KINDS).toEqual(expect.arrayContaining(["early_open", "late_open", "break", "out", "early_close"]));
    expect(TIMED_KINDS).not.toContain("sold_out");
    expect(TIME_QUESTIONS.early_open).toBe("몇 시에 여세요?");
    expect(TIME_QUESTIONS.break).toBe("몇 시까지 쉬세요?");
    expect(TIME_QUESTIONS.out).toBe("몇 시에 돌아오세요?");
    expect(signTitle("early_open", "08:00")).toBe("오전 8시에 열어요");
    expect(signTitle("early_open", null)).toBe("오늘은 일찍 열어요");
    expect(signChip("early_open", "08:30")).toBe("8시 30분 오픈");
    expect(signTitle("break", "14:00")).toBe("오후 2시까지 쉬어요");
    expect(signTitle("break", null)).toBe("잠깐 쉬고 있어요");
    expect(signChip("break", "14:00")).toBe("2시까지 쉬어요");
    expect(signChip("break", null)).toBe("잠깐 쉬어요");
  });

  it("마을방송 한 줄은 쪽지가 먼저", () => {
    expect(castLine("open", null, "반값 할인!")).toBe("반값 할인!");
    expect(castLine("closed_today", null, null)).toBe("오늘 쉬어요");
    expect(castLine("late_open", "11:00", null)).toBe("오전 11시에 열어요");
    expect(castLine("break", "14:00", null)).toBe("오후 2시까지 쉬어요");
  });
});

describe("영업 상태 문구 (T-QUICK-08)", () => {
  it("문 열기 전은 영업 전, 영업시간 사이는 쉬는 시간, 마친 뒤는 영업종료", () => {
    expect(SCHEDULE_STYLES.before_open.label).toBe("영업 전");
    expect(SCHEDULE_STYLES.break_time.label).toBe("쉬는 시간");
    expect(SCHEDULE_STYLES.closed.label).toBe("영업종료");
    expect(SCHEDULE_STYLES.open.label).toBe("영업중");
  });

  it("모든 상태에 글자와 색이 있다 (색만으로 구분하지 않는다)", () => {
    for (const s of Object.values(SCHEDULE_STYLES)) {
      expect(s.label).not.toBe("");
      expect(s.fg).not.toBe(s.bg);
    }
  });

  it("모르는 값이 와도 화면이 깨지지 않는다: 상태는 '영업시간 정보 없음', 팻말은 '소식 없음'으로", () => {
    expect(scheduleStyle("someday" as ScheduleStatus)).toBe(SCHEDULE_STYLES.unknown);
    expect(scheduleStyle("before_open")).toBe(SCHEDULE_STYLES.before_open);
    expect(signStyle("someday" as SignKind)).toBe(SIGN_STYLES.none);
    expect(signStyle("break")).toBe(SIGN_STYLES.break);
    expect(signChip("someday" as SignKind, "10:00")).toBe("소식 없음");
    expect(signTitle("someday" as SignKind, null)).toBe(SIGN_STYLES.none.title);
  });
});

describe("영업 상태의 근거 글자 (T-CARD-01)", () => {
  const COMPUTED: ScheduleStatus[] = ["open", "before_open", "break_time", "closed", "regular_holiday", "temp_closed"];

  it("등록한 영업시간으로 계산한 상태에는 늘 '등록한 영업시간 기준' (영업중만이 아니다)", () => {
    for (const status of COMPUTED) expect(scheduleBasisLabel(status, "hours")).toBe("등록한 영업시간 기준");
  });

  it("오늘 알린 것으로 정해진 상태는 '오늘 알림 기준'", () => {
    for (const status of COMPUTED) expect(scheduleBasisLabel(status, "notice")).toBe("오늘 알림 기준");
  });

  it("영업시간을 몰라 계산하지 못한 상태와, 근거를 모르는 값에는 붙이지 않는다", () => {
    expect(scheduleBasisLabel("unknown", "hours")).toBeNull();
    expect(scheduleBasisLabel("open", null)).toBeNull();
    expect(scheduleBasisLabel("open", undefined)).toBeNull();
    expect(scheduleBasisLabel("open", "someday" as "hours")).toBeNull();
  });
});

describe("가게 칸의 근거 줄 (T-CARD-02)", () => {
  const card = (sign: SignKind, schedule_status: ScheduleStatus, schedule_basis: "notice" | "hours" = "hours") => ({ sign, schedule_status, schedule_basis });

  it("오늘 알린 것이 없는 가게는 계산한 상태마다 근거 줄이 따로 있다 (영업시간 줄에 잇지 않는다)", () => {
    for (const status of ["open", "before_open", "break_time", "closed", "regular_holiday"] as ScheduleStatus[]) {
      expect(cardBasisLine(card("none", status))).toBe("등록한 영업시간 기준");
    }
  });

  it("오늘 알린 팻말이 있는 가게에는 없다 (그 줄에는 출처와 시각을 적는다)", () => {
    expect(cardBasisLine(card("open", "open", "notice"))).toBeNull();
    expect(cardBasisLine(card("out", "break_time", "notice"))).toBeNull();
    expect(cardBasisLine(card("checking", "open"))).toBeNull();
  });

  it("영업시간을 모르는 가게에는 없다", () => {
    expect(cardBasisLine(card("none", "unknown"))).toBeNull();
  });
});

describe("제보", () => {
  it("버튼 4종, 줄이 길어요만 확인 질문이 없다 (T-REPORT-12)", () => {
    expect(REPORT_KINDS.map((k) => REPORT_STYLES[k].label)).toEqual(["문 닫혀 있었어요", "열려 있었어요", "재료 다 떨어졌대요", "줄이 길어요"]);
    expect(REPORT_STYLES.seen_long_line.question).toBeNull();
    expect(REPORT_STYLES.seen_closed.question).toBe("오늘 가게 문 닫았나요?");
  });
});

// 가게 화면 홈 탭 맨 위의 소식 머리말 (ADR-047)
describe("가게 화면의 소식 머리말 (T-HEAD-01~02)", () => {
  const head = (sign: SignKind, at_time: string | null = null, report_kind: (typeof REPORT_KINDS)[number] | null = null) => statusHeadline({ sign, at_time, report_kind });

  it("확인 전 제보는 \"…다는 제보가 있어요\"라고만 말한다: 확정처럼 보이면 안 된다 (T-HEAD-01)", () => {
    expect(head("checking", null, "seen_closed")).toBe("문이 닫혀 있다는 제보가 있어요");
    expect(head("checking", null, "seen_open")).toBe("문이 열려 있다는 제보가 있어요");
    expect(head("checking", null, "seen_sold_out")).toBe("재료가 다 떨어졌다는 제보가 있어요");
    for (const k of REPORT_KINDS) expect(REPORT_STYLES[k].headline.endsWith("제보가 있어요")).toBe(true);
    // 머리말 옆 칩은 "확인 중"이 아니라 누가 아직 확인하지 않았는지를 말한다
    expect(CHECKING_CHIP).toBe("사장님 확인 전");
    // 어떤 제보인지 모르면 확인 중이라고만 말한다
    expect(head("checking")).toBe("사장님께 확인 중이에요");
  });

  it("사장님 · 옥천신문이 알린 팻말은 큰 문구 그대로, 오늘 소식이 없으면 머리말이 없다 (T-HEAD-02)", () => {
    expect(head("open")).toBe("오늘도 열었어요");
    expect(head("early_close", "17:20:00")).toBe("오후 5시 20분에 닫아요");
    expect(head("closed_today")).toBe("오늘은 쉬어요");
    expect(head("temp_closed")).toBe("임시휴무 중이에요");
    // 영업시간으로 계산한 상태는 큰 머리말로 말하지 않는다 (ADR-007). 칩 + "등록한 영업시간 기준"으로만 보여 준다
    expect(head("none")).toBeNull();
  });

  it("머리말 아래에는 시각 뒤에 누가 알렸는지 적는다 (T-HEAD-02)", () => {
    expect(sourceNote("owner")).toBe("사장님 알림");
    expect(sourceNote("okcheon")).toBe("옥천신문 확인");
    expect(sourceNote("neighbor")).toBe("이웃 제보");
  });
});

describe("오소리 표정 그림 (T-OSORI-01)", () => {
  it("표정마다 그림 파일이 있고, 이웃 제보 줄에 쓰는 흐린 눈이 있다", () => {
    for (const m of MOODS) expect({ mood: m, file: existsSync(join(process.cwd(), "public", "osori", `${m}.webp`)) }).toEqual({ mood: m, file: true });
    expect(MOODS).toContain("squint");
  });
});

describe("시각", () => {
  it("formatClock", () => {
    expect(formatClock("00:00")).toBe("오전 12시");
    expect(formatClock("12:00:00")).toBe("오후 12시");
    expect(formatClock("09:05")).toBe("오전 9시 5분");
  });

  it("timeOptions 는 30분 단위", () => {
    const t = timeOptions(7, 8);
    expect(t).toEqual(["07:00", "07:30", "08:00"]);
  });
});

describe("시각 뒤의 \"로\" (T-CLOCK-01)", () => {
  it("정각은 \"시로\", 분이 있으면 \"분으로\"", () => {
    expect(clockWithRo("15:00")).toBe("오후 3시로");
    expect(clockWithRo("18:30")).toBe("오후 6시 30분으로");
    expect(clockWithRo("09:00:00")).toBe("오전 9시로");
  });
});

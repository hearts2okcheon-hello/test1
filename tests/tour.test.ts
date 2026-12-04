import { describe, expect, it } from "vitest";
import {
  GUIDES,
  PRACTICE_BODY,
  basicSteps,
  guideToStart,
  isFinished,
  noticeTap,
  practiceDay,
  readRecords,
  stepNumber,
  withRecord,
  type GuideId,
} from "@/lib/tour";

const ids = (steps: readonly { id: string }[]) => steps.map((s) => s.id);
const none: Record<GuideId, boolean> = { basic: false, story: false, store: false, calendar: false };

describe("기본 안내의 단계 (T-TOUR-01)", () => {
  it("브라우저에서 로그인 전이면 앱 설치 → 검색 → 소통광장 → 내 공간(+ 카카오 로그인)", () => {
    expect(ids(basicSteps({ standalone: false, signedIn: false }))).toEqual(["install", "search", "plaza", "my", "login"]);
  });

  it("홈 화면 앱이면 앱 설치를 빼고, 번호도 실제로 보여 주는 단계만 센다 (1/3~3/3)", () => {
    const steps = basicSteps({ standalone: true, signedIn: false });
    expect(ids(steps)).toEqual(["search", "plaza", "my", "login"]);
    expect(steps.map((_, i) => stepNumber(steps, i))).toEqual([
      { n: 1, total: 3 },
      { n: 2, total: 3 },
      { n: 3, total: 3 },
      { n: 3, total: 3 },
    ]);
  });

  it("카카오 로그인 안내는 내 공간 단계의 하위 안내라 같은 번호(4/4)를 쓴다", () => {
    const steps = basicSteps({ standalone: false, signedIn: false });
    expect(stepNumber(steps, 3)).toEqual({ n: 4, total: 4 });
    expect(stepNumber(steps, 4)).toEqual({ n: 4, total: 4 });
  });

  it("로그인한 사람은 카카오 로그인 안내만 빼고 나머지는 그대로", () => {
    expect(ids(basicSteps({ standalone: false, signedIn: true }))).toEqual(["install", "search", "plaza", "my"]);
  });

  it("앱 설치 · 검색 · 소통광장은 설명만 한다 (짚은 곳을 눌러도 넘어가지 않는다)", () => {
    const by = Object.fromEntries(GUIDES.basic.steps.map((s) => [s.id, s]));
    for (const id of ["install", "search", "plaza"]) expect(by[id].interactive).toBeFalsy();
    expect(by.my.interactive).toBe(true);
    expect(by.login.targets).toEqual(["kakao"]);
    expect(by.login.page).toBe("/owner");
  });

  it("기본 안내의 마지막 버튼은 완료", () => {
    expect(GUIDES.basic.finish).toBe("완료");
  });
});

describe("기능별 체험의 단계 (T-TOUR-03)", () => {
  it("동네이야기: 연필 → 내용 → 작성자 → 올리기 (1/4~4/4)", () => {
    const steps = GUIDES.story.steps;
    expect(ids(steps)).toEqual(["pen", "body", "author", "post"]);
    expect(stepNumber(steps, 3)).toEqual({ n: 4, total: 4 });
  });

  it("내 가게: 외출 중 → 돌아올 시간 → 알리기 (1/3~3/3). 내 가게 메뉴를 누르라는 단계는 없다", () => {
    const steps = GUIDES.store.steps;
    expect(ids(steps)).toEqual(["out", "time", "send"]);
    expect(steps.every((s) => s.page === "/owner/store")).toBe(true);
    expect(stepNumber(steps, 2)).toEqual({ n: 3, total: 3 });
  });

  it("가게 캘린더: 메뉴 → 기간 설정 → 휴무 → 저장 (1/4~4/4)", () => {
    const steps = GUIDES.calendar.steps;
    expect(ids(steps)).toEqual(["menu", "period", "kind", "save"]);
    expect(steps.map((s) => s.page)).toEqual(["/owner", "/owner/calendar", "/owner/calendar", "/owner/calendar"]);
  });

  it("기간 설정이 열리면 날짜 칸으로 강조를 옮긴다 (앞의 것이 보이면 그것만 짚는다)", () => {
    const period = GUIDES.calendar.steps.find((s) => s.id === "period")!;
    expect(period.targets).toEqual(["cal-dates", "cal-period"]);
  });

  it("입력하는 단계(내용 · 시간 · 기간)는 칸을 눌렀다고 넘어가지 않는다", () => {
    const steps = [...GUIDES.story.steps, ...GUIDES.store.steps, ...GUIDES.calendar.steps];
    for (const id of ["body", "time", "period"]) {
      expect(steps.find((s) => s.id === id)!.advanceOn ?? []).toEqual([]);
    }
  });

  it("체험의 마지막 단계는 실제로 올라가지 않는다고 알린다", () => {
    expect(GUIDES.story.steps.at(-1)!.note).toBe("연습 내용은 실제로 게시되지 않아요.");
    expect(GUIDES.store.steps.at(-1)!.note).toContain("실제 영업 상태가 바뀌거나 소식이 게시되지 않아요");
    expect(GUIDES.calendar.steps.at(-1)!.note).toBe("연습 일정은 실제로 등록되지 않아요.");
  });

  it("체험 안내는 실제 버튼 이름을 쓴다 (캘린더는 저장하기, 동네이야기는 올리기)", () => {
    expect(GUIDES.calendar.steps.at(-1)!.body).toContain("저장하기");
    expect(GUIDES.story.steps.at(-1)!.body).toContain("올리기");
  });

  it("체험은 연습(practice), 기본 안내는 아니다", () => {
    expect(GUIDES.basic.practice).toBe(false);
    for (const id of ["story", "store", "calendar"] as const) expect(GUIDES[id].practice).toBe(true);
  });

  it("연습 예시 문장", () => {
    expect(PRACTICE_BODY).toBe("우리 동네 산책길을 추천해요.");
  });
});

describe("어떤 안내를 띄울지 (T-TOUR-02 · T-TOUR-04)", () => {
  const base = { path: "/", inApp: false, signedIn: false, finished: none, hasNoticeOut: false, hasCalendarMenu: false };

  it("홈을 처음 열면 기본 안내. 카카오톡 같은 앱 안이거나 이미 끝냈으면 띄우지 않는다", () => {
    expect(guideToStart(base)).toBe("basic");
    expect(guideToStart({ ...base, inApp: true })).toBeNull();
    expect(guideToStart({ ...base, finished: { ...none, basic: true } })).toBeNull();
  });

  it("소통광장을 처음 연 로그인한 사람에게 동네이야기 체험. 로그인 전에는 띄우지 않는다", () => {
    expect(guideToStart({ ...base, path: "/news", signedIn: true })).toBe("story");
    expect(guideToStart({ ...base, path: "/news", signedIn: false })).toBeNull();
    expect(guideToStart({ ...base, path: "/news", signedIn: true, finished: { ...none, story: true } })).toBeNull();
  });

  it("내 가게 화면에 들어왔고 외출 중 버튼이 있으면 내 가게 체험. 내 공간에서는 띄우지 않는다", () => {
    expect(guideToStart({ ...base, path: "/owner/store", hasNoticeOut: true })).toBe("store");
    expect(guideToStart({ ...base, path: "/owner/store", hasNoticeOut: false })).toBeNull();
    expect(guideToStart({ ...base, path: "/owner", hasNoticeOut: true })).toBeNull();
  });

  it("가게가 있는 사장님이 내 공간을 열면 캘린더 체험 (가게 캘린더 메뉴가 있을 때만)", () => {
    expect(guideToStart({ ...base, path: "/owner", hasCalendarMenu: true })).toBe("calendar");
    expect(guideToStart({ ...base, path: "/owner", hasCalendarMenu: false })).toBeNull();
    expect(guideToStart({ ...base, path: "/owner", hasCalendarMenu: true, finished: { ...none, calendar: true } })).toBeNull();
  });

  it("다른 화면에서는 아무것도 띄우지 않는다", () => {
    for (const path of ["/stores", "/stores/abc", "/alerts", "/admin", "/owner/news"]) {
      expect(guideToStart({ ...base, path, signedIn: true, hasNoticeOut: true, hasCalendarMenu: true })).toBeNull();
    }
  });
});

describe("안내 기록 (T-TOUR-05)", () => {
  const at = "2026-12-04T10:00:00.000Z";

  it("빈 기록에서는 아무것도 끝내지 않았다", () => {
    const r = readRecords(null, { basic: false, owner: false });
    for (const g of Object.values(GUIDES)) expect(isFinished(r, g)).toBe(false);
  });

  it("완료 · 건너뜀은 끝낸 것, 진행 중은 아니다 (다시 띄운다)", () => {
    let r = readRecords(null, { basic: false, owner: false });
    r = withRecord(r, GUIDES.story, "in_progress", "body", at);
    expect(isFinished(r, GUIDES.story)).toBe(false);
    r = withRecord(r, GUIDES.story, "skipped", "author", at);
    expect(isFinished(r, GUIDES.story)).toBe(true);
    expect(r.story).toEqual({ version: GUIDES.story.version, status: "skipped", step: "author", at });
  });

  it("하나를 건너뛰어도 다른 안내는 끝내지 않는다", () => {
    const r = withRecord({}, GUIDES.store, "skipped", "out", at);
    expect(isFinished(r, GUIDES.store)).toBe(true);
    expect(isFinished(r, GUIDES.calendar)).toBe(false);
    expect(isFinished(r, GUIDES.basic)).toBe(false);
  });

  it("안내 버전이 올라가면 그 안내만 다시 띄운다", () => {
    const r = withRecord({}, GUIDES.basic, "done", "my", at);
    expect(isFinished(r, { ...GUIDES.basic, version: GUIDES.basic.version + 1 })).toBe(false);
    expect(isFinished(r, GUIDES.basic)).toBe(true);
  });

  it("예전 기록(ok-tour-done · ok-owner-tour-done)은 버전 1 안내를 끝낸 것으로 옮긴다", () => {
    const r = readRecords(null, { basic: true, owner: true });
    expect(isFinished(r, { id: "basic", version: 1 })).toBe(true);
    expect(isFinished(r, { id: "store", version: 1 })).toBe(true);
    expect(isFinished(r, { id: "calendar", version: 1 })).toBe(false);
  });

  it("버전 2: 이미 본 기기(버전 1 기록 · 예전 기록)에도 모든 안내를 한 번씩 다시 띄운다", () => {
    const at1 = "2026-12-04T09:00:00.000Z";
    let old = {};
    for (const id of ["basic", "story", "store", "calendar"] as const) old = withRecord(old, { id, version: 1 }, "done", GUIDES[id].steps[0].id, at1);
    for (const g of Object.values(GUIDES)) {
      expect(g.version).toBe(2);
      expect(isFinished(readRecords(JSON.stringify(old), { basic: true, owner: true }), g)).toBe(false);
    }
    expect(isFinished(readRecords(null, { basic: true, owner: true }), GUIDES.basic)).toBe(false);
    // 다시 한 번 보고 나면(완료 · 건너뜀) 또 뜨지 않는다
    expect(isFinished(withRecord(old, GUIDES.basic, "skipped", "search", at), GUIDES.basic)).toBe(true);
  });

  it("저장한 글을 되읽는다. 깨진 글은 빈 기록으로 본다", () => {
    const saved = JSON.stringify(withRecord({}, GUIDES.calendar, "done", "save", at));
    expect(isFinished(readRecords(saved, { basic: false, owner: false }), GUIDES.calendar)).toBe(true);
    expect(readRecords("{깨짐", { basic: false, owner: false })).toEqual({});
    expect(readRecords("[1,2]", { basic: false, owner: false })).toEqual({});
  });

  it("받은 기록을 바꾸지 않는다", () => {
    const before = {};
    withRecord(before, GUIDES.basic, "done", "my", at);
    expect(before).toEqual({});
  });
});

describe("연습 중에는 실제로 올리지 않는다 (T-TOUR-06)", () => {
  it("연습 중 외출 중을 누르면 방송하지 않고 시간 고르기만 연다", () => {
    expect(noticeTap({ practicing: true, kind: "out", on: false })).toBe("practice-open");
    expect(noticeTap({ practicing: true, kind: "out", on: true })).toBe("practice-open");
  });

  it("연습 중 다른 버튼은 아무 일도 하지 않는다 (취소도 하지 않는다)", () => {
    expect(noticeTap({ practicing: true, kind: "closed", on: false })).toBe("none");
    expect(noticeTap({ practicing: true, kind: "closed", on: true })).toBe("none");
  });

  it("연습이 아니면 원래대로: 켜진 버튼은 취소, 아니면 방송", () => {
    expect(noticeTap({ practicing: false, kind: "out", on: false })).toBe("post");
    expect(noticeTap({ practicing: false, kind: "out", on: true })).toBe("cancel");
  });

  it("캘린더 연습 예시 기간은 내일 하루 (오늘 이후의 유효한 날짜)", () => {
    expect(practiceDay("2026-12-04")).toBe("2026-12-05");
    expect(practiceDay("2026-12-31")).toBe("2027-01-01");
    expect(practiceDay("2027-02-28")).toBe("2027-03-01");
  });
});

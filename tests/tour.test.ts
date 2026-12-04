import { describe, expect, it } from "vitest";
import { OWNER_STEPS, OWNER_TOUR, OWNER_TOUR_KEY, TOUR_KEY, TOUR_STEPS, residentTour, shouldStartOwnerTour, shouldStartTour, tourSteps } from "@/lib/tour";

describe("사장님 안내의 단계 (T-TOUR-03)", () => {
  it("내 가게 → 외출 중 → 돌아올 시간 → 알리기, 네 단계", () => {
    expect(OWNER_STEPS.map((s) => s.id)).toEqual(["store", "out", "time", "send"]);
  });

  it("내 가게는 내 공간에서, 나머지는 내 가게 화면에서", () => {
    expect(OWNER_STEPS.map((s) => s.page)).toEqual(["/owner", "/owner/store", "/owner/store", "/owner/store"]);
  });

  it("외출 중 단계는 실제 외출 중 버튼을 짚고, 시간 · 알리기는 안내가 띄우는 연습 화면에서 한다", () => {
    const by = Object.fromEntries(OWNER_STEPS.map((s) => [s.id, s]));
    expect(by.out.targets).toEqual(["notice-out"]);
    expect(by.out.practice).toBeFalsy();
    expect(by.time.practice).toBe(true);
    expect(by.send.practice).toBe(true);
    expect(by.time.targets).toEqual(["practice-time"]);
    expect(by.send.targets).toEqual(["practice-send"]);
  });

  it("외출 중 · 알리기 단계는 실제로 올라가지 않는다고 알린다", () => {
    const by = Object.fromEntries(OWNER_STEPS.map((s) => [s.id, s]));
    expect(by.out.note).toContain("실제로 게시되지 않아요");
    expect(by.send.note).toContain("실제로 게시되지 않아요");
  });

  it("마지막 버튼은 주민 안내는 시작하기 · 이전, 사장님 안내는 완료 · 건너뛰기. 끝낸 표시는 따로 적는다", () => {
    expect(residentTour({ standalone: false })).toMatchObject({ finish: "시작하기", backOnLast: true, key: TOUR_KEY });
    expect(OWNER_TOUR).toMatchObject({ finish: "완료", backOnLast: false, key: OWNER_TOUR_KEY });
    expect(TOUR_KEY).not.toBe(OWNER_TOUR_KEY);
  });
});

describe("사장님 안내를 띄울지 (T-TOUR-04)", () => {
  const base = { done: false, path: "/owner", hasStore: true };

  it("가게가 있는 사장님이 내 공간을 처음 열면 띄운다", () => {
    expect(shouldStartOwnerTour(base)).toBe(true);
  });

  it("가게가 없으면(주민 · 아직 등록 전) 띄우지 않는다", () => {
    expect(shouldStartOwnerTour({ ...base, hasStore: false })).toBe(false);
  });

  it("한 번 끝냈으면 다시 띄우지 않는다", () => {
    expect(shouldStartOwnerTour({ ...base, done: true })).toBe(false);
  });

  it("내 공간이 아닌 화면에서는 띄우지 않는다", () => {
    for (const path of ["/", "/owner/store", "/owner/news", "/news"]) {
      expect(shouldStartOwnerTour({ ...base, path })).toBe(false);
    }
  });
});

describe("처음 쓰는 사람 안내의 단계 (T-TOUR-01)", () => {
  it("홈 화면에 추가하기 전(브라우저)에는 앱 설치부터 세 단계", () => {
    expect(tourSteps({ standalone: false }).map((s) => s.id)).toEqual(["install", "plaza", "my"]);
  });

  it("홈 화면 앱으로 열었으면 앱 설치 단계는 빼고 두 단계", () => {
    expect(tourSteps({ standalone: true }).map((s) => s.id)).toEqual(["plaza", "my"]);
  });

  it("앱 설치 · 소통광장은 홈에서, 내 공간은 내 공간 화면에서 보여 준다", () => {
    const page = Object.fromEntries(TOUR_STEPS.map((s) => [s.id, s.page]));
    expect(page).toEqual({ install: "/", plaza: "/", my: "/owner" });
  });

  it("모든 단계에 제목 · 설명 · 가리킬 곳이 있다", () => {
    for (const s of TOUR_STEPS) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.body.length).toBeGreaterThan(0);
      expect(s.targets.length).toBeGreaterThan(0);
    }
  });

  it("받은 목록을 바꾸지 않는다", () => {
    const before = TOUR_STEPS.map((s) => s.id);
    tourSteps({ standalone: true });
    expect(TOUR_STEPS.map((s) => s.id)).toEqual(before);
  });
});

describe("안내를 띄울지 (T-TOUR-02)", () => {
  const base = { done: false, path: "/", inApp: false };

  it("처음 홈을 연 사람에게만 띄운다", () => {
    expect(shouldStartTour(base)).toBe(true);
  });

  it("한 번 끝냈거나 건너뛰었으면 다시 띄우지 않는다", () => {
    expect(shouldStartTour({ ...base, done: true })).toBe(false);
  });

  it("홈이 아닌 화면(가게 · 소통광장 · 내 공간)으로 들어왔으면 띄우지 않는다", () => {
    for (const path of ["/stores/abc", "/stores", "/news", "/owner", "/admin"]) {
      expect(shouldStartTour({ ...base, path })).toBe(false);
    }
  });

  it("카카오톡 같은 앱 안에서 열었으면 띄우지 않는다 (사파리 · 크롬으로 넘어간 뒤에 띄운다)", () => {
    expect(shouldStartTour({ ...base, inApp: true })).toBe(false);
  });
});

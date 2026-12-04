import { describe, expect, it } from "vitest";
import { TOUR_STEPS, shouldStartTour, tourSteps } from "@/lib/tour";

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

import { describe, expect, it } from "vitest";
import { articleDate } from "@/lib/bookmarks";

// T-BOOK-11
describe("articleDate: 기사가 올라온 날", () => {
  const now = new Date("2026-12-01T03:00:00Z"); // 서울 12월 1일 낮 12시

  it("올해 기사는 달과 날만", () => {
    expect(articleDate("2026-11-28 09:10", now)).toBe("11월 28일");
    expect(articleDate("2026-12-01T07:46:00+09:00", now)).toBe("12월 1일");
  });

  it("다른 해 기사는 해를 함께 (보관함에는 오래된 기사도 남는다)", () => {
    expect(articleDate("2025-11-28 09:10", now)).toBe("2025년 11월 28일");
  });

  it("해가 바뀌는 날은 서울 날짜로 올해를 정한다", () => {
    // 세계 표준시로는 아직 2026년 12월 31일 저녁이지만 서울은 2027년 1월 1일 새벽
    expect(articleDate("2026-12-31 23:00", new Date("2026-12-31T16:00:00Z"))).toBe("2026년 12월 31일");
    expect(articleDate("2027-01-01 00:30", new Date("2026-12-31T16:00:00Z"))).toBe("1월 1일");
  });

  it("날짜를 모르면 null", () => {
    expect(articleDate(null, now)).toBeNull();
    expect(articleDate("어제", now)).toBeNull();
    expect(articleDate("", now)).toBeNull();
  });
});

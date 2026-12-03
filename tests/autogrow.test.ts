import { describe, expect, it } from "vitest";
import { fieldHeight, maxFieldHeight } from "@/lib/autogrow";

// T-CMT-04
describe("댓글 칸은 쓰는 만큼 늘어나고, 네 줄을 넘으면 칸 안에서 스크롤한다", () => {
  // 댓글 칸: 줄 높이 24, 위아래 안쪽 여백 10 + 10, 테두리 2 + 2
  const max = maxFieldHeight(24, 20, 4, 4);

  it("가장 높을 때는 실제 줄 높이로 센 네 줄 + 위아래 여백 + 테두리 (글자 수로 어림하지 않는다)", () => {
    expect(max).toBe(120);
    expect(maxFieldHeight(22.4, 16, 2, 4)).toBe(108);
  });

  it("한 줄 ~ 네 줄: 내용 높이 그대로, 칸 안 스크롤 없음", () => {
    expect(fieldHeight(48, max)).toEqual({ height: 48, scroll: false });
    expect(fieldHeight(96, max)).toEqual({ height: 96, scroll: false });
    expect(fieldHeight(120, max)).toEqual({ height: 120, scroll: false });
  });

  it("네 줄을 넘으면 높이는 네 줄에서 멈추고 칸 안에서 스크롤", () => {
    expect(fieldHeight(144, max)).toEqual({ height: 120, scroll: true });
    expect(fieldHeight(600, max)).toEqual({ height: 120, scroll: true });
  });

  it("지우면 내용에 맞춰 다시 줄어든다", () => {
    expect(fieldHeight(72, max)).toEqual({ height: 72, scroll: false });
  });

  it("끝없이 늘어나는 칸(글쓰기의 내용)은 한도가 없다", () => {
    expect(fieldHeight(900, null)).toEqual({ height: 900, scroll: false });
  });
});

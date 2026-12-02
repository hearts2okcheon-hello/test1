import { describe, expect, it } from "vitest";
import { COMMENT_PAGE, commentThreads, latestComments, repliesLabel, repliesOpen } from "@/lib/comments";

// T-CMT-01
describe("latestComments: 댓글은 가장 새 것 몇 개만 먼저 보여 준다", () => {
  const list = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i + 1}` }));
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

  it("처음에는 가장 새 것 세 개 (쓴 순서 그대로, 새 댓글이 맨 아래)", () => {
    expect(COMMENT_PAGE).toBe(3);
    const { shown, more } = latestComments(list(5), false);
    expect(ids(shown)).toEqual(["c3", "c4", "c5"]);
    expect(more).toBe(2);
  });

  it("세 개까지는 모두 보이고 더 보기가 없다", () => {
    expect(latestComments(list(3), false)).toEqual({ shown: list(3), more: 0 });
    expect(latestComments(list(1), false)).toEqual({ shown: list(1), more: 0 });
    expect(latestComments([], false)).toEqual({ shown: [], more: 0 });
  });

  it("더 보기를 누르면 처음 쓴 댓글부터 모두", () => {
    const { shown, more } = latestComments(list(5), true);
    expect(ids(shown)).toEqual(["c1", "c2", "c3", "c4", "c5"]);
    expect(more).toBe(0);
  });

  it("몇 개를 먼저 보일지 정할 수 있다", () => {
    const { shown, more } = latestComments(list(5), false, 2);
    expect(ids(shown)).toEqual(["c4", "c5"]);
    expect(more).toBe(3);
  });
});

// T-CMT-02
describe("commentThreads: 댓글과 그 답글을 묶는다 (답글은 한 단계)", () => {
  const c = (id: string, parent_id: string | null = null) => ({ id, parent_id });

  it("댓글은 쓴 순서대로, 답글은 그 댓글 아래에 쓴 순서대로", () => {
    const threads = commentThreads([c("a"), c("b"), c("a1", "a"), c("c"), c("a2", "a"), c("b1", "b")]);
    expect(threads.map((t) => t.comment.id)).toEqual(["a", "b", "c"]);
    expect(threads.map((t) => t.replies.map((r) => r.id))).toEqual([["a1", "a2"], ["b1"], []]);
  });

  it("답글이 없으면 댓글만", () => {
    expect(commentThreads([c("a")])).toEqual([{ comment: c("a"), replies: [] }]);
    expect(commentThreads([])).toEqual([]);
  });

  it("달린 댓글을 찾지 못한 답글은 사라지지 않고 따로 놓인다", () => {
    const threads = commentThreads([c("a"), c("x1", "gone")]);
    expect(threads.map((t) => t.comment.id)).toEqual(["a", "x1"]);
  });
});

// T-CMT-03
describe("답글은 접어 두고, 누르면 펼친다", () => {
  it("접혀 있으면 '답글 N개 보기', 펼쳐 있으면 '답글 숨기기'", () => {
    expect(repliesLabel(2, false)).toBe("답글 2개 보기");
    expect(repliesLabel(1, false)).toBe("답글 1개 보기");
    expect(repliesLabel(2, true)).toBe("답글 숨기기");
  });

  it("처음에는 접혀 있다. 펼친 댓글과, 지금 답글을 쓰고 있는 댓글만 펼쳐 보인다", () => {
    expect(repliesOpen("a", [], null)).toBe(false);
    expect(repliesOpen("a", ["a"], null)).toBe(true);
    expect(repliesOpen("a", ["b"], null)).toBe(false);
    expect(repliesOpen("a", [], "a")).toBe(true);
    expect(repliesOpen("a", [], "b")).toBe(false);
  });
});

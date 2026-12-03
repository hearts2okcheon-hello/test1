import { describe, expect, it } from "vitest";
import { COMMENT_PAGE, commentThreads, firstComments, moreCommentsLabel, repliesLabel, repliesOpen } from "@/lib/comments";

// T-CMT-01
describe("firstComments: 댓글은 오래된 순으로, 처음 다섯 개만 먼저 보여 준다", () => {
  const list = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i + 1}` }));
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

  it("처음에는 먼저 쓴 다섯 개 (쓴 순서 그대로), 나머지는 아래의 더 보기로", () => {
    expect(COMMENT_PAGE).toBe(5);
    const { shown, more } = firstComments(list(8), false);
    expect(ids(shown)).toEqual(["c1", "c2", "c3", "c4", "c5"]);
    expect(more).toBe(3);
  });

  it("다섯 개까지는 모두 보이고 더 보기가 없다", () => {
    expect(firstComments(list(5), false)).toEqual({ shown: list(5), more: 0 });
    expect(firstComments(list(1), false)).toEqual({ shown: list(1), more: 0 });
    expect(firstComments([], false)).toEqual({ shown: [], more: 0 });
  });

  it("더 보기를 누르면 앞의 댓글은 그대로 두고 아래에 나머지가 이어진다", () => {
    const { shown, more } = firstComments(list(8), true);
    expect(ids(shown)).toEqual(["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"]);
    expect(more).toBe(0);
  });

  it("몇 개를 먼저 보일지 정할 수 있다", () => {
    const { shown, more } = firstComments(list(5), false, 2);
    expect(ids(shown)).toEqual(["c1", "c2"]);
    expect(more).toBe(3);
  });

  it("더 보기 버튼에는 남은 수를 적는다", () => {
    expect(moreCommentsLabel(3)).toBe("댓글 3개 더 보기");
    expect(moreCommentsLabel(1)).toBe("댓글 1개 더 보기");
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
  it("접혀 있으면 '답글 N개 보기', 펼쳐 있으면 '답글 접기'", () => {
    expect(repliesLabel(2, false)).toBe("답글 2개 보기");
    expect(repliesLabel(1, false)).toBe("답글 1개 보기");
    expect(repliesLabel(2, true)).toBe("답글 접기");
  });

  it("처음에는 접혀 있다. 펼친 댓글과, 지금 답글을 쓰고 있는 댓글만 펼쳐 보인다", () => {
    expect(repliesOpen("a", [], null)).toBe(false);
    expect(repliesOpen("a", ["a"], null)).toBe(true);
    expect(repliesOpen("a", ["b"], null)).toBe(false);
    expect(repliesOpen("a", [], "a")).toBe(true);
    expect(repliesOpen("a", [], "b")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { showsStoreMenu, writeMenu } from "@/lib/intent";
import { AUTHOR_FILTERS, PLAZA_TABS, authorLabel, byAuthor, commentName, plazaEditHref, plazaHref, plazaTab, plazaText } from "@/lib/plaza";

describe("소통광장 우리동네 소식의 줄 (T-PLAZA-01)", () => {
  it("옥천신문 · 동네 이야기 두 줄 (사장님 소식 · 이웃 제보 줄은 없다)", () => {
    expect(PLAZA_TABS.map((t) => t.name)).toEqual(["옥천신문", "동네 이야기"]);
  });
  it("주소의 ?tab= 값은 아는 것만 받는다", () => {
    expect(plazaTab("community")).toBe("community");
    expect(plazaTab("okinews")).toBe("okinews");
    expect(plazaTab("all")).toBeNull();
    expect(plazaTab(undefined)).toBeNull();
  });
  it("없어진 줄의 예전 주소(사장님 소식 · 이웃 제보)는 동네 이야기로 연다", () => {
    expect(plazaTab("owner")).toBe("community");
    expect(plazaTab("neighbor")).toBe("community");
  });
});

describe("동네 이야기에서 작성자 고르기 (T-PLAZA-04)", () => {
  const posts = [
    { kind: "story" as const, id: "a" },
    { kind: "store" as const, id: "b" },
    { kind: "story" as const, id: "c" },
  ];
  it("전체 · 주민 · 사장님 순서", () => {
    expect(AUTHOR_FILTERS.map((f) => f.name)).toEqual(["전체", "주민", "사장님"]);
  });
  it("전체는 모두, 주민은 주민 글만, 사장님은 가게 글만 (순서는 그대로)", () => {
    expect(byAuthor(posts, "all").map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(byAuthor(posts, "resident").map((p) => p.id)).toEqual(["a", "c"]);
    expect(byAuthor(posts, "owner").map((p) => p.id)).toEqual(["b"]);
  });
});

describe("동네 이야기 글의 제목과 내용 (T-PLAZA-05)", () => {
  it("제목을 적은 글은 제목과 내용 그대로", () => {
    expect(plazaText({ title: "산책길 추천", body: "저녁에 걷기 좋은 길\n알려 주세요" })).toEqual({ title: "산책길 추천", rest: "저녁에 걷기 좋은 길\n알려 주세요" });
  });
  it("제목이 없는 글(예전 글 · 사장님 글)은 첫 줄이 제목, 나머지가 내용", () => {
    expect(plazaText({ title: null, body: "오늘 떡볶이 나왔어요\n따뜻할 때 오세요" })).toEqual({ title: "오늘 떡볶이 나왔어요", rest: "따뜻할 때 오세요" });
    expect(plazaText({ title: null, body: "한 줄짜리 글" })).toEqual({ title: "한 줄짜리 글", rest: "" });
  });
  it("빈칸뿐인 제목은 없는 것으로 본다", () => {
    expect(plazaText({ title: "  ", body: "첫 줄\n둘째 줄" })).toEqual({ title: "첫 줄", rest: "둘째 줄" });
  });
});

describe("동네 이야기 글을 누르면 갈 곳 (T-PLAZA-06)", () => {
  it("주민 글은 동네 이야기 글 화면, 사장님 글은 그 가게의 글 화면", () => {
    expect(plazaHref({ kind: "story", id: "p1", store_id: null })).toBe("/news/p1");
    expect(plazaHref({ kind: "store", id: "s1", store_id: "shop" })).toBe("/stores/shop/posts/s1");
  });
  it("고치는 화면도 종류마다", () => {
    expect(plazaEditHref({ kind: "story", id: "p1", store_id: null })).toBe("/news/p1/edit");
    expect(plazaEditHref({ kind: "store", id: "s1", store_id: "shop" })).toBe("/stores/shop/posts/s1/edit");
  });
});

describe("글과 댓글에 보일 이름 (T-PLAZA-07)", () => {
  it("글의 표지 아래에는 주민 글이면 익명, 사장님 글이면 사장님", () => {
    expect(authorLabel({ kind: "story", author_name: "익명" })).toBe("익명");
    expect(authorLabel({ kind: "store", author_name: "하츠투호떡" })).toBe("사장님");
  });
  it("댓글: 익명 번호와 가게 이름은 그대로, 글쓴이는 익명(글쓴이)", () => {
    const story = { kind: "story" as const, author_name: "익명" };
    expect(commentName({ role: "resident", name: "익명1" }, story)).toBe("익명1");
    expect(commentName({ role: "writer", name: "글쓴이" }, story)).toBe("익명(글쓴이)");
    expect(commentName({ role: "owner", name: "하츠투호떡" }, { kind: "store", author_name: "하츠투호떡" })).toBe("하츠투호떡");
  });
});

describe("쓰기 버튼에 펼쳐지는 것 (T-WRITE-01)", () => {
  it("가게를 등록하는(한) 사람: 위에서부터 동네 이야기 · 사장님 소식 · 이웃 제보", () => {
    expect(writeMenu(true)).toEqual(["story", "owner", "report"]);
  });
  it("가게를 등록하지 않거나 로그인하지 않은 사람: 사장님 소식 없이 동네 이야기 · 이웃 제보", () => {
    expect(writeMenu(false)).toEqual(["story", "report"]);
  });
});

describe("내 공간의 가게 메뉴 (T-ME-14)", () => {
  it("가게를 등록하지 않겠다고 답했으면 가게 등록하기를 보이지 않는다", () => {
    expect(showsStoreMenu({ wantsStore: false, hasStore: false, hasCode: false })).toBe(false);
  });
  it("예라고 답했거나, 아직 묻지 않은 예전 가입자에게는 보인다", () => {
    expect(showsStoreMenu({ wantsStore: true, hasStore: false, hasCode: false })).toBe(true);
    expect(showsStoreMenu({ wantsStore: null, hasStore: false, hasCode: false })).toBe(true);
    expect(showsStoreMenu({ wantsStore: undefined, hasStore: false, hasCode: false })).toBe(true);
  });
  it("이미 가게가 있거나 가게 코드를 받았으면 답과 상관없이 보인다", () => {
    expect(showsStoreMenu({ wantsStore: false, hasStore: true, hasCode: false })).toBe(true);
    expect(showsStoreMenu({ wantsStore: false, hasStore: false, hasCode: true })).toBe(true);
  });
});

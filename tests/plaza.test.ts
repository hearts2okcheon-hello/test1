import { describe, expect, it } from "vitest";
import { showsStoreMenu, writeMenu } from "@/lib/intent";
import { PLAZA_TABS, authorLabel, commentName, commentPlaceholder, plazaBackHref, plazaEditHref, plazaHref, plazaKindOf, plazaTab, plazaText, plazaTitle, storyAuthors } from "@/lib/plaza";
import { STORY_TITLE_MAX, TITLE_MAX } from "@/lib/posts";

describe("소통광장 우리동네 소식의 줄 (T-PLAZA-01)", () => {
  it("옥천신문 · 동네 이야기 · 사장님 소식 세 줄 (이웃 제보 줄은 없다)", () => {
    expect(PLAZA_TABS.map((t) => t.name)).toEqual(["옥천신문", "동네 이야기", "사장님 소식"]);
  });
  it("주소의 ?tab= 값은 아는 것만 받는다", () => {
    expect(plazaTab("community")).toBe("community");
    expect(plazaTab("owner")).toBe("owner");
    expect(plazaTab("okinews")).toBe("okinews");
    expect(plazaTab("all")).toBeNull();
    expect(plazaTab(undefined)).toBeNull();
  });
  it("없어진 줄의 예전 주소(이웃 제보)는 동네 이야기로 연다", () => {
    expect(plazaTab("neighbor")).toBe("community");
  });
});

describe("줄마다 나오는 글 (T-PLAZA-04)", () => {
  it("동네 이야기에는 주민 글만, 사장님 소식에는 사장님이 쓴 글만 (작성자 고르기는 없다)", () => {
    expect(plazaKindOf("community")).toBe("story");
    expect(plazaKindOf("owner")).toBe("store");
    expect(plazaKindOf("okinews")).toBeNull();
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
  it("닉네임으로 쓴 글은 표지 아래에 그 닉네임", () => {
    expect(authorLabel({ kind: "story", author_name: "붕어빵" })).toBe("붕어빵");
  });
  it("댓글: 익명 번호와 가게 이름은 그대로, 글쓴이는 익명(글쓴이)", () => {
    const story = { kind: "story" as const, author_name: "익명" };
    expect(commentName({ role: "resident", name: "익명1" }, story)).toBe("익명1");
    expect(commentName({ role: "writer", name: "글쓴이" }, story)).toBe("익명(글쓴이)");
    expect(commentName({ role: "writer", name: "글쓴이" }, { kind: "story", author_name: "붕어빵" })).toBe("붕어빵(글쓴이)");
    expect(commentName({ role: "owner", name: "하츠투호떡" }, { kind: "store", author_name: "하츠투호떡" })).toBe("하츠투호떡");
  });
});

describe("글 화면의 제목과 댓글 칸 (T-PLAZA-08)", () => {
  const story = { kind: "story" as const, is_mine: false, author_name: "익명", store_id: null };
  const store = { kind: "store" as const, is_mine: false, author_name: "하츠투호떡", store_id: "shop" };

  it("화면 제목은 그 글이 나오는 줄의 이름: 주민 글은 동네 이야기, 사장님 글은 사장님 소식", () => {
    expect(plazaTitle(story)).toBe("동네 이야기");
    expect(plazaTitle(store)).toBe("사장님 소식");
    expect(PLAZA_TABS.map((t) => t.name)).toEqual(expect.arrayContaining([plazaTitle(story), plazaTitle(store)]));
  });
  it("바로 들어왔을 때 뒤로 가는 곳: 주민 글은 동네 이야기 줄, 사장님 글은 그 가게", () => {
    expect(plazaBackHref(story)).toBe("/news?tab=community");
    expect(plazaBackHref(store)).toBe("/stores/shop");
  });
  it("댓글 칸은 내 이름이 어떻게 보일지 알려 준다: 익명 · 글쓴이 · 사장님", () => {
    expect(commentPlaceholder(story)).toBe("익명으로 댓글 달기");
    expect(commentPlaceholder({ ...story, is_mine: true })).toBe("글쓴이로 댓글 달기");
    expect(commentPlaceholder(store)).toBe("익명으로 댓글 달기");
    expect(commentPlaceholder({ ...store, is_mine: true })).toBe("사장님으로 댓글 달기");
  });
  it("답글을 쓰는 동안에는 '답글 달기'", () => {
    expect(commentPlaceholder(story, true)).toBe("답글 달기");
    expect(commentPlaceholder({ ...store, is_mine: true }, true)).toBe("답글 달기");
  });
});

describe("동네 이야기 글쓰기의 작성자 표시 (T-TOWN-24)", () => {
  it("익명으로 작성이 먼저(기본값), 그다음 개인 닉네임으로 작성. 가게 이름으로 쓰는 칸은 없다", () => {
    const choices = storyAuthors("붕어빵 좋아하는 이웃");
    expect(choices.map((c) => c.label)).toEqual(["익명으로 작성", "개인 닉네임으로 작성"]);
    expect(choices.map((c) => c.id)).toEqual(["anonymous", "nickname"]);
    expect(choices[0]).toMatchObject({ name: "익명", disabled: false });
    expect(choices[1]).toMatchObject({ name: "붕어빵 좋아하는 이웃", disabled: false });
  });
  it("닉네임이 없으면 닉네임으로는 쓸 수 없다 (익명만 고를 수 있다)", () => {
    for (const none of [null, undefined, "", "   "]) {
      const [anonymous, nickname] = storyAuthors(none);
      expect(anonymous.disabled).toBe(false);
      expect(nickname.disabled).toBe(true);
      expect(nickname.name).not.toBe("");
    }
  });
  it("제목은 50자까지 (DB 가 받는 60자보다 짧다)", () => {
    expect(STORY_TITLE_MAX).toBe(50);
    expect(STORY_TITLE_MAX).toBeLessThanOrEqual(TITLE_MAX);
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

import { describe, expect, it } from "vitest";
import { FEED_MORE_HREF, FEED_SHELF, HOME_TABS, feedInTab, feedShelf, listHref, listView, neighborHomeTab, sectionsInTab, storesInList, storesInTab, tabDirection } from "@/lib/homeTabs";
import { innerPagerTakes, setInnerPager, shouldCommitSwipe } from "@/lib/swipe";
import type { FeedItem, StoreSign } from "@/lib/types";

const store = (id: string, category: string) => ({ store_id: id, name: id, category }) as StoreSign;
const item = (id: string, storeId: string, at: string, current = true) =>
  ({ item_id: id, item_type: "post", store_id: storeId, store_name: storeId, created_at: at, is_current: current }) as FeedItem;

const STORES = [store("붕어빵", "카페"), store("가든", "한식"), store("미용실", "미용"), store("빵굽는집", "빵집"), store("반점", "중식"), store("꽃집", "꽃집")];
const FEED = [
  item("a", "붕어빵", "2026-11-19T09:00:00Z"),
  item("b", "붕어빵", "2026-11-19T11:00:00Z"),
  item("c", "가든", "2026-11-19T10:00:00Z"),
  item("d", "미용실", "2026-11-19T12:00:00Z", false),
  item("e", "반점", "2026-11-19T08:00:00Z"),
];

describe("홈 카테고리 탭 (T-HOME-01)", () => {
  it("맨 왼쪽이 전체, 그다음부터 업종 묶음 순서", () => {
    expect(HOME_TABS.map((t) => t.name)).toEqual(["전체", "식당", "카페·디저트", "미용", "생활용품", "패션", "의료·건강", "생활시설", "식료품"]);
  });
  it("옆 탭: 전체 다음은 식당, 양 끝에서는 더 없다", () => {
    expect(neighborHomeTab("all", 1)).toBe("food");
    expect(neighborHomeTab("food", -1)).toBe("all");
    expect(neighborHomeTab("all", -1)).toBeNull();
    expect(neighborHomeTab("grocery", 1)).toBeNull();
  });
  it("새 화면이 들어오는 쪽: 오른쪽 탭으로 가면 1, 왼쪽이면 -1", () => {
    expect(tabDirection("all", "cafe")).toBe(1);
    expect(tabDirection("cafe", "all")).toBe(-1);
    expect(tabDirection("food", "food")).toBe(0);
  });
});

// 가게 목록 화면(/stores)의 분류 줄은 홈의 탭과 같다 (ADR-049): 전체 · 식당 · 카페·디저트 … 한식 · 중식처럼 잘게 나눈 줄을 따로 두지 않는다
describe("가게 목록 화면의 분류 (T-LIST-03~04)", () => {
  const ids = (list: { store_id: string }[]) => list.map((s) => s.store_id);

  it("주소의 cat 은 홈의 탭과 같은 묶음이다 (T-LIST-03)", () => {
    expect(listView(undefined)).toEqual({ tab: "all", category: null, title: "전체 가게" });
    expect(listView("food")).toMatchObject({ tab: "food", category: null, title: "식당" });
    expect(listView("cafe")).toMatchObject({ tab: "cafe", category: null, title: "카페·디저트" });
    expect(listView("grocery")).toMatchObject({ tab: "grocery", category: null, title: "식료품" });
    // 홈의 탭마다 하나씩 열린다
    for (const t of HOME_TABS) expect(listView(t.id === "all" ? undefined : t.id).tab).toBe(t.id);
    // 탭이 없는 기타, 모르는 값, 빈 값은 전체
    expect(listView("etc")).toMatchObject({ tab: "all", title: "전체 가게" });
    expect(listView("없는것").tab).toBe("all");
    expect(listView("").tab).toBe("all");
    expect(listView(null).tab).toBe("all");
  });

  it("묶음 안의 한 분류만 볼 때(홈의 \"한식 더 보기\")도 줄에서는 그 묶음이 켜진다 (T-LIST-03)", () => {
    expect(listView("food", "korean")).toMatchObject({ tab: "food", title: "한식" });
    expect(listView("food", "korean").category?.id).toBe("korean");
    expect(listView("cafe", "bakery")).toMatchObject({ tab: "cafe", title: "빵집" });
    expect(listView("cafe", "cafe")).toMatchObject({ tab: "cafe", title: "카페" });
    // 그 묶음의 분류가 아니거나 모르는 값이면 묶음 전체
    expect(listView("food", "bakery")).toMatchObject({ tab: "food", category: null, title: "식당" });
    expect(listView("food", "없는것")).toMatchObject({ tab: "food", category: null, title: "식당" });
    // 분류가 하나뿐인 묶음은 나눌 것이 없다
    expect(listView("beauty", "beauty")).toMatchObject({ tab: "beauty", category: null, title: "미용" });
    // 전체에서는 분류를 고르지 않는다
    expect(listView(undefined, "korean")).toMatchObject({ tab: "all", category: null, title: "전체 가게" });
  });

  it("분류를 바로 적은 예전 주소(?cat=korean)도 그 묶음과 분류로 연다 (T-LIST-03)", () => {
    expect(listView("korean")).toMatchObject({ tab: "food", title: "한식" });
    expect(listView("korean").category?.id).toBe("korean");
    expect(listView("dessert")).toMatchObject({ tab: "cafe", title: "다과" });
    expect(listView("dessert").category?.id).toBe("dessert");
  });

  it("목록으로 가는 주소 (T-LIST-03)", () => {
    expect(listHref("all")).toBe("/stores");
    expect(listHref("food")).toBe("/stores?cat=food");
    expect(listHref("food", "korean")).toBe("/stores?cat=food&sub=korean");
    expect(listHref("all", "korean")).toBe("/stores");
    // 만든 주소를 다시 읽으면 같은 화면이다
    const q = new URLSearchParams(listHref("cafe", "bakery").split("?")[1]);
    expect(listView(q.get("cat"), q.get("sub"))).toMatchObject({ tab: "cafe", title: "빵집" });
  });

  it("목록의 가게: 묶음이면 그 묶음 전부, 분류를 골랐으면 그 분류만, 전체는 기타까지 모두 (T-LIST-04)", () => {
    expect(ids(storesInList(STORES, listView(undefined)))).toEqual(["붕어빵", "가든", "미용실", "빵굽는집", "반점", "꽃집"]);
    expect(ids(storesInList(STORES, listView("food")))).toEqual(["가든", "반점"]);
    expect(ids(storesInList(STORES, listView("food", "chinese")))).toEqual(["반점"]);
    expect(ids(storesInList(STORES, listView("cafe")))).toEqual(["붕어빵", "빵굽는집"]);
    expect(ids(storesInList(STORES, listView("cafe", "bakery")))).toEqual(["빵굽는집"]);
    expect(ids(storesInList(STORES, listView("korean")))).toEqual(["가든"]);
    expect(storesInList(STORES, listView("grocery"))).toEqual([]);
    // 기타(꽃집)는 어느 묶음에도 없다
    for (const t of HOME_TABS) if (t.id !== "all") expect(ids(storesInList(STORES, listView(t.id)))).not.toContain("꽃집");
  });
});

describe("탭마다 보이는 가게 (T-HOME-02)", () => {
  it("전체는 모든 가게, 묶음 탭은 그 묶음의 가게만", () => {
    expect(storesInTab(STORES, "all")).toHaveLength(6);
    expect(storesInTab(STORES, "food").map((s) => s.store_id)).toEqual(["가든", "반점"]);
    expect(storesInTab(STORES, "cafe").map((s) => s.store_id)).toEqual(["붕어빵", "빵굽는집"]);
    expect(storesInTab(STORES, "beauty").map((s) => s.store_id)).toEqual(["미용실"]);
    expect(storesInTab(STORES, "grocery")).toEqual([]);
  });
  it("어느 묶음에도 들지 않는 가게(기타)는 전체에서만 보인다", () => {
    for (const t of HOME_TABS) if (t.id !== "all") expect(storesInTab(STORES, t.id).some((s) => s.store_id === "꽃집")).toBe(false);
  });
  it("식당 탭은 아래로 카테고리마다 나뉜다: 한식 · 중식 · … (가게가 없는 카테고리도 자리는 있다)", () => {
    const sections = sectionsInTab(STORES, "food");
    expect(sections.map((s) => s.category.name)).toEqual(["한식", "중식", "일식", "양식", "분식", "치킨·호프"]);
    expect(sections.map((s) => s.stores.map((x) => x.store_id))).toEqual([["가든"], ["반점"], [], [], [], []]);
  });
});

describe("실시간 가게소식 (T-HOME-04)", () => {
  it("지금 유효한 글만, 가게마다 가장 새 것 하나, 새로 올라온 순서", () => {
    expect(feedInTab(FEED, STORES, "all").map((f) => f.item_id)).toEqual(["b", "c", "e"]);
  });
  it("묶음 탭에는 그 묶음 가게의 글만", () => {
    expect(feedInTab(FEED, STORES, "food").map((f) => f.item_id)).toEqual(["c", "e"]);
    expect(feedInTab(FEED, STORES, "cafe").map((f) => f.item_id)).toEqual(["b"]);
  });
  it("올라온 글이 없으면 비어 있다 (그때는 칸을 그리지 않는다)", () => {
    expect(feedInTab(FEED, STORES, "beauty")).toEqual([]);
    expect(feedInTab([], STORES, "all")).toEqual([]);
  });
});

describe("실시간 가게소식을 옆으로 넘겨 보는 줄 (T-HOME-06)", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => `글${i + 1}`);

  it("제목 옆의 수는 올라온 글 전부다 (줄에 놓인 수가 아니다)", () => {
    expect(feedShelf(rows(3)).total).toBe(3);
    expect(feedShelf(rows(FEED_SHELF + 4)).total).toBe(FEED_SHELF + 4);
  });
  it("줄에는 새 글부터 열 개까지 놓고, 더 있으면 남은 수를 알려 준다 (줄 끝의 더 보기)", () => {
    expect(FEED_SHELF).toBe(10);
    const shelf = feedShelf(rows(14));
    expect(shelf.shown).toEqual(rows(10));
    expect(shelf.more).toBe(4);
  });
  it("열 개까지는 모두 놓고 더 보기가 없다", () => {
    expect(feedShelf(rows(10))).toEqual({ total: 10, shown: rows(10), more: 0 });
    expect(feedShelf(rows(1))).toEqual({ total: 1, shown: ["글1"], more: 0 });
  });
  it("올라온 글이 없으면 놓을 것도 없다", () => {
    expect(feedShelf([])).toEqual({ total: 0, shown: [], more: 0 });
  });
  it("줄 끝의 더 보기는 전체 가게 목록으로 간다: 사장님이 쓴 글은 여기 없으니 소통광장으로 보내지 않는다 (T-QUICK-05)", () => {
    expect(FEED_MORE_HREF).toBe("/stores");
  });
});

describe("옆으로 밀어 넘기기 (T-HOME-03)", () => {
  it("70px 넘게 밀면 넘긴다", () => {
    expect(shouldCommitSwipe(-80, 0, 375)).toBe(true);
    expect(shouldCommitSwipe(40, 0, 375)).toBe(false);
  });
  it("조금 밀어도 같은 쪽으로 빠르게 튕기면 넘긴다. 반대쪽으로 튕기면 넘기지 않는다", () => {
    expect(shouldCommitSwipe(-30, -0.8, 375)).toBe(true);
    expect(shouldCommitSwipe(-30, 0.8, 375)).toBe(false);
    expect(shouldCommitSwipe(-10, -0.8, 375)).toBe(false);
  });
  it("홈에 넘길 카테고리가 있으면 탭 밀기는 양보한다", () => {
    expect(innerPagerTakes(-50)).toBe(false);
    setInnerPager((dx) => dx < 0);
    expect(innerPagerTakes(-50)).toBe(true);
    expect(innerPagerTakes(50)).toBe(false);
    setInnerPager(null);
    expect(innerPagerTakes(-50)).toBe(false);
  });
});

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { navLoading } from "@/lib/nav";
import { SKELETON_VIEWS, skeletonView, type SkeletonVariant, type SkeletonView } from "@/lib/skeleton";

const ROOT = process.cwd();
const ID = "11111111-2222-3333-4444-555555555555";
const VIEWS = Object.keys(SKELETON_VIEWS) as SkeletonView[];

/** app 아래에서 이름이 name 인 파일을 모두 찾는다 (저장소 맨 위에서 본 경로, / 로 이어 적음) */
function findAll(name: string, dir = join(ROOT, "app")): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    if (e.isDirectory()) return findAll(name, full);
    return e.name === name ? [relative(ROOT, full).split(sep).join("/")] : [];
  });
}

// T-SKEL-01
describe("skeletonView: 뼈대가 있는 화면과 그 유형", () => {
  it.each<[string, SkeletonView, SkeletonVariant]>([
    ["/stores", "stores", "list"],
    ["/owner/favorites", "favorites", "list"],
    ["/alerts", "alerts", "list"],
    ["/owner/bookmarks", "bookmarks", "list"],
    ["/owner", "mySpace", "list"],
    [`/stores/${ID}`, "store", "detail"],
    ["/owner/store", "myStore", "detail"],
    ["/owner/profile", "profile", "form"],
    ["/owner/edit", "storeEdit", "form"],
    ["/owner/register", "storeNew", "form"],
    ["/owner/news", "post", "form"],
    ["/owner/calendar", "calendar", "form"],
  ])("%s 는 %s (%s)", (path, view, variant) => {
    expect(skeletonView(path)).toBe(view);
    expect(SKELETON_VIEWS[view].variant).toBe(variant);
  });

  it("주소 끝의 / 는 없는 것으로 본다", () => {
    expect(skeletonView("/stores/")).toBe("stores");
    expect(skeletonView("/owner/calendar/")).toBe("calendar");
  });

  it("유형은 목록형 · 상세형 · 입력형 세 가지이고, 셋 다 쓰인다", () => {
    expect([...new Set(VIEWS.map((v) => SKELETON_VIEWS[v].variant))].sort()).toEqual(["detail", "form", "list"]);
  });
});

// T-SKEL-02
describe("skeletonView: 뼈대가 없는 화면 (전과 같이 둔다)", () => {
  it.each(["/", "/news", "/news/12", "/news/12/edit", "/owner/closure", "/write", "/write/story", "/admin", "/admin/login", `/stores/${ID}/posts/${ID}`, `/stores/${ID}/posts/${ID}/edit`, "/owner/store/extra", "/alerts/1"])(
    "%s 는 null",
    (path) => {
      expect(skeletonView(path)).toBeNull();
    },
  );
});

// T-SKEL-03
describe("navLoading: 화면을 옮기는 동안 무엇을 보여 줄까", () => {
  const at = (path: string) => `https://oksori.test${path}`;
  const kind = (to: string, from: string) => navLoading(to, at(from)).kind;

  it("뼈대가 있는 화면으로 들어갈 때는 그 화면의 뼈대", () => {
    for (const to of ["/owner/profile", "/owner/store", "/owner/register", "/owner/news", "/owner/calendar", "/owner/edit", "/owner/favorites", "/owner/bookmarks", "/alerts"]) {
      expect(kind(to, "/owner")).toBe("skeleton");
    }
    expect(navLoading("/owner/store", at("/alerts"))).toEqual({ kind: "skeleton", view: "myStore", pathname: "/owner/store", search: "" });
    // 아래 탭 줄에서 내 공간으로 갈 때도 오소리 로딩 창("오늘 소식을 모으고 있어요")이 아니라 내 공간의 뼈대
    expect(navLoading("/owner", at("/"))).toEqual({ kind: "skeleton", view: "mySpace", pathname: "/owner", search: "" });
    expect(kind("/owner", "/news")).toBe("skeleton");
    expect(kind("/owner", "/stores")).toBe("skeleton");
    expect(kind("/owner", "/owner/favorites")).toBe("skeleton");
    expect(navLoading("/stores", at("/"))).toEqual({ kind: "skeleton", view: "stores", pathname: "/stores", search: "" });
    expect(navLoading("/stores?cat=cafe", at("/"))).toEqual({ kind: "skeleton", view: "stores", pathname: "/stores", search: "?cat=cafe" });
    expect(navLoading(`/stores/${ID}`, at("/stores"))).toEqual({ kind: "skeleton", view: "store", pathname: `/stores/${ID}`, search: "" });
    expect(kind(`/stores/${ID}`, "/owner/favorites")).toBe("skeleton");
    expect(kind(`/stores/${ID}?reported=open`, "/write")).toBe("skeleton");
    expect(kind(at(`/stores/${ID}`), "/")).toBe("skeleton");
  });

  it("뼈대가 없는 화면으로 갈 때는 전과 같이 오소리 로딩 창", () => {
    expect(kind("/", "/stores")).toBe("osori");
    expect(kind("/news", "/")).toBe("osori");
    expect(kind(`/stores/${ID}/posts/${ID}`, `/stores/${ID}`)).toBe("osori");
    expect(kind("/admin", "/admin/login")).toBe("osori");
  });

  it("같은 화면 안에서 주소 뒤(?cat=)만 바뀔 때는 뼈대가 뜨지 않으므로 전과 같이 오소리 로딩 창", () => {
    expect(kind("/stores?cat=cafe", "/stores")).toBe("osori");
    expect(kind("/stores", "/stores?cat=cafe")).toBe("osori");
    expect(kind(`/stores/${ID}`, `/stores/${ID}?reported=open`)).toBe("osori");
  });

  it("같은 화면 · #이동 · 전화 · 바깥 링크는 아무것도 띄우지 않는다", () => {
    expect(kind("/stores", "/stores")).toBe("none");
    expect(kind("/owner#top", "/owner")).toBe("none");
    expect(kind("tel:01000000000", "/")).toBe("none");
    expect(kind("https://map.kakao.com/link/search/옥천", "/")).toBe("none");
  });
});

// T-SKEL-04
describe("뼈대 목록과 loading.tsx 파일이 서로 맞는다", () => {
  it.each(VIEWS)("%s: 그 화면 폴더에 page.tsx 와, 공통 부품을 그리는 loading.tsx 가 있다", (view) => {
    const dir = SKELETON_VIEWS[view].dir;
    expect(existsSync(join(ROOT, dir, "page.tsx"))).toBe(true);
    const loading = join(ROOT, dir, "loading.tsx");
    expect(existsSync(loading)).toBe(true);
    expect(readFileSync(loading, "utf8")).toContain(`<PageSkeleton view="${view}" />`);
  });

  it("목록에 없는 loading.tsx 는 없다", () => {
    expect(findAll("loading.tsx").sort()).toEqual(VIEWS.map((v) => `${SKELETON_VIEWS[v].dir}/loading.tsx`).sort());
  });

  // loading.tsx 는 그 폴더 아래의 모든 화면에 적용된다. 글 화면(/stores/[id]/posts/…) 같은 다른 화면이 물려받으면 안 된다
  it("뼈대는 제 화면에만 뜬다: 다른 화면이 위 폴더의 loading.tsx 를 물려받지 않는다", () => {
    const dirs = new Set<string>(VIEWS.map((v) => SKELETON_VIEWS[v].dir));
    for (const page of findAll("page.tsx")) {
      let dir = dirname(page);
      let inherited: string | null = null;
      while (dir !== "." && dir !== "") {
        if (existsSync(join(ROOT, dir, "loading.tsx"))) {
          inherited = dir;
          break;
        }
        dir = dirname(dir);
      }
      expect({ page, loading: inherited }).toEqual({ page, loading: dirs.has(dirname(page)) ? dirname(page) : null });
    }
  });
});

// T-SKEL-05
describe("뼈대에 그대로 적는 제목", () => {
  it("실제 화면에도 같은 제목이 적혀 있다", () => {
    const titled = VIEWS.map((v) => SKELETON_VIEWS[v]).filter((s) => "title" in s);
    expect(titled.length).toBeGreaterThan(0);
    for (const spec of titled) {
      const s = spec as { title: string; titleIn: string };
      expect({ title: s.title, found: readFileSync(join(ROOT, s.titleIn), "utf8").includes(s.title) }).toEqual({ title: s.title, found: true });
    }
  });
});

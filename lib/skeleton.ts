/**
 * 화면 뼈대(스켈레톤)가 있는 화면의 목록 (ADR-031).
 * 이 화면들로 들어갈 때는 오소리 로딩 창("오늘 소식을 모으고 있어요") 대신, 그 화면의 모양을 닮은 뼈대를 먼저 보여 준다.
 * 뼈대는 공통 부품(components/Skeleton 의 PageSkeleton) 하나이고, 두 군데에서 띄운다:
 *   1. 화면마다 그 폴더의 loading.tsx (서버가 내용을 만드는 동안. 주소로 바로 들어와도 뜬다)
 *   2. components/NavLoading (링크를 누르자마자 지금 화면 위에. 주소가 바뀌면 1번이 이어받는다)
 * 화면을 더하려면 여기에 한 줄을 더하고 그 폴더에 loading.tsx 를 둔다. 목록과 파일이 어긋나면 tests/skeleton.test.ts 가 알려 준다
 */

/** 화면 유형: 목록형 · 상세형 · 입력형 */
export type SkeletonVariant = "list" | "detail" | "form";

type ViewSpec = {
  variant: SkeletonVariant;
  /** 주소. [id] 는 아무 한 칸 */
  path: string;
  /** page.tsx 와 loading.tsx 가 있는 폴더 */
  dir: string;
  /** 자료와 상관없이 늘 같은 화면 제목만 뼈대에도 그대로 적는다. 실제 화면(titleIn)에도 같은 글이 있어야 한다 */
  title?: string;
  titleIn?: string;
};

export const SKELETON_VIEWS = {
  // 목록형
  // 가게 목록의 제목은 주소(?cat= · ?sub=)에 따라 달라서(전체 가게 · 식당 · 한식 …) 여기 적지 않는다.
  // 뼈대도 실제 화면과 같은 함수(lib/homeTabs 의 listView)로 주소에서 읽는다 (components/SkeletonParts — ADR-049)
  stores: { variant: "list", path: "/stores", dir: "app/stores/(list)" },
  favorites: { variant: "list", path: "/owner/favorites", dir: "app/owner/favorites", title: "즐겨찾는 가게", titleIn: "app/owner/favorites/page.tsx" },
  alerts: { variant: "list", path: "/alerts", dir: "app/alerts", title: "알림", titleIn: "app/alerts/page.tsx" },
  bookmarks: { variant: "list", path: "/owner/bookmarks", dir: "app/owner/bookmarks", title: "옥천신문 보관함", titleIn: "app/owner/bookmarks/page.tsx" },
  // 내 공간(아래 탭 줄의 넷째 탭). 폴더를 (home) 으로 묶어 두어서 이 뼈대가 /owner 아래의 다른 화면에는 뜨지 않는다
  mySpace: { variant: "list", path: "/owner", dir: "app/owner/(home)", title: "내 공간", titleIn: "app/owner/(home)/page.tsx" },
  // 상세형
  store: { variant: "detail", path: "/stores/[id]", dir: "app/stores/[id]/(detail)" },
  myStore: { variant: "detail", path: "/owner/store", dir: "app/owner/store", title: "내 가게", titleIn: "app/owner/OwnerPanel.tsx" },
  // 입력형
  profile: { variant: "form", path: "/owner/profile", dir: "app/owner/profile" },
  storeEdit: { variant: "form", path: "/owner/edit", dir: "app/owner/edit", title: "가게 정보 고치기", titleIn: "components/StoreEditor.tsx" },
  storeNew: { variant: "form", path: "/owner/register", dir: "app/owner/register", title: "우리 가게 등록하기", titleIn: "components/StoreEditor.tsx" },
  post: { variant: "form", path: "/owner/news", dir: "app/owner/news", title: "소식·공지 올리기", titleIn: "components/PostComposer.tsx" },
  calendar: { variant: "form", path: "/owner/calendar", dir: "app/owner/calendar", title: "가게 캘린더", titleIn: "components/OwnerCalendar.tsx" },
} as const satisfies Record<string, ViewSpec>;

export type SkeletonView = keyof typeof SKELETON_VIEWS;

const parts = (path: string) => path.split("/").filter(Boolean);

const ROUTES = (Object.keys(SKELETON_VIEWS) as SkeletonView[]).map((view) => ({ view, parts: parts(SKELETON_VIEWS[view].path) }));

/** 이 주소(경로)의 화면에 뼈대가 있으면 그 이름, 없으면 null */
export function skeletonView(pathname: string): SkeletonView | null {
  const mine = parts(pathname);
  const hit = ROUTES.find((r) => r.parts.length === mine.length && r.parts.every((p, i) => p.startsWith("[") || p === mine[i]));
  return hit ? hit.view : null;
}

/** 뼈대에 그대로 적는 제목 (없으면 null: 가게 이름처럼 자료에 따라 달라지는 제목) */
export function skeletonTitle(view: SkeletonView): string | null {
  const spec: ViewSpec = SKELETON_VIEWS[view];
  return spec.title ?? null;
}

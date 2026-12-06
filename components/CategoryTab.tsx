import { CATEGORY_GROUPS, categoryById } from "@/lib/categories";
import type { HomeTabId } from "@/lib/homeTabs";
import { CategoryIcon } from "./CategoryIcon";

/**
 * 분류 탭 한 칸의 모양. 홈의 탭 줄(HomePager)과 가게 목록 화면의 분류 줄(CategorySwipe)이 함께 쓴다 (ADR-049):
 * 그림 동그라미 + 이름. 고른 칸은 초록 알약, 나머지는 테두리 없이 둔다
 */
export function categoryTabClass(on: boolean): string {
  return `flex h-12 shrink-0 items-center gap-2 rounded-full border-2 pr-4 pl-1.5 font-display text-base whitespace-nowrap ${on ? "border-sage-deep bg-sage text-white" : "border-transparent hover:bg-card"}`;
}

/** 탭 그림: 묶음을 대표하는 카테고리 그림을 작은 동그라미에. 전체는 네 칸 */
export function TabIcon({ id }: { id: HomeTabId }) {
  if (id === "all") {
    return (
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-yellow-soft text-ink">
        <svg width="24" height="24" viewBox="0 0 64 64" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round">
          <rect x="9" y="9" width="20" height="20" rx="6" fill={categoryById("cafe")!.bg} />
          <rect x="35" y="9" width="20" height="20" rx="6" fill={categoryById("korean")!.bg} />
          <rect x="9" y="35" width="20" height="20" rx="6" fill={categoryById("japanese")!.bg} />
          <rect x="35" y="35" width="20" height="20" rx="6" fill="var(--color-yellow)" />
        </svg>
      </span>
    );
  }
  const icon = CATEGORY_GROUPS.find((g) => g.id === id)!.icon;
  return (
    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full" style={{ background: categoryById(icon)!.bg }}>
      <CategoryIcon id={icon} size={26} />
    </span>
  );
}

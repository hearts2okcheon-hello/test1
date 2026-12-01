import Link from "next/link";
import type { ListTabId } from "@/lib/homeTabs";
import { CategorySwipe } from "./CategorySwipe";

/**
 * 가게 목록 화면의 머리: 홈으로 가는 화살표 · 제목 · 카테고리 줄.
 * 실제 화면(app/stores/(list)/page.tsx)과 그 뼈대(components/Skeleton)가 함께 써서,
 * 목록을 받아 오는 동안에도 머리는 그대로 있다 (ADR-031)
 */
export function StoreListHead({ title, current }: { title: string; current: ListTabId }) {
  return (
    <>
      <header className="flex items-center gap-1.5">
        <Link href="/" aria-label="홈으로" className="-ml-2.5 flex size-11 items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </Link>
        <h1 className="font-display text-[26px] font-normal">{title}</h1>
      </header>
      <CategorySwipe current={current} />
    </>
  );
}

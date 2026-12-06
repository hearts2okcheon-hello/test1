import Link from "next/link";
import type { HomeTabId } from "@/lib/homeTabs";
import { CategorySwipe } from "./CategorySwipe";

/**
 * 가게 목록 화면의 머리: 홈으로 가는 화살표 · 제목 · 분류 줄(홈의 탭과 같다 — ADR-049).
 * 실제 화면(app/stores/(list)/page.tsx)과 그 뼈대(components/Skeleton)가 함께 써서,
 * 목록을 받아 오는 동안에도 머리는 그대로 있다 (ADR-031).
 * narrowed 는 켜진 탭 안의 한 분류만 보고 있을 때 (제목이 그 분류 이름이다)
 */
export function StoreListHead({ title, current, narrowed = false }: { title: string; current: HomeTabId; narrowed?: boolean }) {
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
      <CategorySwipe current={current} narrowed={narrowed} />
    </>
  );
}

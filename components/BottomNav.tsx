"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TAB_RESELECT } from "@/lib/nav";

const TABS = [
  { href: "/", label: "홈", match: (p: string) => p === "/" || p.startsWith("/stores"), paths: ["M4 11l8-7 8 7v9H4z", "M10 20v-5h4v5"] },
  { href: "/news", label: "소통광장", match: (p: string) => p.startsWith("/news"), paths: ["M4 5h13v14H6a2 2 0 0 1-2-2z", "M17 9h3v8a2 2 0 0 1-2 2", "M8 9h5", "M8 13h5"] },
  { href: "/owner", label: "내 공간", match: (p: string) => p.startsWith("/owner"), paths: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4.5 20a7.5 7.5 0 0 1 15 0"] },
];

/**
 * 아래 탭 줄. 높이(윗선 2px + 72px + 홈 막대 자리)는 globals.css 의 --ok-nav-height 와 같아야 한다:
 * 떠 있는 쓰기 버튼(WriteFab)이 그 값만큼 위에 붙는다
 */
export function BottomNav({ at }: { at?: string } = {}) {
  const here = usePathname();
  // 화면을 옮기는 동안 미리 보여 주는 뼈대(components/NavLoading)에서는 가는 화면(at)의 탭을 켜 둔다
  const path = at ?? here;
  return (
    <nav aria-label="메뉴" className="sticky bottom-0 z-40 border-t-2 border-line bg-card pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid h-[72px] max-w-[640px] grid-cols-3">
        {TABS.map((t) => {
          const on = t.match(path);
          return (
            <Link
              key={t.href}
              href={t.href}
              prefetch
              data-tour={`tab-${t.href === "/" ? "home" : t.href === "/news" ? "news" : "owner"}`}
              aria-current={on ? "page" : undefined}
              onClick={() => {
                if (here === t.href) window.dispatchEvent(new CustomEvent(TAB_RESELECT, { detail: t.href }));
              }}
              className={`flex flex-col items-center justify-center gap-[3px] font-display text-sm ${on ? "text-sage-deep" : "text-muted"}`}>
              {/* data-tour-part: 단계별 안내가 탭 전체가 아니라 아이콘과 글자만 감싸 밝게 남긴다.
                  글자는 줄 간격 없이 재고(leading-none), 위아래 3px 로 원래 줄 높이(20px)와 자리를 그대로 둔다 */}
              <svg data-tour-part width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {t.paths.map((d) => <path key={d} d={d} />)}
              </svg>
              <span data-tour-part className="my-[3px] leading-none">{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

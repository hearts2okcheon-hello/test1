import Link from "next/link";
import { redirect } from "next/navigation";
import { BookmarkList } from "@/components/BookmarkList";
import { BottomNav } from "@/components/BottomNav";
import type { BookmarkItem } from "@/lib/bookmarks";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** 내 공간 → 옥천신문 보관함 (ADR-034): 소통광장에서 보관함에 담은 기사를 모아 본다. 카카오로 로그인한 사람만 */
export default async function BookmarksPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) redirect("/owner");
  const { data } = await supabase.rpc("get_my_news_bookmarks");

  return (
    <>
      <main className="flex flex-1 flex-col gap-4 px-[18px] pt-4 pb-5">
        <header className="flex items-center gap-2.5">
          <Link href="/owner" aria-label="내 공간으로 돌아가기" className="flex size-[46px] shrink-0 items-center justify-center rounded-full border-2 border-line bg-card">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <h1 className="font-display text-[23px] font-normal">옥천신문 보관함</h1>
        </header>
        <BookmarkList items={(data ?? []) as BookmarkItem[]} />
      </main>
      <BottomNav />
    </>
  );
}

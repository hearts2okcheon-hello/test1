import { BannerCarousel } from "@/components/BannerCarousel";
import { BottomNav } from "@/components/BottomNav";
import { Osori } from "@/components/Osori";
import { PageView } from "@/components/PageView";
import { UsertestNotice } from "@/components/UsertestNotice";
import { WriteFab } from "@/components/WriteFab";
import { NEWS_DAYS, getRecentNews } from "@/lib/okinews";
import { plazaTab, type PlazaPost } from "@/lib/plaza";
import { createClient } from "@/lib/supabase/server";
import type { NewsStat } from "./NewsCards";
import { NewsList } from "./NewsList";

export const dynamic = "force-dynamic";

/**
 * 소통광장 (ADR-018, ADR-023, ADR-035, ADR-039): 맨 위에 광고 배너, 그 아래 "우리동네 소식".
 * 줄에서 옥천신문(최근 기사) · 동네 이야기(주민 글) · 사장님 소식(사장님이 쓴 가게 소식 · 공지)을 고른다.
 * ?tab= 으로 처음 열 줄을 정할 수 있다 (없어진 이웃 제보 줄의 예전 주소는 동네 이야기로 연다)
 */
export default async function PlazaPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const supabase = await createClient();
  const [recent, stories, storePosts, auth, admin, owner] = await Promise.all([
    getRecentNews(),
    supabase.rpc("get_plaza_posts", { p_limit: 60, p_kind: "story" }),
    supabase.rpc("get_plaza_posts", { p_limit: 60, p_kind: "store" }),
    supabase.auth.getUser(),
    // 관리자는 남의 글도 지울 수 있다 (점 세 개 메뉴)
    supabase.rpc("okc_is_admin"),
    supabase.rpc("okc_owner_mode"),
  ]);
  const signedIn = !!auth.data.user && !auth.data.user.is_anonymous;
  const stats = recent.news.length > 0 ? await supabase.rpc("get_news_stats", { p_article_ids: recent.news.map((n) => n.id) }) : { data: [] };

  return (
    <>
      <main className="ok-wide flex flex-1 flex-col gap-4 px-5 pt-5 pb-28">
        <header className="flex items-center gap-3">
          <Osori mood="talk" size={72} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="font-display text-[26px] font-normal">소통광장</h1>
            <p className="text-[13px] text-muted">옥천신문 기사와 가게 소식을 보고, 동네 이야기를 나눠요</p>
          </div>
        </header>

        {/* 사용자 테스트 사이트에서만 보이는 한 줄 (ADR-046). 운영 사이트에서는 아무것도 없다 */}
        <UsertestNotice />

        <BannerCarousel />

        <section aria-labelledby="community-title" className="flex flex-col gap-3">
          <h2 id="community-title" className="font-display text-[22px] font-normal">우리동네 소식</h2>
          <NewsList
            stories={(stories.data ?? []) as PlazaPost[]}
            storePosts={(storePosts.data ?? []) as PlazaPost[]}
            isAdmin={admin.data === true && signedIn}
            signedIn={signedIn}
            news={recent.news}
            stats={(stats.data ?? []) as NewsStat[]}
            newsLoaded={recent.loaded}
            newsDays={NEWS_DAYS}
            initialTab={plazaTab(tab)}
          />
        </section>
      </main>
      {/* 가게 소식·공지 쓰기는 가게를 등록하는(한) 사람에게만 보인다 (ADR-019) */}
      <WriteFab owner={owner.data === true} />
      <BottomNav />
      <PageView />
    </>
  );
}

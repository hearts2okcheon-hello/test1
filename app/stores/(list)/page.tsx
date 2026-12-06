import { BottomNav } from "@/components/BottomNav";
import { PageView } from "@/components/PageView";
import { StoreArticlesProvider } from "@/components/StoreArticles";
import { StoreListHead } from "@/components/StoreListHead";
import { WriteFab } from "@/components/WriteFab";
import { listView, storesInList } from "@/lib/homeTabs";
import { createClient } from "@/lib/supabase/server";
import type { StoreArticle, StoreSign } from "@/lib/types";
import { StoreList } from "./StoreList";

export const dynamic = "force-dynamic";

/**
 * 가게 목록. 홈의 "더 보기"에서 들어온다. 분류 줄은 홈의 탭과 같다 (전체 · 식당 · 카페·디저트 · 미용 … — ADR-049).
 * ?cat= 은 그 탭, ?sub= 은 홈의 "한식 더 보기"처럼 그 탭 안의 한 분류만 볼 때 붙는다
 */
export default async function StoresPage({ searchParams }: { searchParams: Promise<{ cat?: string | string[]; sub?: string | string[] }> }) {
  const { cat, sub } = await searchParams;
  // 같은 이름이 두 번 적힌 주소는 첫 값만 본다
  const view = listView([cat].flat()[0], [sub].flat()[0]);
  const supabase = await createClient();
  const [{ data, error }, owner, articles] = await Promise.all([supabase.rpc("get_store_signs"), supabase.rpc("okc_owner_mode"), supabase.rpc("get_store_articles")]);
  const stores = storesInList((data ?? []) as StoreSign[], view);
  const listKey = `${view.tab}/${view.category?.id ?? ""}`;

  return (
    <>
      <main className="ok-wide flex flex-1 flex-col gap-4 px-5 pt-5 pb-28">
        {/* 머리(화살표 · 제목 · 분류 줄)는 받아 오는 동안의 뼈대와 같은 부품을 쓴다 (ADR-031) */}
        <StoreListHead title={view.title} current={view.tab} narrowed={view.category !== null} />
        {error ? (
          <p className="rounded-[22px] border-2 border-dashed border-line px-4 py-3 text-sm text-muted">가게 소식을 불러오지 못했어요. 잠시 뒤 새로고침 해 주세요.</p>
        ) : (
          <div id="store-list" className="flex flex-col gap-4">
            <StoreArticlesProvider articles={(articles.data ?? []) as StoreArticle[]}>
              <StoreList key={listKey} stores={stores} />
            </StoreArticlesProvider>
          </div>
        )}
      </main>
      <WriteFab owner={owner.data === true} />
      <BottomNav />
      <PageView />
    </>
  );
}

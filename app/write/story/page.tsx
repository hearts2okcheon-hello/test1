import { BackButton } from "@/components/BackButton";
import { createClient } from "@/lib/supabase/server";
import type { OwnerHome } from "@/lib/types";
import { CommunityComposer } from "../../news/Community";

export const dynamic = "force-dynamic";

/**
 * 동네 이야기 쓰기. 소통광장의 쓰기 버튼에서 들어온다.
 * 글에 보일 내 닉네임과, 사장님이면 가게 이름으로도 쓸 수 있게 내 가게를 함께 넘긴다 (ADR-035)
 */
export default async function StoryWritePage() {
  const supabase = await createClient();
  const [{ data }, homeRes] = await Promise.all([supabase.auth.getUser(), supabase.rpc("get_owner_home")]);
  const signedIn = !!data.user && !data.user.is_anonymous;
  const home = (homeRes.data ?? { state: "no_store", is_admin: false }) as OwnerHome;
  const nickname = home.state === "no_store" ? null : home.profile.nickname;
  const store = home.state === "owner" ? { id: home.store.store_id, name: home.store.name } : null;

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-5 pb-8">
      <header className="flex items-center gap-2.5">
        <BackButton />
        <h1 className="font-display text-[23px] font-normal">동네 이야기 쓰기</h1>
      </header>
      <CommunityComposer signedIn={signedIn} nickname={nickname} store={store} />
    </main>
  );
}

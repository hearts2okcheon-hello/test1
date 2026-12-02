import { BackButton } from "@/components/BackButton";
import { createClient } from "@/lib/supabase/server";
import type { OwnerHome } from "@/lib/types";
import { CommunityComposer } from "../../news/Community";

export const dynamic = "force-dynamic";

/**
 * 동네 이야기 쓰기. 소통광장의 쓰기 버튼에서 들어온다.
 * 익명(기본값) 또는 내 닉네임으로 쓴다: 닉네임으로 쓸 수 있게 내 정보의 닉네임을 함께 넘긴다 (ADR-039).
 * 가게 이름으로 쓰는 글은 "가게 소식·공지"(/owner/news)에서 따로 쓴다
 */
export default async function StoryWritePage() {
  const supabase = await createClient();
  const [{ data }, homeRes] = await Promise.all([supabase.auth.getUser(), supabase.rpc("get_owner_home")]);
  const signedIn = !!data.user && !data.user.is_anonymous;
  const home = (homeRes.data ?? { state: "no_store", is_admin: false }) as OwnerHome;
  const nickname = home.state === "no_store" ? null : home.profile.nickname;

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-5 pb-8">
      <header className="flex items-center gap-2.5">
        <BackButton />
        <h1 className="font-display text-[23px] font-normal">동네 이야기 쓰기</h1>
      </header>
      <CommunityComposer signedIn={signedIn} nickname={nickname} />
    </main>
  );
}

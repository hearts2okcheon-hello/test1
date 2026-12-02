import { notFound } from "next/navigation";
import { PageView } from "@/components/PageView";
import { PlazaPostView } from "@/components/PlazaPostView";
import type { PlazaPostDetail } from "@/lib/plaza";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 동네 이야기(주민 글) 하나를 전체 화면으로 보고 공감·댓글을 남긴다. 화면의 머리 · 글 · 아래 댓글 칸은 PlazaPostView 가 그린다 */
export default async function CommunityPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [postRes, auth, admin] = await Promise.all([supabase.rpc("get_plaza_post", { p_kind: "story", p_post_id: id }), supabase.auth.getUser(), supabase.rpc("okc_is_admin")]);
  const post = ((postRes.data ?? []) as PlazaPostDetail[])[0];
  if (!post) notFound();
  const signedIn = !!auth.data.user && !auth.data.user.is_anonymous;

  return (
    <>
      <PlazaPostView post={post} signedIn={signedIn} isAdmin={admin.data === true && signedIn} />
      <PageView />
    </>
  );
}

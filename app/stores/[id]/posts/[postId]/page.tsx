import { notFound } from "next/navigation";
import { BackButton } from "@/components/BackButton";
import { PageView } from "@/components/PageView";
import { PlazaPostView } from "@/components/PlazaPostView";
import type { PlazaPostDetail } from "@/lib/plaza";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 사장님이 쓴 글(가게 소식 · 공지) 하나를 전체 화면으로 본다. 소통광장·홈·가게 화면에서 글을 누르면 여기로 온다 (ADR-025).
 * 동네 이야기의 글과 같은 모양이고 공감·댓글을 남길 수 있다 (ADR-035)
 */
export default async function PostPage({ params }: { params: Promise<{ id: string; postId: string }> }) {
  const { id, postId } = await params;
  if (!UUID.test(id) || !UUID.test(postId)) notFound();

  const supabase = await createClient();
  const [postRes, auth, admin] = await Promise.all([supabase.rpc("get_plaza_post", { p_kind: "store", p_post_id: postId }), supabase.auth.getUser(), supabase.rpc("okc_is_admin")]);
  const post = ((postRes.data ?? []) as PlazaPostDetail[])[0];
  // 주소의 가게와 글의 가게가 다르면 없는 글로 본다
  if (!post || post.store_id !== id) notFound();
  const signedIn = !!auth.data.user && !auth.data.user.is_anonymous;

  return (
    <>
      <header className="flex items-center gap-2.5 px-5 pt-4 pb-2">
        <BackButton fallback={`/stores/${id}`} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate font-display text-[21px] leading-tight font-normal">사장님 소식</h1>
          <span className="truncate text-[13px] text-muted">{post.author_name}</span>
        </div>
      </header>
      <main className="flex flex-1 flex-col gap-[18px] px-5 pt-1 pb-6">
        <PlazaPostView post={post} signedIn={signedIn} isAdmin={admin.data === true && signedIn} />
      </main>
      <PageView name="store_view" storeId={id} />
    </>
  );
}

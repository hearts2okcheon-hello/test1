import { usertestOrigin, usertestPageHtml } from "@/lib/usertest";

/**
 * 사용자 테스트용 가상 프로그램 · 행사 안내 (ADR-046). 소통광장 배너에서 새 창으로 열리는, 앱 화면과 따로 서는 웹페이지다.
 * 테스트 사이트(NEXT_PUBLIC_USERTEST_ORIGIN 이 있는 사이트)에서만 열리고, 운영 사이트에서는 없는 주소(404)다
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const html = usertestOrigin() ? usertestPageHtml(slug) : null;
  if (html === null) {
    return new Response("Not Found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex, nofollow" } });
  }
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, nofollow", "cache-control": "no-store" } });
}

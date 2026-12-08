import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { qrRedirect } from "@/lib/qrRedirect";
import { supabaseEnv } from "@/lib/supabase/env";

type CookieToSet = { name: string; value: string; options: CookieOptions };

// Supabase 세션 쿠키 갱신
export async function middleware(request: NextRequest) {
  // [임시] 성과발표회 QR 이동. 2026-12-08 19시에 저절로 멈춘다 (lib/qrRedirect.ts)
  const away = qrRedirect({ url: request.nextUrl, host: request.headers.get("host"), accept: request.headers.get("accept") });
  if (away) return NextResponse.redirect(away, { status: 307, headers: { "Cache-Control": "no-store" } });

  let response = NextResponse.next({ request });
  // 설정이 없으면 건너뛰고, 화면의 에러 페이지가 안내한다
  const env = supabaseEnv();
  if (!env) return response;

  const supabase = createServerClient(
    env.url,
    env.key,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|osori/|logo.webp|app-icon.jpg|manifest.webmanifest|sw.js|icons/|og.png|api/push/).*)"],
};

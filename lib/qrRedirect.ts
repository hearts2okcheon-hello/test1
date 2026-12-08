// [임시 · 2026-12-08 성과발표회] QR(oksori.vercel.app)로 온 손님을 테스트 사이트 홈으로 보낸다.
// 정해진 끝 시각은 없다. 사용자가 꺼 달라고 하면 QR_ON 을 false 로 바꾸고 배포한다
export const QR_HOST = "oksori.vercel.app";
export const QR_TARGET = "https://oksori-test.vercel.app/";
export const QR_ON: boolean = true;

/** 이 요청을 보낼 곳. 보내지 않으면 null */
export function qrRedirect(req: { url: URL; host: string | null; accept: string | null }, on: boolean = QR_ON): string | null {
  if (!on || req.host !== QR_HOST || req.url.pathname !== "/") return null;
  // 설치한 앱으로 연 홈(manifest 의 start_url), 로그인하고 돌아오는 길(로그인 코드를 다른 사이트로 넘기지 않는다)
  if (req.url.searchParams.get("from") === "app" || req.url.searchParams.has("code")) return null;
  // 주소로 새로 연 것만. 앱 안에서 홈 탭을 누른 이동은 화면 조각을 달라고 하므로 text/html 이 없다
  // (middleware 에서는 Next 가 rsc 머리글을 지워서 그것으로 가릴 수 없다)
  return req.accept?.includes("text/html") ? QR_TARGET : null;
}

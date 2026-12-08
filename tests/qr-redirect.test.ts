import { describe, expect, it } from "vitest";
import { QR_TARGET, qrRedirect } from "@/lib/qrRedirect";

const HTML = "text/html,application/xhtml+xml,*/*;q=0.8";
const before = Date.parse("2026-12-08T18:59:59+09:00");
const go = (path: string, now = before, host = "oksori.vercel.app", accept: string | null = HTML) =>
  qrRedirect({ url: new URL(path, `https://${host}`), host, accept }, now);

describe("[임시] 성과발표회 QR 이동", () => {
  it("12월 8일 19시 전에는 운영 첫 화면을 테스트 사이트로 보낸다", () => {
    expect(go("/")).toBe(QR_TARGET);
    expect(go("/?utm=qr")).toBe(QR_TARGET);
  });
  it("19시가 되면 저절로 멈춘다", () => {
    expect(go("/", Date.parse("2026-12-08T19:00:00+09:00"))).toBeNull();
  });
  it("설치한 앱 · 로그인 코드 · 앱 안의 이동 · 다른 주소 · 다른 사이트는 그대로 둔다", () => {
    expect(go("/?from=app")).toBeNull();
    expect(go("/?code=x")).toBeNull();
    expect(go("/", before, "oksori.vercel.app", "*/*")).toBeNull();
    expect(go("/", before, "oksori.vercel.app", null)).toBeNull();
    expect(go("/stores")).toBeNull();
    expect(go("/", before, "oksori-test.vercel.app")).toBeNull();
  });
});

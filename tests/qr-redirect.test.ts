import { describe, expect, it } from "vitest";
import { QR_TARGET, qrRedirect } from "@/lib/qrRedirect";

const HTML = "text/html,application/xhtml+xml,*/*;q=0.8";
const go = (path: string, on = true, host = "oksori.vercel.app", accept: string | null = HTML) =>
  qrRedirect({ url: new URL(path, `https://${host}`), host, accept }, on);

describe("[임시] 성과발표회 QR 이동", () => {
  it("켜져 있으면 시각과 상관없이 운영 첫 화면을 테스트 사이트로 보낸다", () => {
    expect(go("/")).toBe(QR_TARGET);
    expect(go("/?utm=qr")).toBe(QR_TARGET);
  });
  it("끄면 보내지 않는다", () => {
    expect(go("/", false)).toBeNull();
  });
  it("설치한 앱 · 로그인 코드 · 앱 안의 이동 · 다른 주소 · 다른 사이트는 그대로 둔다", () => {
    expect(go("/?from=app")).toBeNull();
    expect(go("/?code=x")).toBeNull();
    expect(go("/", true, "oksori.vercel.app", "*/*")).toBeNull();
    expect(go("/", true, "oksori.vercel.app", null)).toBeNull();
    expect(go("/stores")).toBeNull();
    expect(go("/", true, "oksori-test.vercel.app")).toBeNull();
  });
});

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // 한 번 본 화면은 30초 동안 기억해 둔다. 탭을 오갈 때 서버에 다시 묻지 않아 로딩이 없다
    staleTimes: { dynamic: 30 },
  },
  // [임시 · 2026-12-08 성과발표회] QR(oksori.vercel.app)로 온 손님을 테스트 사이트 홈으로 보낸다.
  // 발표가 끝나면 이 redirects 를 통째로 지우고 배포한다
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "host", value: "oksori.vercel.app" }],
        missing: [
          // 설치한 앱으로 연 홈(manifest 의 start_url)
          { type: "query", key: "from", value: "app" },
          // 로그인하고 돌아오는 길: 로그인 코드를 다른 사이트로 넘기지 않는다
          { type: "query", key: "code" },
          // 앱 안에서 홈 탭을 누른 이동
          { type: "header", key: "rsc" },
        ],
        destination: "https://oksori-test.vercel.app/",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;

// 사용자 테스트 사이트에서만 쓰는 내용 (ADR-046): 소통광장 배너 세 장, 배너가 가는 가상 프로그램 · 행사 안내 두 쪽,
//   홈 · 소통광장 머리 아래의 테스트 안내 한 줄.
// 테스트 사이트(Vercel 프로젝트 oksori-test)에만 환경변수 NEXT_PUBLIC_USERTEST_ORIGIN 에 그 사이트 주소를 넣는다
//   (예: https://oksori-test.vercel.app). 이 값이 없는 사이트(운영)에서는 이 파일의 내용이 어디에도 나오지 않는다.
// 배너 · 안내 쪽의 문구 · 날짜는 팀의 "옥소리 사용자 테스트 목데이터 구성 및 입력 명세" §10, 한 줄 안내는 §2-2 그대로다.
// 프로그램 · 행사는 모두 가상이다.
import type { Banner } from "./banners";

/** 사용자 테스트 사이트의 주소(origin). 설정이 없거나 주소가 아니면 null — 운영 사이트 */
export function usertestOrigin(raw: string | undefined = process.env.NEXT_PUBLIC_USERTEST_ORIGIN): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

/** 테스트 사이트의 홈 · 소통광장 맨 위에 띄우는 한 줄 안내. 명세 §2-2 의 예문 그대로다 */
export const USERTEST_NOTICE = "사용자 테스트 환경입니다. 가게와 주민 게시글, 프로그램·행사는 가상이며 옥천신문 기사는 실제 콘텐츠입니다.";

/** 지금 사이트에 띄울 한 줄 안내. 운영 사이트(설정 없음)에서는 null — 아무것도 띄우지 않는다 */
export function usertestNotice(origin: string | null = usertestOrigin()): string | null {
  return origin ? USERTEST_NOTICE : null;
}

/** 옥천신문 구독 안내. 옥천신문 누리집 위 메뉴의 "구독"이 가는 곳이다 (2026-12-05 에 열리는 것을 확인) */
export const OKINEWS_SUBSCRIBE_URL = "https://www.okinews.com/com/kd.html";

/** 줄이 바뀔 때 갈라지면 안 되는 말(날짜 · 시각 · 누르라는 말)을 한 덩어리로 묶는다: 사이의 빈칸을 "줄바꿈 없는 빈칸"으로 바꾼다 */
const keep = (text: string) => text.replace(/ /g, " ");

/**
 * 테스트 사이트의 소통광장 배너 세 장. 첫 장만 옥천신문의 실제 구독 안내이고, 나머지 두 장은 가상 안내 쪽으로 간다.
 * 셋 다 바깥 주소(https://…)라서 새 창으로 열린다. 배너 칸의 모양 · 크기 · 글꼴 · 넘기는 방식은 운영과 같고 글과 갈 곳만 다르다.
 *
 * 명세의 문구는 장마다 세 도막인데 배너 칸은 제목(두 줄까지)과 설명(세 줄까지) 두 칸이다.
 * 그래서 첫 도막을 제목에, 나머지 두 도막을 마침표로 이어 설명에 넣었다. 낱말과 읽는 순서는 명세 그대로다.
 * 첫 장만은 제목이 "…가장 가까이," 에서 끝나고 "옥천신문" 이 설명의 첫 낱말이다:
 *   제목에 다 넣으면 폭 383px 이하 휴대폰(갤럭시 S 360, 아이폰 SE 375 등)에서 두 줄을 넘어 "옥천신문" 이 잘린다.
 * 2026-12-05 에 실제 화면에서 재 보니 세 장 모두 폭 354px 이상에서 잘리지 않는다 (그보다 좁으면 1 · 2번 장이 말줄임표로 줄어든다)
 */
export function usertestBanners(origin: string): Banner[] {
  return [
    {
      id: "ut-okinews",
      title: `우리 동네 이야기를 ${keep("가장 가까이,")}`,
      body: `옥천신문. 지역의 소식을 꾸준히 만나보세요. ${keep("구독 안내 보기")}`,
      href: OKINEWS_SUBSCRIBE_URL,
      tone: "sand",
      mood: "talk",
    },
    {
      id: "ut-program",
      title: `겨울 오후, ${keep("한 문장 필사")}`,
      body: `가상 동네책방 겨울 독서·필사 모임. ${keep("12월 7일")} ${keep("낮 12시까지 모집")}`,
      href: `${origin}/ut/winter-reading`,
      tone: "sage",
      mood: "proud",
    },
    {
      id: "ut-market",
      title: `이번 주말, 겨울 ${keep("마을 장터")}`,
      body: `작은 물건 구경과 ${keep("가족 체험.")} ${keep("12월 6일")} 11:00~16:00`,
      href: `${origin}/ut/winter-market`,
      tone: "yellow",
      mood: "find",
    },
  ];
}

export type UsertestPage = {
  title: string;
  /** 제목 바로 앞에 두는 "가상" 안내 */
  notice: string;
  intro: string;
  /** 항목 이름과 내용. 내용이 여러 줄이면 배열 */
  rows: [label: string, value: string | string[]][];
  /** 맨 아래에 한 번 더 적는 안내 */
  footer: string;
};

/** 주소 /ut/<이름> 으로 열리는 가상 안내. 신청 · 결제 · 연락처 · 지도는 넣지 않는다 */
export const USERTEST_PAGES: Record<string, UsertestPage> = {
  "winter-reading": {
    title: "겨울 오후, 한 문장 필사",
    notice: "옥소리 사용자 테스트를 위한 가상 프로그램입니다. 실제 모집이나 신청을 받지 않습니다.",
    intro: "좋아하는 문장을 읽고 손으로 적어보는 가상의 독서·필사 모임입니다. 책을 많이 읽지 않아도 편하게 참여하는 상황으로 구성했습니다.",
    rows: [
      ["모집 기간", "2026년 12월 5일(토) ~ 12월 7일(월) 낮 12시"],
      ["프로그램 일시", "2026년 12월 12일(토) 14:00 ~ 15:30"],
      ["장소", "가상 동네책방 모임방"],
      ["대상 · 정원", "성인 주민 8명"],
      ["비용", "무료"],
      ["준비물", "필기구, 적고 싶은 문장 한 편"],
      ["문의 · 신청", "테스트용 안내이며 실제 신청은 진행되지 않습니다."],
    ],
    footer: "장소 · 대상 · 정원 · 비용은 모두 테스트를 위한 가상 설정입니다.",
  },
  "winter-market": {
    title: "겨울 마을 장터와 가족 체험",
    notice: "옥소리 사용자 테스트를 위한 가상 행사입니다. 실제 개최되는 행사가 아닙니다.",
    intro: "생활 소품을 둘러보고 종이 장식 만들기 체험을 하는 주말 행사 시나리오입니다.",
    rows: [
      ["일시", "2026년 12월 6일(일) 11:00 ~ 16:00"],
      ["장소", "가상 마을광장"],
      ["시간 구성", ["11:00 장터 시작", "13:00 ~ 15:00 종이 장식 체험", "16:00 마무리"]],
      ["비용", "입장 무료 (가상 설정)"],
      ["준비물 · 안내", "따뜻한 옷차림"],
    ],
    footer: "체험 신청 · 개인정보 수집 · 결제는 없습니다. 실제로 열리는 행사가 아니니 방문하지 마세요.",
  },
};

const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// 색은 앱의 바탕 · 글자 · 카드 · 선 · 노랑 · 모래색(app/globals.css) 그대로 쓴다
const STYLE = `
*{box-sizing:border-box}
body{margin:0;background:#FBF5E6;color:#5B4636;font-family:system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif;font-size:17px;line-height:1.6;word-break:keep-all;-webkit-text-size-adjust:100%}
main{max-width:560px;margin:0 auto;padding:20px 20px 48px}
.back{margin:0 0 16px}
.back a{display:inline-flex;align-items:center;min-height:48px;padding:0 16px;border:2px solid #E8DAB8;border-radius:16px;background:#FFFDF6;color:#5B4636;font-size:16px;font-weight:700;text-decoration:none}
.notice{margin:0 0 12px;padding:12px 14px;border:2px solid #D9A43A;border-radius:14px;background:#FFF1CF;font-weight:700}
h1{margin:0 0 12px;font-size:26px;line-height:1.3;text-wrap:balance}
.intro{margin:0 0 20px}
dl{margin:0;border:2px solid #E8DAB8;border-radius:18px;background:#FFFDF6;overflow:hidden}
dt{padding:12px 16px 0;color:#7A6654;font-size:14px;font-weight:700}
dd{margin:0;padding:2px 16px 12px;border-bottom:1px solid #E8DAB8}
dd:last-child{border-bottom:0}
ul{margin:0;padding:0;list-style:none}
.footer{margin:20px 0 24px;padding:12px 14px;border-radius:14px;background:#EFE9DF;font-size:15px}
`.trim();

/** 가상 안내 한 쪽의 HTML. 앱 화면(아래 탭 등)이 붙지 않는, 혼자 서는 웹페이지다. 모르는 이름이면 null */
export function usertestPageHtml(slug: string): string | null {
  if (!Object.hasOwn(USERTEST_PAGES, slug)) return null;
  const page = USERTEST_PAGES[slug];
  const rows = page.rows
    .map(([label, value]) => {
      const body = Array.isArray(value) ? `<ul>${value.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : esc(value);
      return `<dt>${esc(label)}</dt><dd>${body}</dd>`;
    })
    .join("\n");
  const back = `<p class="back"><a href="/news">← 옥!소리로 돌아가기</a></p>`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(page.title)} · 사용자 테스트용 가상 안내</title>
<style>${STYLE}</style>
</head>
<body>
<main>
${back}
<p class="notice">${esc(page.notice)}</p>
<h1>${esc(page.title)}</h1>
<p class="intro">${esc(page.intro)}</p>
<dl>
${rows}
</dl>
<p class="footer">${esc(page.footer)}</p>
${back}
</main>
</body>
</html>
`;
}

import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/ut/[slug]/route";
import { activeBanners, BANNERS } from "@/lib/banners";
import { OKINEWS_SUBSCRIBE_URL, USERTEST_NOTICE, USERTEST_PAGES, usertestBanners, usertestNotice, usertestOrigin, usertestPageHtml } from "@/lib/usertest";

const TEST_SITE = "https://oksori-test.vercel.app";
/** 줄바꿈 없는 빈칸. 날짜 · 시각처럼 갈라지면 안 되는 말 사이에 들어 있다 */
const NBSP = " ";
const plain = (text: string) => text.replace(/ /g, " ");

// T-UT-01
describe("사용자 테스트 사이트인지 아는 법 (ADR-046)", () => {
  it("설정이 없으면 테스트 사이트가 아니다 (운영 사이트)", () => {
    expect(usertestOrigin(undefined)).toBeNull();
    expect(usertestOrigin("")).toBeNull();
    expect(usertestOrigin("   ")).toBeNull();
  });

  it("사이트 주소를 넣으면 그 주소만 남긴다 (끝의 / 와 뒤 경로는 뗀다)", () => {
    expect(usertestOrigin(TEST_SITE)).toBe(TEST_SITE);
    expect(usertestOrigin(`${TEST_SITE}/`)).toBe(TEST_SITE);
    expect(usertestOrigin(` ${TEST_SITE}/news?tab=story `)).toBe(TEST_SITE);
    expect(usertestOrigin("http://localhost:3000")).toBe("http://localhost:3000");
  });

  it("주소가 아닌 값은 설정이 없는 것으로 본다", () => {
    expect(usertestOrigin("1")).toBeNull();
    expect(usertestOrigin("true")).toBeNull();
    expect(usertestOrigin("oksori-test.vercel.app")).toBeNull();
    expect(usertestOrigin("javascript:alert(1)")).toBeNull();
    expect(usertestOrigin("ftp://example.com")).toBeNull();
  });
});

// T-UT-02
describe("소통광장 배너: 테스트 사이트에서만 테스트용 세 장 (ADR-046)", () => {
  it("운영 사이트에서는 원래 배너 그대로", () => {
    expect(activeBanners(null)).toBe(BANNERS);
  });

  it("테스트 사이트에서는 옥천신문 구독 안내 · 가상 프로그램 · 가상 주말 행사 순서로 세 장", () => {
    const list = activeBanners(TEST_SITE);
    expect(list).toEqual(usertestBanners(TEST_SITE));
    expect(list.map((b) => b.id)).toEqual(["ut-okinews", "ut-program", "ut-market"]);
    expect(list[0].href).toBe(OKINEWS_SUBSCRIBE_URL);
    expect(list[1].href).toBe(`${TEST_SITE}/ut/winter-reading`);
    expect(list[2].href).toBe(`${TEST_SITE}/ut/winter-market`);
  });

  it("세 장 모두 바깥 주소라서 새 창으로 열리고, 그림 없이 글 배너다", () => {
    for (const b of usertestBanners(TEST_SITE)) {
      expect(b.href.startsWith("https://")).toBe(true);
      expect(b.image).toBeUndefined();
      expect(b.title).not.toBe("");
      expect(b.body).not.toBe("");
    }
  });

  it("첫 장은 옥천신문의 실제 구독 안내로 간다", () => {
    expect(OKINEWS_SUBSCRIBE_URL.startsWith("https://www.okinews.com/")).toBe(true);
  });

  it("명세의 문구가 빠짐없이, 명세의 순서대로 들어 있다", () => {
    // 제목과 설명을 이어 읽은 글. 줄바꿈 없는 빈칸은 보통 빈칸으로 되돌려 견준다
    const text = usertestBanners(TEST_SITE).map((b) => plain(`${b.title} ${b.body}`));
    expect(text[0]).toBe("우리 동네 이야기를 가장 가까이, 옥천신문. 지역의 소식을 꾸준히 만나보세요. 구독 안내 보기");
    expect(text[1]).toBe("겨울 오후, 한 문장 필사 가상 동네책방 겨울 독서·필사 모임. 12월 7일 낮 12시까지 모집");
    expect(text[2]).toBe("이번 주말, 겨울 마을 장터 작은 물건 구경과 가족 체험. 12월 6일 11:00~16:00");
    for (const phrase of ["우리 동네 이야기를 가장 가까이, 옥천신문", "지역의 소식을 꾸준히 만나보세요", "구독 안내 보기"]) expect(text[0]).toContain(phrase);
    for (const phrase of ["겨울 오후, 한 문장 필사", "가상 동네책방 겨울 독서·필사 모임", "12월 7일 낮 12시까지 모집"]) expect(text[1]).toContain(phrase);
    for (const phrase of ["이번 주말, 겨울 마을 장터", "작은 물건 구경과 가족 체험", "12월 6일 11:00~16:00"]) expect(text[2]).toContain(phrase);
  });

  it("제목은 좁은 휴대폰에서도 두 줄에 들어가는 길이다: 첫 장의 '옥천신문'은 설명의 첫 낱말로 둔다", () => {
    // 제목 칸은 두 줄까지만 보인다. "우리 동네 이야기를 가장 가까이, 옥천신문" 을 다 넣으면 폭 383px 이하에서 세 줄이 되어 "옥천신문" 이 잘린다 (2026-12-05 실측)
    const titles = usertestBanners(TEST_SITE).map((b) => plain(b.title));
    expect(titles).toEqual(["우리 동네 이야기를 가장 가까이,", "겨울 오후, 한 문장 필사", "이번 주말, 겨울 마을 장터"]);
    expect(usertestBanners(TEST_SITE)[0].body.startsWith("옥천신문.")).toBe(true);
  });

  it("날짜와 누르라는 말은 줄이 바뀌어도 갈라지지 않게 묶여 있다", () => {
    const [okinews, program, market] = usertestBanners(TEST_SITE);
    expect(okinews.body).toContain(`구독${NBSP}안내${NBSP}보기`);
    expect(program.body).toContain(`12월${NBSP}7일`);
    expect(program.body).toContain(`낮${NBSP}12시까지${NBSP}모집`);
    expect(market.body).toContain(`12월${NBSP}6일`);
  });

  it("가상 안내로 가는 배너는 실제로 있는 안내 페이지를 가리킨다", () => {
    for (const b of usertestBanners(TEST_SITE).slice(1)) {
      const slug = b.href.slice(`${TEST_SITE}/ut/`.length);
      expect(usertestPageHtml(slug)).not.toBeNull();
    }
  });
});

// T-UT-03
describe("가상 프로그램 · 행사 안내 페이지 (ADR-046)", () => {
  const slugs = Object.keys(USERTEST_PAGES);

  it("두 개가 있다", () => {
    expect(slugs).toEqual(["winter-reading", "winter-market"]);
  });

  it("혼자 서는 웹페이지이고, 검색에 잡히지 않게 한다", () => {
    for (const slug of slugs) {
      const html = usertestPageHtml(slug)!;
      expect(html.startsWith("<!doctype html>")).toBe(true);
      expect(html).toContain('<html lang="ko">');
      expect(html).toContain('name="robots" content="noindex, nofollow"');
      expect(html).toContain(`<title>${USERTEST_PAGES[slug].title}`);
    }
  });

  it("가상이라는 안내가 제목 바로 앞에 있다", () => {
    for (const slug of slugs) {
      const page = USERTEST_PAGES[slug];
      const html = usertestPageHtml(slug)!;
      const notice = html.indexOf(page.notice);
      const title = html.indexOf("<h1");
      expect(notice).toBeGreaterThan(0);
      expect(title).toBeGreaterThan(notice);
      // 안내와 제목 사이에 다른 글이 끼어들지 않는다
      expect(html.slice(notice + page.notice.length, title).replace(/<[^>]+>/g, "").trim()).toBe("");
      expect(html).toContain(`>${page.title}</h1>`);
    }
    expect(USERTEST_PAGES["winter-reading"].notice).toBe("옥소리 사용자 테스트를 위한 가상 프로그램입니다. 실제 모집이나 신청을 받지 않습니다.");
    expect(USERTEST_PAGES["winter-market"].notice).toBe("옥소리 사용자 테스트를 위한 가상 행사입니다. 실제 개최되는 행사가 아닙니다.");
  });

  it("명세의 날짜와 내용이 들어 있다", () => {
    const reading = usertestPageHtml("winter-reading")!;
    for (const s of ["겨울 오후, 한 문장 필사", "2026년 12월 5일(토) ~ 12월 7일(월) 낮 12시", "2026년 12월 12일(토) 14:00 ~ 15:30", "가상 동네책방 모임방", "성인 주민 8명", "무료", "필기구, 적고 싶은 문장 한 편", "테스트용 안내이며 실제 신청은 진행되지 않습니다."]) {
      expect(reading).toContain(s);
    }
    const market = usertestPageHtml("winter-market")!;
    for (const s of ["겨울 마을 장터와 가족 체험", "2026년 12월 6일(일) 11:00 ~ 16:00", "가상 마을광장", "11:00 장터 시작", "13:00 ~ 15:00 종이 장식 체험", "16:00 마무리", "입장 무료", "따뜻한 옷차림"]) {
      expect(market).toContain(s);
    }
  });

  it("신청 · 결제 · 연락처 · 지도처럼 실제 행동을 이끄는 것이 없다", () => {
    for (const slug of slugs) {
      const html = usertestPageHtml(slug)!;
      expect(html).not.toMatch(/<form|<input|<button|<textarea|<select|<script|<iframe|tel:|mailto:|map\./i);
      // 바깥으로 가는 링크는 없고, 옥!소리로 돌아가는 링크만 있다
      const links = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
      expect(links.length).toBeGreaterThan(0);
      for (const href of links) expect(href).toBe("/news");
    }
  });

  it("모르는 주소는 없는 페이지", () => {
    expect(usertestPageHtml("nope")).toBeNull();
    expect(usertestPageHtml("")).toBeNull();
    expect(usertestPageHtml("constructor")).toBeNull();
    expect(usertestPageHtml("__proto__")).toBeNull();
    expect(usertestPageHtml("toString")).toBeNull();
  });
});

// T-UT-04
describe("/ut/[slug]: 테스트 사이트에서만 열린다 (ADR-046)", () => {
  afterEach(() => vi.unstubAllEnvs());
  const open = (slug: string) => GET(new Request(`https://example.test/ut/${slug}`), { params: Promise.resolve({ slug }) });

  it("운영 사이트(설정 없음)에서는 404", async () => {
    vi.stubEnv("NEXT_PUBLIC_USERTEST_ORIGIN", "");
    for (const slug of ["winter-reading", "winter-market", "nope"]) {
      const res = await open(slug);
      expect(res.status).toBe(404);
      expect(await res.text()).not.toContain("가상");
    }
  });

  it("테스트 사이트에서는 안내 페이지가 열린다", async () => {
    vi.stubEnv("NEXT_PUBLIC_USERTEST_ORIGIN", TEST_SITE);
    const res = await open("winter-market");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await res.text()).toContain("옥소리 사용자 테스트를 위한 가상 행사입니다.");
  });

  it("테스트 사이트에서도 모르는 주소는 404", async () => {
    vi.stubEnv("NEXT_PUBLIC_USERTEST_ORIGIN", TEST_SITE);
    expect((await open("nope")).status).toBe(404);
  });
});

// T-UT-05
describe("테스트 사이트의 한 줄 안내 (ADR-046)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("명세 §2 의 예문 그대로다", () => {
    expect(USERTEST_NOTICE).toBe("사용자 테스트 환경입니다. 가게와 주민 게시글, 프로그램·행사는 가상이며 옥천신문 기사는 실제 콘텐츠입니다.");
  });

  it("운영 사이트(설정 없음)에서는 안내가 없다", () => {
    expect(usertestNotice(null)).toBeNull();
    vi.stubEnv("NEXT_PUBLIC_USERTEST_ORIGIN", "");
    expect(usertestNotice()).toBeNull();
  });

  it("테스트 사이트에서는 안내 문구를 돌려준다", () => {
    expect(usertestNotice(TEST_SITE)).toBe(USERTEST_NOTICE);
    vi.stubEnv("NEXT_PUBLIC_USERTEST_ORIGIN", TEST_SITE);
    expect(usertestNotice()).toBe(USERTEST_NOTICE);
  });
});

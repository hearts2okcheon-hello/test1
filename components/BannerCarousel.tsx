import Link from "next/link";
import { activeBanners, type Banner } from "@/lib/banners";
import { Carousel } from "./Carousel";
import { Osori } from "./Osori";

// 테두리가 없어서 바탕색만으로 화면 바탕(paper)과 구별돼야 한다: 화면 바탕과 비슷한 크림색은 쓰지 않는다
const TONE: Record<Banner["tone"], string> = { sage: "bg-sage-soft", yellow: "bg-yellow-soft", sand: "bg-sand" };

/**
 * 소통광장 맨 위의 광고 배너 (ADR-023, ADR-040). 옆으로 밀거나 아래 점을 눌러 넘긴다.
 * 화면 위쪽에서 넉넉한 자리를 차지하게 가로 2 : 세로 1 로 크게 둔다 (전에는 높이 104px 로 묶여 있었다).
 * 바깥 테두리는 없고, 한 장 전체를 한 가지 바탕색으로 빈틈없이 채운다.
 * 넓은 화면에서는 가로를 640px 까지만 써서 비율이 그대로이고 그림 배너가 잘리지 않는다. 배너 내용은 lib/banners.ts
 * (사용자 테스트 사이트에서만 테스트용 세 장으로 바뀐다 — ADR-046)
 */
export function BannerCarousel({ banners = activeBanners() }: { banners?: Banner[] }) {
  if (banners.length === 0) return null;
  return (
    <Carousel label="광고와 안내" className="mx-auto w-full max-w-[640px]">
      {banners.map((b) => (
        <BannerSlide key={b.id} banner={b} />
      ))}
    </Carousel>
  );
}

function BannerSlide({ banner: b }: { banner: Banner }) {
  const cls = `flex aspect-[2/1] w-full items-center gap-3 overflow-hidden rounded-[22px] ${b.image ? "bg-card" : `${TONE[b.tone]} pr-4 pl-5`}`;
  const inner = b.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={b.image} alt={b.title} className="size-full object-cover" />
  ) : (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="line-clamp-2 font-display text-[22px] leading-[1.3] break-keep">{b.title}</span>
        <span className="line-clamp-3 text-[15px] leading-snug break-keep text-muted">{b.body}</span>
      </span>
      <Osori mood={b.mood} size={112} />
    </>
  );
  // 앱 안으로 가는 배너는 그대로 옮겨 가고, 바깥으로 가는 배너는 새 창으로 연다
  return b.href.startsWith("/") ? (
    <Link href={b.href} className={cls}>
      {inner}
    </Link>
  ) : (
    <a href={b.href} target="_blank" rel="noopener noreferrer" className={cls}>
      {inner}
    </a>
  );
}

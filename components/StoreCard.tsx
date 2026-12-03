import Link from "next/link";
import { categoryById, categoryOf } from "@/lib/categories";
import { REPORT_STYLES, cardBasisLine } from "@/lib/signs";
import { todayHours } from "@/lib/time";
import type { StoreSign } from "@/lib/types";
import { FavoriteStar } from "./FavoriteStar";
import { ScheduleBadge } from "./ScheduleBadge";
import { SignChip } from "./SignChip";
import { SourceLine } from "./SourceLine";
import { StoreArticles } from "./StoreArticles";

const TILES = 3;

/** 가게 프로필 동그라미: 올린 프로필 사진, 없으면 가게 이름 첫 글자 */
export function StoreLogo({ store, size = 48 }: { store: Pick<StoreSign, "name" | "category" | "logo_url">; size?: number }) {
  const c = categoryById(categoryOf(store.category))!;
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-line font-display text-lg" style={{ width: size, height: size, background: c.bg, color: c.fg }}>
      {store.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={store.logo_url} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        store.name.charAt(0)
      )}
    </span>
  );
}

/**
 * 가게 카드: 프로필 동그라미 · 이름 · 팻말, 그 아래 글 두 줄, 그 아래 가게·메뉴 사진 세 칸.
 * 사진이 있든 없든, 이름이 길든 짧든, 글이 한 줄이든 두 줄이든 카드 크기가 같다 (글 자리는 늘 두 줄을 잡아 둔다).
 * 글 첫 줄은 오늘 영업시간(또는 오늘 알린 팻말의 출처와 시각), 둘째 줄은 "등록한 영업시간 기준" (ADR-042).
 * 이 말은 영업시간으로 계산한 상태에 늘 따라붙어야 하므로(ADR-007) 영업시간과 한 줄에 잇지 않는다:
 * 휴대폰 폭에서는 한 줄에 다 들어가지 않아 끝이 "…"으로 잘렸다. 길어서 줄어드는 것은 첫 줄(영업시간)뿐이다.
 * 옥천신문이 기사를 붙인 가게는 맨 아래에 "옥천신문 기사" 줄이 더 붙고, 눌러서 펼친다 (ADR-020).
 * 가까운 순으로 볼 때는 내 자리에서의 거리(distance)가 사진 줄의 오른쪽 아래에 붙는다 (ADR-041)
 */
export function StoreCard({ store, extra, distance }: { store: StoreSign; extra?: string; distance?: string | null }) {
  const photos = (store.card_photos ?? []).slice(0, TILES);
  const c = categoryById(categoryOf(store.category))!;
  const basis = cardBasisLine(store);
  return (
    <div className="relative flex flex-col rounded-[22px] border-2 border-line bg-card">
      <Link href={`/stores/${store.store_id}`} className="flex w-full flex-col gap-2.5 rounded-[20px] px-3.5 pt-3.5 pb-3 text-left">
        <span className="flex h-[70px] items-start gap-3">
          <StoreLogo store={store} />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            {/* 오른쪽 위의 별과 겹치지 않게 이름 줄만 비켜 준다. 그 아래의 글은 카드 끝까지 쓴다 */}
            <span className="flex items-center gap-2 pr-8">
              <span className="min-w-0 truncate font-display text-[19px] leading-tight">{store.name}</span>
              <span className="shrink-0">{store.sign === "none" ? <ScheduleBadge status={store.schedule_status} /> : <SignChip sign={store.sign} atTime={store.at_time} />}</span>
            </span>
            <span className="flex flex-col text-[13px] leading-snug text-muted">
              {/* 둘째 줄에 근거가 오는 가게는 첫 줄을 한 줄로 줄이고, 근거가 없는 가게(오늘 알린 팻말 · 영업시간 모름)는 잡아 둔 두 줄을 다 쓴다 */}
              <span className={basis ? "truncate" : "line-clamp-2 break-words break-keep"}>
                <StoreNote store={store} />
                {extra}
              </span>
              {basis && <span className="whitespace-nowrap">{basis}</span>}
            </span>
          </span>
        </span>
        <span className="relative grid grid-cols-3 gap-1.5">
          {Array.from({ length: TILES }, (_, i) =>
            photos[i] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={photos[i]} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-xl border border-line object-cover" />
            ) : (
              <span key={i} aria-hidden className="flex aspect-[4/3] w-full items-center justify-center rounded-xl text-[12px]" style={{ background: c.bg, color: c.fg, opacity: 0.55 }}>
                {i === photos.length && photos.length === 0 ? "사진 준비 중" : ""}
              </span>
            ),
          )}
          {distance && (
            <span className="absolute right-1 bottom-1 rounded-full border-2 border-line bg-card px-2 text-[13px] leading-5 font-bold">
              <span className="sr-only">내 위치에서 </span>
              {distance}
            </span>
          )}
        </span>
      </Link>
      <StoreArticles storeId={store.store_id} storeName={store.name} />
      <FavoriteStar storeId={store.store_id} storeName={store.name} size={22} className="absolute top-0.5 right-0.5" />
    </div>
  );
}

/** 글 첫 줄. 영업시간으로 계산한 상태의 근거("등록한 영업시간 기준")는 여기에 잇지 않고 둘째 줄에 따로 둔다 (cardBasisLine) */
function StoreNote({ store }: { store: StoreSign }) {
  if (store.sign === "none") {
    return <>{todayHours(store.regular_hours) ?? "평소 영업시간 정보 없음"}</>;
  }
  if (store.sign === "checking" && store.signed_at) {
    return (
      <>
        <SourceLine source="neighbor" at={store.signed_at} verb="제보" />
        {store.report_kind ? ` · ${REPORT_STYLES[store.report_kind].label}` : ""}
      </>
    );
  }
  if (store.source && store.signed_at) {
    return (
      <>
        <SourceLine source={store.source} at={store.signed_at} />
        {store.memo ? ` · ${store.memo}` : ""}
      </>
    );
  }
  return null;
}

import { CHECKING_CHIP, SOURCE_STYLES, checkingNote, headChipStyle, signChip, sourceNote, statusHeadline } from "@/lib/signs";
import type { StoreSign } from "@/lib/types";
import { DotLine } from "./DotLine";
import { ScheduleBadge } from "./ScheduleBadge";
import { TimeAgo } from "./TimeAgo";

/**
 * 가게 화면 홈 탭 맨 위의 오늘 소식 머리말 (ADR-047, ADR-048). "오늘 영업 예정" 칸 위에 카드 없이 놓인다.
 * 오늘 알린 팻말(영업중 · 외출 중 · 재료 소진 … · 확인 전 제보)이 있으면 확성기와 큰 한 줄로 말하고, 그 아래에 상태 칩 · 시각 · 출처를 적는다.
 * 확인 전 제보는 출처 자리에 "방문 전 참고해 주세요"(같은 제보가 여럿이면 "제보 6건")를 적는다: 누가 봤다는 말인지는 머리말("…다는 제보가 있어요")과 칩("사장님 확인 전")이 한다.
 * 없으면 영업시간으로 계산한 상태를 칩으로만, "등록한 영업시간 기준"이라는 말과 함께 보여 준다: 계산한 상태는 크게 말하지 않는다 (ADR-007).
 * 상태를 여기서 다시 계산하지 않는다: 팻말은 current_sign, 영업 상태는 okc_schedule_status 가 정한 값이다
 */
export function StoreStatus({
  store,
  sameReports = 0,
}: {
  store: StoreSign;
  /** 머리말이 말하는 것과 같은 내용의 확인 전 제보 수 (lib/signs.ts 의 sameReportCount) */
  sameReports?: number;
}) {
  const headline = statusHeadline(store);
  if (headline === null) {
    return (
      <section aria-label="지금 영업 상태" className="flex px-1">
        <ScheduleBadge status={store.schedule_status} basis={store.schedule_basis} large />
      </section>
    );
  }

  const checking = store.sign === "checking";
  // 칩의 색: 그 팻말의 색. 주의 색 팻말(외출 · 재료 소진 … · 확인 전 제보)만 글자를 주황으로 (갈색으로 보이지 않게 — headChipStyle)
  const s = headChipStyle(store.sign);
  return (
    <section aria-labelledby="status-title" className="flex flex-col gap-2.5">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1.5 px-1">
        <Megaphone />
        <h2 id="status-title" className="font-display text-[23px] leading-[1.25] font-normal break-keep text-balance">
          {headline}
        </h2>
        {/* 확인 전 제보는 확정처럼 보이면 안 된다: 칩이 "사장님 확인 전"이라고 말한다. 언제 것인지(시각)는 늘 함께 적는다 */}
        <DotLine className="col-start-2 text-[15px] text-muted">
          <span className="inline-block rounded-full px-3 py-0.5 font-bold" style={{ background: s.bg, color: s.fg }}>
            {checking ? CHECKING_CHIP : signChip(store.sign, store.at_time)}
          </span>
          {/* 확인 전 제보: 칩 바로 뒤에 "방문 전 참고해 주세요" 또는 "제보 6건", 그 뒤에 가장 새 제보의 시각 */}
          {checking && checkingNote(sameReports)}
          {store.signed_at && <TimeAgo iso={store.signed_at} />}
          {/* 사장님 · 옥천신문이 알린 것: 시각 뒤에 출처를 굵게 */}
          {!checking && store.source && (store.source === "neighbor" ? sourceNote(store.source) : <b style={{ color: (SOURCE_STYLES[store.source] ?? SOURCE_STYLES.owner).fg }}>{sourceNote(store.source)}</b>)}
        </DotLine>
      </div>
      {store.memo && store.signed_at && (
        <p className="flex flex-col gap-0.5 rounded-2xl bg-memo px-3.5 py-2.5">
          <span className="text-[13px] text-muted">
            {store.source === "okcheon" ? "옥천신문 쪽지" : "사장님 쪽지"} · <TimeAgo iso={store.signed_at} />
          </span>
          <span className="font-display text-lg leading-snug">{store.memo}</span>
        </p>
      )}
    </section>
  );
}

/** 마을방송 확성기. 꾸밈이라 읽어 주지 않는다 */
function Megaphone() {
  return (
    <svg
      aria-hidden
      width="30"
      height="30"
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 -rotate-12 text-yellow-deep"
    >
      <path d="M4 10v4h3.5l6.5 4V6L7.5 10z" />
      <path d="M17.5 9.5a3.5 3.5 0 0 1 0 5" fill="none" />
      <path d="M6.5 14.5l1 4" fill="none" />
    </svg>
  );
}

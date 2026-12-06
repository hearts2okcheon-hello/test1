"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CarouselDots, useCarousel } from "@/components/Carousel";
import { DotLine } from "@/components/DotLine";
import { Osori } from "@/components/Osori";
import { ReportSheet } from "@/components/ReportSheet";
import { TimeAgo } from "@/components/TimeAgo";
import { useToast } from "@/components/Toast";
import { errorMessage } from "@/lib/errors";
import { REPORT_STYLES, reportPages } from "@/lib/signs";
import { createClient, ensureSession } from "@/lib/supabase/client";
import { revealFocused } from "@/lib/swipeDom";
import type { ReportKind, StoreDetail, StoreReport } from "@/lib/types";

const THANKS = "고마워요! 이웃들에게 알리고, 사장님께도 확인을 부탁했어요. 알림을 켜 두면 사장님 답도 바로 알려 드려요.";
const THANKS_LINE = "고마워요! 이웃들에게 알렸어요.";

// 제보 줄이 이 폭보다 넓을 때만 "나도 봤어요"를 글 오른쪽에 둔다. 좁으면 글 아래로 내려간다.
// 232px 은 "문 닫혀 있었어요"(Jua 18, 114px) + 사이 8px + "나도 봤어요 12"(110px)가 한 줄에 들어가는 폭이다 (휴대폰 폭 360px 부터)
const ROW_WIDE_TEXT = "@min-[232px]:basis-0";

/**
 * 가게 화면 홈 탭의 "오늘 이웃들의 제보" (ADR-047, ADR-048). 한 카드에 모아 새 제보부터 적는다: 왼쪽 위에 흐린 눈 오소리 한 마리,
 * 그 옆에 제보마다 시각(끝난 제보는 확인 결과도) · 무엇을 봤는지 · "나도 봤어요". 세 개가 넘으면 세 개씩 옆으로 넘겨 본다(아래 점).
 * 사장님께 확인을 부탁했다는 말은 맨 위 머리말의 "사장님 확인 전"이 한다
 */
export function StoreReports({ detail }: { detail: StoreDetail }) {
  const { reports } = detail;
  const router = useRouter();
  const { node, show } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const pages = reportPages(reports);
  const { scroller, current, onScroll, go } = useCarousel(pages.length);

  async function toggleAgree(r: StoreReport) {
    setBusyId(r.id);
    try {
      const supabase = createClient();
      await ensureSession(supabase);
      const { error } = await supabase.rpc("agree_report", { p_report_id: r.id, p_on: !r.agreed_by_me });
      if (error) throw error;
      router.refresh();
    } catch (e) {
      show(errorMessage(e), "think");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <section aria-labelledby="reports-title" className="flex flex-col gap-2.5">
        <div className="flex items-baseline gap-2">
          <h2 id="reports-title" className="flex-1 font-display text-[19px] font-normal">
            오늘 이웃들의 제보
          </h2>
          {/* 순서를 고르는 버튼이 아니다: 새 제보가 위라는 것만 알려 준다 */}
          {reports.length > 1 && <span className="text-[15px] text-muted">최신순</span>}
        </div>
        {reports.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-[18px] border-2 border-dashed border-line px-3.5 py-2.5 text-sm text-muted">
            <Osori mood="think" size={40} />
            오늘은 아직 제보가 없어요
          </div>
        ) : (
          <div className="flex flex-col gap-1 rounded-[22px] bg-card px-3.5 py-3.5">
            <div className="flex items-start gap-2.5">
              <Osori mood="squint" size={44} />
              {/* 세 개씩 한 쪽. 쪽 안쪽의 6px 은 "나도 봤어요"의 초점 테두리가 잘리지 않게 둔 자리이고, 바깥에서 그만큼 당겨 자리를 맞춘다 */}
              <div ref={scroller} onScroll={onScroll} onFocus={revealFocused} className="ok-scroll-x -m-1.5 flex min-w-0 flex-1 snap-x snap-mandatory overflow-x-auto">
                {pages.map((page, i) => (
                  <ul key={i} aria-label={pages.length > 1 ? `${pages.length}쪽 가운데 ${i + 1}쪽` : undefined} className="flex w-full shrink-0 snap-center flex-col gap-3 p-1.5">
                    {page.map((r) => (
                      <ReportRow key={r.id} r={r} busy={busyId === r.id} onAgree={() => toggleAgree(r)} />
                    ))}
                  </ul>
                ))}
              </div>
            </div>
            <CarouselDots count={pages.length} current={current} onGo={go} />
          </div>
        )}
      </section>
      {node}
    </>
  );
}

/**
 * 제보 한 줄: 위에 시각(끝난 제보는 확인 결과도), 그 아래에 무엇을 봤는지. 아직 확인 전인 제보에는 오른쪽에 "나도 봤어요".
 * 줄이 좁으면 "나도 봤어요"가 글 아래로 내려간다
 */
function ReportRow({ r, busy, onAgree }: { r: StoreReport; busy: boolean; onAgree: () => void }) {
  const waiting = r.status === "pending";
  const outcome = reportOutcome(r);
  return (
    <li className="@container">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <div className={`flex min-w-0 flex-1 basis-full flex-col ${ROW_WIDE_TEXT}`}>
          <DotLine className="text-sm leading-normal text-muted">
            <TimeAgo iso={r.created_at} />
            {outcome}
          </DotLine>
          {/* 끝난 제보(맞다고 · 아니라고 · 시간이 지남)는 흐리게 적는다 */}
          <span className={`font-display text-lg leading-snug break-keep ${waiting ? "" : "text-muted"}`}>{REPORT_STYLES[r.kind]?.label ?? "이웃 제보"}</span>
        </div>
        {waiting &&
          (r.is_mine ? (
            <span className="shrink-0 text-[13px] text-muted">내가 알린 제보예요</span>
          ) : (
            <button
              type="button"
              aria-pressed={r.agreed_by_me}
              disabled={busy}
              onClick={onAgree}
              className={`min-h-10 shrink-0 rounded-full border-2 px-2.5 text-sm font-bold whitespace-nowrap ${r.agreed_by_me ? "border-sage-deep bg-sage-soft" : "border-line-strong bg-white"}`}
            >
              나도 봤어요 {r.agree_count}
            </button>
          ))}
      </div>
    </li>
  );
}

/**
 * 가게 화면 아래에 붙어 있는 "지나가다 봤어요, 알려주기" (어느 탭에서나 보인다).
 * 누르면 제보 창이 뜨고, 마을방송에서 제보하고 넘어온 경우(reported)에는 한 번 인사한다
 */
export function StoreReportBar({ storeId, storeName, reported }: { storeId: string; storeName: string; reported?: string }) {
  const router = useRouter();
  const { node, show } = useToast();
  const [sheet, setSheet] = useState(false);
  const greeted = useRef(false);

  // 마을방송에서 제보하고 넘어온 경우 한 번만 인사
  useEffect(() => {
    if (!reported || greeted.current) return;
    greeted.current = true;
    show(reported === "seen_long_line" ? THANKS_LINE : THANKS, "together");
    router.replace(`/stores/${storeId}`, { scroll: false });
  }, [reported, router, show, storeId]);

  function onReported(_storeId: string, kind: ReportKind) {
    setSheet(false);
    show(kind === "seen_long_line" ? THANKS_LINE : THANKS, "together");
    router.refresh();
  }

  return (
    <>
      <div className="sticky bottom-0 z-20 -mx-5 mt-auto bg-paper px-5 pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => setSheet(true)}
          className="min-h-14 w-full rounded-[22px] border-2 border-sage-deep bg-sage font-display text-lg text-white"
        >
          지나가다 봤어요, 알려주기
        </button>
      </div>

      {sheet && <ReportSheet stores={[{ store_id: storeId, name: storeName }]} initialStoreId={storeId} onClose={() => setSheet(false)} onDone={onReported} />}
      {node}
    </>
  );
}

/** 시각 뒤에 적는 확인 결과. 아직 확인 전인 제보에는 없다(시각만 적는다). 글자 크기는 그 줄을 따른다 */
function reportOutcome(r: StoreReport) {
  const who = r.resolved_source === "okcheon" ? "옥천신문이" : "사장님이";
  if (r.status === "confirmed") return <span className="font-bold text-sage-deep">{who} 맞다고 했어요</span>;
  if (r.status === "rejected") return <span className="font-bold text-danger">{who} 아니라고 했어요</span>;
  if (r.status === "expired") return <span>시간이 지나 끝난 제보</span>;
  return null;
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DotLine } from "@/components/DotLine";
import { Osori } from "@/components/Osori";
import { ReportSheet } from "@/components/ReportSheet";
import { TimeAgo } from "@/components/TimeAgo";
import { useToast } from "@/components/Toast";
import { errorMessage } from "@/lib/errors";
import { REPORT_STYLES } from "@/lib/signs";
import { createClient, ensureSession } from "@/lib/supabase/client";
import type { ReportKind, StoreDetail, StoreReport } from "@/lib/types";

const THANKS = "고마워요! 이웃들에게 알리고, 사장님께도 확인을 부탁했어요. 알림을 켜 두면 사장님 답도 바로 알려 드려요.";
const THANKS_LINE = "고마워요! 이웃들에게 알렸어요.";

// 제보 줄의 글 칸이 이 폭보다 넓을 때만 "나도 봤어요"를 제목 옆(오른쪽 위)에 둔다. 좁으면 맨 아래 줄로 내려간다.
// 244px 은 "문 닫혀 있었어요"(120px) + 사이 8px + "나도 봤어요 12"(116px)가 한 줄에 들어가는 폭이다 (휴대폰 폭 375px 부터)
const ROW_WIDE_TITLE = "@min-[244px]:basis-0";
const ROW_WIDE_ACTION = "@min-[244px]:order-none";

/**
 * 가게 화면 홈 탭의 "오늘 이웃들의 제보" (ADR-047). 제보마다 한 줄: 흐린 눈 오소리 · 무엇을 봤는지 · 시각 · 출처 · 확인 결과, 그리고 "나도 봤어요".
 * 사장님께 확인을 부탁했다는 말은 맨 위 머리말의 "사장님 확인 전"과 이 줄의 "확인 중"이 한다
 */
export function StoreReports({ detail }: { detail: StoreDetail }) {
  const { reports } = detail;
  const router = useRouter();
  const { node, show } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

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
      <section className="flex flex-col gap-2.5">
        <h2 className="font-display text-[19px] font-normal">오늘 이웃들의 제보</h2>
        {reports.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-[18px] border-2 border-dashed border-line px-3.5 py-2.5 text-sm text-muted">
            <Osori mood="think" size={40} />
            오늘은 아직 제보가 없어요
          </div>
        ) : (
          reports.map((r) => (
            <div key={r.id} className={`flex items-center gap-2.5 rounded-[20px] border-2 border-line px-3.5 py-3 ${r.status === "pending" ? "bg-card" : "bg-card/60"}`}>
              <Osori mood="squint" size={48} />
              {/* 넓으면 "무엇을 봤는지 · 나도 봤어요"가 한 줄, 그 아래에 시각 · 출처. 좁으면 나도 봤어요가 맨 아래로 내려간다 */}
              <div className="@container min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <span className={`min-w-0 flex-1 basis-full font-display text-[19px] leading-snug break-keep ${ROW_WIDE_TITLE}`}>{REPORT_STYLES[r.kind].label}</span>
                  {r.status === "pending" &&
                    (r.is_mine ? (
                      <span className={`order-last text-[13px] text-muted ${ROW_WIDE_ACTION}`}>내가 알린 제보예요</span>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={r.agreed_by_me}
                        disabled={busyId === r.id}
                        onClick={() => toggleAgree(r)}
                        className={`order-last min-h-10 shrink-0 rounded-full border-2 px-3 text-sm font-bold whitespace-nowrap ${ROW_WIDE_ACTION} ${r.agreed_by_me ? "border-sage-deep bg-sage-soft" : "border-line-strong bg-white"}`}
                      >
                        나도 봤어요 {r.agree_count}
                      </button>
                    ))}
                  {/* 출처와 시각은 늘 함께 적는다. 확인 전 제보는 "확인 중"이라고만 말한다 */}
                  <DotLine className="basis-full text-sm leading-normal text-muted">
                    <TimeAgo iso={r.created_at} />
                    이웃 제보
                    <ReportOutcome r={r} />
                  </DotLine>
                </div>
              </div>
            </div>
          ))
        )}
      </section>
      {node}
    </>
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

/** 제보 줄 끝의 확인 결과. 글자 크기는 그 줄을 따른다 */
function ReportOutcome({ r }: { r: StoreReport }) {
  const who = r.resolved_source === "okcheon" ? "옥천신문이" : "사장님이";
  if (r.status === "confirmed") return <span className="font-bold text-[#4E6E44]">{who} 맞다고 했어요</span>;
  if (r.status === "rejected") return <span className="font-bold text-danger">{who} 아니라고 했어요</span>;
  if (r.status === "expired") return <span>시간이 지나 끝난 제보</span>;
  if (r.kind === "seen_long_line") return <span>1시간 동안 보여요</span>;
  return <span className="font-bold text-[#715212]">확인 중</span>;
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { nextHalfHour } from "@/lib/clock";
import { errorMessage } from "@/lib/errors";
import { MEMO_MAX, NOTICE_KINDS, PROXY_MEMO_CHIPS, QUICK_KINDS, SIGN_STYLES, TIMED_KINDS, TIME_QUESTIONS, clockWithRo } from "@/lib/signs";
import { createClient } from "@/lib/supabase/client";
import { seoulClock } from "@/lib/time";
import { noticeTap } from "@/lib/tour";
import type { NoticeKind, OwnerNotice } from "@/lib/types";
import { practiceDone, usePractice } from "./practice";
import { TimeWheel } from "./TimeWheel";
import { useToast } from "./Toast";

/**
 * 원탭 공지 (MVP ①). 누르면 바로 방송, 5분 안에 되돌리기.
 * 켜진 버튼을 다시 누르면 그 알림을 취소한다: 알림이 지워지고 가게 상태는 앞의 것으로 돌아간다 (cancel_notice, ADR-038).
 * 사장님 화면과 옥천신문 대리 등록(proxy)이 같이 쓴다. 사장님 화면에는 여섯 가지(영업 중 · 오늘 휴무는 "오늘의 가게 상태"에서 고른다),
 * 대리 등록에는 여덟 가지와 쪽지 한 줄 더하기가 보인다.
 * 내 가게 체험(ADR-045) 중에는 아무것도 방송하거나 취소하지 않는다: 외출 중은 시간 고르기만 열고, 알리기는 연습 성공만 알린다
 */
export function NoticeButtons({ storeId, current, proxy = false }: { storeId: string; current: OwnerNotice | null; proxy?: boolean }) {
  const router = useRouter();
  const { node, show } = useToast();
  const [busy, setBusy] = useState(false);
  const [askTime, setAskTime] = useState<NoticeKind | null>(null);
  const [memo, setMemo] = useState("");
  const [time, setTime] = useState(() => nextHalfHour(seoulClock()));
  // 누르는 즉시 버튼을 켜고 끈다. 저장이 끝나 새 자료가 오면(지금 알림이 바뀌면) 그 자료를 따른다
  const [shown, setShown] = useState<{ kind: NoticeKind | null } | null>(null);
  useEffect(() => setShown(null), [current?.id]);
  const pressed = shown ? shown.kind : (current?.kind ?? null);
  const kinds = proxy ? NOTICE_KINDS : QUICK_KINDS;
  const practicing = usePractice("store") !== null && !proxy;
  // 연습이 끝나면 연습으로 연 시간 고르기를 닫는다
  const wasPracticing = useRef(false);
  useEffect(() => {
    if (wasPracticing.current && !practicing) setAskTime(null);
    wasPracticing.current = practicing;
  }, [practicing]);

  function tap(kind: NoticeKind, on: boolean) {
    const act = noticeTap({ practicing, kind, on });
    if (act === "practice-open") {
      setTime("15:00");
      setAskTime(kind);
    } else if (act === "cancel" && current) cancel(current);
    else if (act === "post") post(kind);
  }

  async function post(kind: NoticeKind, atTime: string | null = null) {
    setBusy(true);
    setShown({ kind });
    try {
      const supabase = createClient();
      const { data: id, error } = await supabase.rpc("post_notice", { p_store_id: storeId, p_kind: kind, p_at_time: atTime });
      if (error) throw error;
      setAskTime(TIMED_KINDS.includes(kind) && !atTime ? kind : null);
      show(
        proxy ? "대신 방송했어요. 출처는 옥천신문 확인으로 보여요." : "마을방송 했어요! 가게 팻말도 바꿔 걸었어요.",
        "proud",
        { label: "되돌리기", onClick: () => undo(id as string) },
        6000,
      );
      router.refresh();
    } catch (e) {
      setShown(null);
      show(errorMessage(e), "think");
    } finally {
      setBusy(false);
    }
  }

  /** 켜진 버튼을 다시 눌렀을 때: 그 알림을 지우고 앞의 상태로 돌아간다 */
  async function cancel(notice: OwnerNotice) {
    setBusy(true);
    setShown({ kind: null });
    setAskTime(null);
    try {
      const { error } = await createClient().rpc("cancel_notice", { p_notice_id: notice.id });
      if (error) throw error;
      show("알림을 취소했어요. 가게 상태가 앞의 것으로 돌아갔어요.", "smile");
      router.refresh();
    } catch (e) {
      setShown(null);
      show(errorMessage(e), "think");
    } finally {
      setBusy(false);
    }
  }

  async function undo(id: string) {
    const { error } = await createClient().rpc("undo_notice", { p_notice_id: id });
    if (error) show(errorMessage(error), "think");
    else {
      setAskTime(null);
      show("되돌렸어요.", "smile");
    }
    router.refresh();
  }

  async function attachMemo(text: string) {
    if (!current) return;
    const value = text.trim().slice(0, MEMO_MAX);
    if (!value) return;
    setBusy(true);
    try {
      const { error } = await createClient().rpc("set_notice_memo", { p_notice_id: current.id, p_memo: value });
      if (error) throw error;
      setMemo("");
      show("쪽지를 가게 팻말에 붙였어요!", "together");
      router.refresh();
    } catch (e) {
      show(errorMessage(e), "think");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="flex flex-col gap-2.5">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-display text-[22px] font-normal">오늘 소식, 누르면 바로 방송돼요</h2>
          <span className="text-base leading-snug break-keep text-muted">하나만 누르세요. 다시 누르면 취소돼요.</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {kinds.map((k) => {
            const s = SIGN_STYLES[k];
            const on = pressed === k;
            return (
              <button
                key={k}
                type="button"
                data-tour={`notice-${k}`}
                disabled={busy}
                aria-pressed={on}
                onClick={() => tap(k, on && current?.kind === k)}
                className="flex min-h-[68px] items-center gap-2.5 rounded-[20px] border-2 px-3.5 text-left transition-colors duration-100"
                style={{ background: on ? s.bg : "#FFFDF8", borderColor: on ? s.fg : "#E8DCC8", color: on ? s.fg : undefined }}
              >
                {/* 켜진 버튼은 색만이 아니라 체크 표시로도 알린다. 꺼진 버튼의 동그라미와 같은 자리라 글자가 밀리지 않는다 */}
                <span aria-hidden className="flex size-[18px] shrink-0 items-center justify-center rounded-full" style={on ? { background: s.fg } : undefined}>
                  {on ? (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFDF8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  ) : (
                    <span className="size-3.5 rounded-full" style={{ background: s.dot }} />
                  )}
                </span>
                <span className="text-lg leading-tight font-bold break-keep">{s.button}</span>
              </button>
            );
          })}
        </div>
      </section>

      {askTime && (
        <section className="flex flex-col gap-2 rounded-[22px] border-2 border-yellow-line bg-cream px-4 py-3.5">
          <span className="font-display text-lg">
            {TIME_QUESTIONS[askTime] ?? "몇 시인가요?"}{" "}
            <span className="font-sans text-[13px] text-muted">(몰라도 괜찮아요)</span>
          </span>
          <div data-tour="notice-time">
            <TimeWheel value={time} onChange={setTime} label="시간 고르기" />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              data-tour="notice-send"
              disabled={busy}
              onClick={() => (practicing ? practiceDone() : post(askTime, time))}
              className="min-h-16 flex-1 rounded-[22px] border-2 border-sage-deep bg-sage font-display text-xl text-white disabled:opacity-60"
            >
              {clockWithRo(time)} 알리기
            </button>
            <button type="button" onClick={() => setAskTime(null)} className="min-h-16 shrink-0 rounded-[22px] border-2 border-line bg-card px-4 text-lg font-bold">
              몰라요
            </button>
          </div>
        </section>
      )}

      {/* 쪽지 한 줄 더하기는 옥천신문이 대신 올릴 때만 둔다. 사장님 화면(내 가게)에는 없다 (ADR-025) */}
      {proxy && (
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-[19px] font-normal">
          쪽지 한 줄 더하기 <span className="font-sans text-[13px] text-muted">(선택)</span>
        </h2>
        {current ? (
          <>
            <div className="flex flex-wrap gap-2">
              {PROXY_MEMO_CHIPS.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={busy}
                  onClick={() => attachMemo(c)}
                  className="min-h-11 rounded-[22px] border-2 border-line bg-card px-3.5 text-sm font-bold"
                >
                  {c}
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                attachMemo(memo);
              }}
            >
              <label className="sr-only" htmlFor={`memo-${storeId}`}>
                쪽지
              </label>
              <input
                id={`memo-${storeId}`}
                value={memo}
                maxLength={MEMO_MAX}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="직접 쓰기 (40자까지)"
                className="min-h-12 min-w-0 flex-1 rounded-2xl border-2 border-line bg-white px-3 text-base"
              />
              <button type="submit" disabled={busy || !memo.trim()} className="min-h-12 shrink-0 rounded-2xl border-2 border-yellow-deep bg-yellow px-4 font-bold disabled:opacity-50">
                붙이기
              </button>
            </form>
            {current.memo && <p className="text-sm text-muted">지금 붙은 쪽지: &ldquo;{current.memo}&rdquo;</p>}
          </>
        ) : (
          <p className="text-sm text-muted">먼저 위에서 오늘 소식을 하나 골라 주세요.</p>
        )}
      </section>
      )}
      {node}
    </>
  );
}

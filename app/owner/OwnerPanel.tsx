"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AppAlertCard } from "@/components/AppAlertCard";
import { NoticeButtons } from "@/components/NoticeButtons";
import { PostKindTag } from "@/components/PostParts";
import { PostListCard } from "@/components/PostListCard";
import { TimeAgo } from "@/components/TimeAgo";
import { useToast } from "@/components/Toast";
import { seoulToday } from "@/lib/calendar";
import { askDelete } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { ownerStatus } from "@/lib/ownerStatus";
import { dayLine, lastPlanDay, specialDays } from "@/lib/plans";
import { noticesFirst, postEditHref } from "@/lib/posts";
import { SIGN_STYLES, signTitle } from "@/lib/signs";
import { createClient } from "@/lib/supabase/client";
import type { DayPlan, OwnerHome, StorePost, TempClosure } from "@/lib/types";

type Home = Extract<OwnerHome, { state: "owner" }>;

/**
 * 내 가게 (ADR-025). 위에서부터: 오늘의 가게 상태 → 오늘 소식(누르면 바로 방송) → 다가오는 일정 → 내가 올린 소식 → 휴대폰 알림 받기.
 * 오늘의 가게 상태는 평소에는 등록한 영업시간대로 자동으로 바뀐다. 평소와 다를 때만 영업 중 · 오늘 휴무를 누른다 (ADR-033).
 * 소식·공지 올리기 · 가게 캘린더 · 가게 정보 고치기로 가는 줄은 내 공간의 메뉴(components/MyMenu)에만 둔다
 */
export function OwnerPanel({ home, posts, closures, plans }: { home: Home; posts: StorePost[]; closures: TempClosure[]; plans: DayPlan[] }) {
  const { store, notice } = home;
  const router = useRouter();
  const { node, show } = useToast();
  const [busy, setBusy] = useState(false);
  // 영업 중 · 오늘 휴무는 누르는 즉시 화면을 바꾸고, 저장은 뒤에서 차례로 한다
  const [picked, setPicked] = useState<"open" | "closed_today" | null>(null);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => setPicked(null), [store.sign, store.signed_at]);
  const sign = picked ?? store.sign;
  // 오늘 알린 것이 없으면 등록한 영업시간으로 계산한 상태를 보여 준다. 여는 시간이 지났다고 묻지 않는다 (ADR-033)
  const status = ownerStatus(store, picked);
  const today = seoulToday();
  const todayPlan = dayLine(today, store.regular_hours, closures, plans);
  const upcoming = specialDays(today, lastPlanDay(today), store.regular_hours, closures, plans).filter((d) => d.day !== today).slice(0, 3);

  async function run(action: () => PromiseLike<{ error: unknown }>, done: string) {
    setBusy(true);
    try {
      const { error } = await action();
      if (error) throw error;
      show(done, "proud");
      router.refresh();
      return true;
    } catch (e) {
      show(errorMessage(e), "think");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function quick(kind: "open" | "closed_today") {
    if (sign === kind) return;
    setPicked(kind);
    show("마을방송 했어요!", "proud");
    saving.current = saving.current.then(async () => {
      const { error } = await createClient().rpc("post_notice", { p_store_id: store.store_id, p_kind: kind });
      if (error) {
        setPicked(null);
        show(errorMessage(error), "think");
      }
      router.refresh();
    });
  }

  async function deletePost(p: StorePost) {
    if (!(await askDelete({ detail: "이 소식이 사라져요." }))) return;
    run(() => createClient().rpc("delete_store_post", { p_post_id: p.id }), "소식을 지웠어요.");
  }

  return (
    <>
      <header className="flex items-center gap-2.5">
        <Link href="/owner" aria-label="내 공간으로 돌아가기" className="flex size-[46px] shrink-0 items-center justify-center rounded-full border-2 border-line bg-card">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-base text-muted">내 가게</span>
          <h1 className="truncate font-display text-2xl leading-tight font-normal">{store.name}</h1>
        </div>
        <Link href={`/stores/${store.store_id}`} className="flex min-h-12 shrink-0 items-center rounded-2xl border-2 border-line bg-card px-3 text-base font-bold">
          손님 화면 보기
        </Link>
      </header>

      {/* 오늘의 가게 상태: 한눈에 보고 바로 고른다 */}
      <section aria-labelledby="status-title" className="flex flex-col gap-3 rounded-[22px] border-2 border-line bg-card px-4 py-4">
        {/* 상태 글자가 길면("영업시간 정보 없음") 제목을 쪼개지 않고 상태를 아랫줄로 내린다 */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <h2 id="status-title" className="flex-1 font-display text-[23px] font-normal whitespace-nowrap">오늘의 가게 상태</h2>
          <span className="shrink-0 rounded-full px-3 py-1 text-base font-bold" style={{ background: status.bg, color: status.fg }}>
            {status.label}
          </span>
        </div>
        {status.hint && <p className="text-lg leading-snug break-keep text-muted">{status.hint}</p>}
        <div role="group" aria-label="오늘 영업 상태 고르기" className="grid grid-cols-2 gap-1.5 rounded-[20px] bg-sand p-1.5">
          <StatusButton kind="open" label="영업 중" on={status.on === "open"} onClick={() => quick("open")} />
          <StatusButton kind="closed_today" label="오늘 휴무" on={status.on === "closed_today"} onClick={() => quick("closed_today")} />
        </div>
        {!status.auto && sign !== "open" && sign !== "closed_today" && (
          <p className="text-base text-muted">지금 손님에게 보이는 팻말: <b className="text-ink">{signTitle(sign, store.at_time)}</b></p>
        )}
        {todayPlan.tone === "plan" && <p className="text-base font-bold text-blue">오늘 일정: {todayPlan.text}</p>}
      </section>

      {/* 오늘 소식, 누르면 바로 방송돼요 (쪽지 한 줄은 두지 않는다) */}
      <NoticeButtons storeId={store.store_id} current={notice} />

      {upcoming.length > 0 && (
        <section className="flex flex-col gap-1.5 rounded-[20px] border-2 border-line bg-card px-3.5 py-3">
          <h2 className="font-display text-[20px] font-normal">다가오는 일정</h2>
          {upcoming.map((d) => (
            <p key={d.day} className={`text-lg font-bold ${d.tone === "closed" ? "text-red" : "text-blue"}`}>
              {d.label} {d.text}
            </p>
          ))}
          <Link href="/owner/calendar" className="mt-1 flex min-h-12 items-center justify-center rounded-2xl border-2 border-line bg-white text-base font-bold">
            캘린더에서 보고 고치기
          </Link>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-[22px] font-normal">내가 올린 소식</h2>
        {posts.length === 0 ? (
          <p className="rounded-[18px] border-2 border-dashed border-line px-3.5 py-3 text-base text-muted">아직 올린 소식이 없어요.</p>
        ) : (
          // 한 카드 안에 목록으로: 공지가 먼저, 그 아래 소식. 글 사이는 얇은 선으로만 나눈다 (ADR-036)
          <PostListCard
            posts={noticesFirst(posts)}
            label="내가 올린 소식"
            moreLabel="소식 더 보기"
            moreClass="min-h-16 text-lg"
            renderRow={(p) => (
              <article className="flex flex-col gap-2 px-3.5 py-3">
                <span className="self-start">
                  <PostKindTag kind={p.kind} />
                </span>
                <div className="flex gap-2.5">
                  <p className="line-clamp-4 min-w-0 flex-1 text-lg leading-normal whitespace-pre-wrap">{p.body}</p>
                  {p.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image_url} alt="" loading="lazy" className="size-20 shrink-0 rounded-xl object-cover" />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm text-muted">
                    <TimeAgo iso={p.created_at} />
                    {p.updated_at ? " · 수정됨" : ""}
                  </span>
                  {/* 이 글만 고치는 따로 된 화면으로 간다 (ADR-025) */}
                  <Link href={postEditHref(store.store_id, p.id)} className="flex min-h-12 items-center rounded-2xl border-2 border-line bg-white px-3.5 text-base font-bold">
                    고치기
                  </Link>
                  <button type="button" disabled={busy} onClick={() => deletePost(p)} className="min-h-12 rounded-2xl border-2 border-line bg-white px-3.5 text-base font-bold text-danger">
                    지우기
                  </button>
                </div>
              </article>
            )}
          />
        )}
      </section>

      {/* 휴대폰 알림 받기는 맨 아래에 둔다 */}
      <AppAlertCard who="owner" />
      {node}
    </>
  );
}

/** 영업 중은 초록 동그라미, 오늘 휴무는 빨간 동그라미 */
function StatusButton({ kind, label, on, onClick }: { kind: "open" | "closed_today"; label: string; on: boolean; onClick: () => void }) {
  const s = SIGN_STYLES[kind];
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="flex min-h-[68px] items-center justify-center gap-2 rounded-2xl border-2 font-display text-[22px] transition-colors duration-100"
      style={on ? { background: s.bg, borderColor: s.border, color: s.fg } : { background: "transparent", borderColor: "transparent" }}
    >
      <span aria-hidden className="size-4 shrink-0 rounded-full" style={{ background: s.dot }} />
      {label}
    </button>
  );
}

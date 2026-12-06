"use client";

import { useState } from "react";
import { seoulToday } from "@/lib/calendar";
import { dayLine, nextDays, todayHours, weekdayName, type DayTone, type TodayChip, type TodayHours, type TodayNotice } from "@/lib/plans";
import type { DayPlan, RegularHours, TempClosure } from "@/lib/types";

const TONE_TEXT: Record<DayTone, string> = { closed: "font-bold text-red", plan: "font-bold text-blue", normal: "" };

/** 크게 적는 글자: 영업시간은 검정, 쉬는 날은 빨강, 영업시간을 모르면 작고 흐리게 */
const MAIN_TEXT: Record<TodayHours["kind"], string> = {
  hours: "text-[32px] leading-[1.15] font-bold tracking-tight tabular-nums",
  closed: "text-[32px] leading-[1.15] font-bold text-red",
  unknown: "text-xl font-bold text-muted",
};

/** 오늘만의 일정 칩: 일정 · 오늘 알린 시간은 파랑, 휴무는 빨강 (달력 글자색과 같다 — ADR-014) */
const CHIP: Record<TodayChip["tone"], string> = { plan: "bg-blue-soft text-blue", closed: "bg-coral-soft text-red" };

/**
 * 오늘 영업 예정 (ADR-047): 캘린더 일정과 오늘 알린 팻말(notice)을 적용한 오늘의 시간을 크게 적고, 무엇이 달라졌는지는 칩으로, 평소 시간은 그 아래에 적는다.
 * "요일별 영업시간 보기"를 누르면 내일부터 1주일 뒤까지 편다. 한 달 일정은 가게 이름 옆 달력 버튼에서 본다.
 * 여기 시간은 "등록한 일정 · 오늘 알린 시간"일 뿐이다. 지금 영업 중인지는 위의 머리말 · 배지(DB 계산)가 말한다
 */
export function HoursPanel({
  hours,
  closures,
  plans,
  notice = null,
}: {
  hours: RegularHours | null;
  closures: TempClosure[];
  plans: DayPlan[];
  /** 오늘 알린 팻말 (DB current_sign 이 고른 값). 사장님 · 옥천신문이 알린 시간만 반영하고, 확인 전 제보는 쓰지 않는다 */
  notice?: TodayNotice | null;
}) {
  const [open, setOpen] = useState(false);
  const today = seoulToday();

  const t = todayHours(today, hours, closures, plans, notice);
  // 오늘 다음 날부터 1주일 뒤 같은 요일까지
  const week = nextDays(today, 8).slice(1).map((d) => dayLine(d, hours, closures, plans));

  return (
    <section aria-labelledby="hours-title" className="flex flex-col rounded-[22px] border-2 border-line bg-card">
      <div className="flex flex-col gap-2 px-4 pt-4 pb-3.5">
        <div className="flex items-baseline gap-2">
          <h2 id="hours-title" className="flex-1 font-display text-[19px] font-normal">오늘 영업 예정</h2>
          <span className="text-[15px] text-muted">{weekdayName(today)}</span>
        </div>
        <p className={`flex flex-wrap gap-x-3 ${MAIN_TEXT[t.kind]}`}>
          {t.main.map((m, i) => (
            <span key={`${i}-${m}`} className="whitespace-nowrap">
              {m}
            </span>
          ))}
        </p>
        {t.chips.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            {t.chips.map((c, i) => (
              <span key={`${i}-${c.text}`} className={`rounded-full px-3 py-1 text-[15px] font-bold ${CHIP[c.tone]}`}>
                {c.text}
              </span>
            ))}
            {t.by && <span className="text-[15px] text-muted">{t.by}</span>}
          </p>
        )}
        {t.hint && <p className="text-[15px] text-muted">{t.hint}</p>}
        {t.note && <p className="text-[15px] break-words text-muted">{t.note}</p>}
        {t.regular && (
          <p className="text-[15px] text-muted">
            <KeepRanges text={t.regular} />
          </p>
        )}
      </div>

      <button
        type="button"
        aria-expanded={open}
        aria-controls="hours-more"
        onClick={() => setOpen((v) => !v)}
        className={`flex min-h-12 items-center gap-2 border-t-2 border-line px-4 text-left text-base font-bold ${open ? "" : "rounded-b-[20px]"}`}
      >
        <span className="flex-1">{open ? "요일별 영업시간 접기" : "요일별 영업시간 보기"}</span>
        <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ul id="hours-more" className="flex flex-col gap-1.5 px-4 pb-4">
          {week.map((d) => (
            <DayRow key={d.day} label={d.label} text={d.text} tone={d.tone} note={d.note} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** "10:00–14:00" · "10:00 - 14:00" 같은 시간대가 줄 끝에서 둘로 갈리지 않게 한다 (줄표 앞뒤에서 줄이 바뀌는 것을 막는다) */
function KeepRanges({ text }: { text: string }) {
  return (
    <>
      {text.split(/([0-9]{1,2}:[0-9]{2}(?:–| - )[0-9]{1,2}:[0-9]{2})/).map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

function DayRow({ label, text, tone, note }: { label: string; text: string; tone: DayTone; note: string | null }) {
  return (
    <li className={`flex flex-col text-base ${TONE_TEXT[tone]}`}>
      <span className="flex gap-2">
        <span className="w-[86px] shrink-0">{label}</span>
        <span className="min-w-0 flex-1">
          <KeepRanges text={text} />
        </span>
      </span>
      {note && <span className="pl-[94px] text-sm font-normal text-muted">{note}</span>}
    </li>
  );
}

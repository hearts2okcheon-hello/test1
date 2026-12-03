import { scheduleBasisLabel, scheduleStyle } from "@/lib/signs";
import type { ScheduleStatus } from "@/lib/types";

/** 공지 팻말(SignChip)과 같은 모양·색. 색만으로 구분하지 않는다 */
export function ScheduleBadge({ status, basis, large = false }: { status: ScheduleStatus; basis?: "notice" | "hours"; large?: boolean }) {
  const s = scheduleStyle(status);
  const basisLabel = scheduleBasisLabel(status, basis);
  return (
    <span className={`inline-flex shrink-0 flex-wrap items-center gap-1.5 ${large ? "" : "whitespace-nowrap"}`}>
      <span className={`ok-sign ${large ? "text-lg" : ""}`} style={{ background: s.bg, color: s.fg, borderColor: s.border }}>
        <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: s.dot }} />
        {s.label}
      </span>
      {basisLabel && <span className="text-[13px] text-muted">{basisLabel}</span>}
    </span>
  );
}

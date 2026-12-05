import { usertestNotice } from "@/lib/usertest";

/**
 * 사용자 테스트 사이트에서만 보이는 한 줄 안내 (ADR-046). 운영 사이트에서는 아무것도 그리지 않는다.
 * 새 모양을 만들지 않고 소통광장 "우리동네 소식"의 안내 줄(동그라미 i + 작은 글)과 같은 모양을 쓴다.
 * 서버에서만 그린다: 문구가 운영 사이트의 화면 코드에 실려 나가지 않는다
 */
export function UsertestNotice({ notice = usertestNotice() }: { notice?: string | null }) {
  if (!notice) return null;
  return (
    <p role="note" className="flex items-start gap-1.5 text-[13px] leading-[19px] text-sand-ink">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mt-0.5 shrink-0">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5.5" />
        <path d="M12 7.6v.1" />
      </svg>
      <span className="min-w-0 break-keep">{notice}</span>
    </p>
  );
}

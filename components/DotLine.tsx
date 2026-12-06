import { Children, type ReactNode } from "react";

/**
 * 가운뎃점으로 이어 적는 한 줄: "35분 전 · 이웃 제보 · 확인 중".
 * 좁아서 줄이 바뀌면 새 줄 맨 앞의 가운뎃점은 보이지 않는다: 칸마다 앞에 점을 달고, 줄 전체를 왼쪽으로 12px 내어 쓴 뒤 그만큼을 바깥에서 잘라 낸다.
 * 빈 값(null · false)인 칸은 건너뛴다
 */
export function DotLine({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <p className={`overflow-hidden ${className}`}>
      <span className="-ml-3 flex flex-wrap items-center gap-y-1">
        {Children.toArray(children).map((c, i) => (
          <span key={i} className="relative pl-3 before:absolute before:left-0 before:w-3 before:text-center before:content-['·']">
            {c}
          </span>
        ))}
      </span>
    </p>
  );
}

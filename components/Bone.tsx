/**
 * 화면 뼈대의 조각 (ADR-031). 화면을 받아 오는 동안 글·그림·버튼이 놓일 자리에 둔다.
 * 색과 움직임은 globals.css 의 .ok-bone, 크기와 모서리는 className 으로 준다
 */
export function Bone({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`ok-bone block ${className}`} />;
}

/** 글 한 줄 자리: 실제 글의 줄 높이(line)만큼 자리를 차지하고, 그 안에 글자 높이의 조각(className)이 놓인다 */
export function Line({ line, className }: { line: string; className: string }) {
  return (
    <span aria-hidden className={`flex items-center ${line}`}>
      <Bone className={className} />
    </span>
  );
}

/**
 * 알림 켜기 · 끄기 카드 자리 (components/AlertList 의 PushSwitchCard 와 같은 크기).
 * 알림 화면의 뼈대에 쓰고, 알림 화면도 이 기기의 알림 상태를 알아내는 동안 이것을 놓아 둔다:
 * 카드가 늦게 끼어들며 아래 목록이 밀리지 않는다
 */
export function PushCardBone() {
  return (
    <div className="flex items-center gap-3 rounded-[22px] border-2 border-line bg-card px-3.5 py-2.5">
      <Bone className="size-11 shrink-0 rounded-full" />
      <div className="flex min-w-0 flex-1 flex-col">
        <Line line="h-[22px]" className="h-4 w-36 max-w-full" />
        <Line line="h-[18px]" className="h-3 w-full" />
        <Line line="h-[17px]" className="h-3 w-2/5" />
      </div>
      <Bone className="h-11 w-[58px] shrink-0 rounded-2xl" />
    </div>
  );
}

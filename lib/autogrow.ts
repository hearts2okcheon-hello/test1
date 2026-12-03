// 쓰는 만큼 늘어나는 글 칸의 높이 계산 (components/useAutoGrow 가 쓴다).
// 줄 수는 글자 수로 어림하지 않고, 실제 줄 높이 · 안쪽 여백 · 테두리로 센다 (ADR-040)

/** 글 칸이 가장 높아질 때의 높이(px): 줄 높이 × 줄 수 + 위아래 안쪽 여백 + 위아래 테두리 */
export function maxFieldHeight(lineHeight: number, paddingY: number, borderY: number, lines: number): number {
  return Math.round(lineHeight * lines + paddingY + borderY);
}

/**
 * 내용이 다 보이는 높이(content)와 한도(max, 없으면 null)로 칸의 높이를 정한다.
 * 한도를 넘으면 높이는 한도에서 멈추고 칸 안에서 스크롤한다. 내용이 줄면 높이도 따라 줄어든다
 */
export function fieldHeight(content: number, max: number | null): { height: number; scroll: boolean } {
  if (max !== null && content > max) return { height: max, scroll: true };
  return { height: content, scroll: false };
}

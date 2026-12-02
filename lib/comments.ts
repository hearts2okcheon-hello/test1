/**
 * 댓글과 그 아래 답글을 묶는다. 답글은 한 단계뿐이다 (답글에 답하면 같은 댓글 아래로 간다 — DB 가 그렇게 넣는다).
 * 받은 순서(쓴 순서)를 그대로 지킨다. 달린 댓글을 찾지 못한 답글은 잃지 않게 따로 놓는다
 */
export function commentThreads<T extends { id: string; parent_id: string | null }>(comments: T[]): { comment: T; replies: T[] }[] {
  const threads = new Map<string, { comment: T; replies: T[] }>();
  for (const c of comments) {
    if (c.parent_id === null) threads.set(c.id, { comment: c, replies: [] });
  }
  for (const c of comments) {
    if (c.parent_id === null) continue;
    const parent = threads.get(c.parent_id);
    if (parent) parent.replies.push(c);
    else threads.set(c.id, { comment: c, replies: [] });
  }
  // Map 은 넣은 순서를 지키지만, 부모를 못 찾은 답글은 뒤에 들어갔으므로 받은 순서로 다시 놓는다
  const order = new Map(comments.map((c, i) => [c.id, i]));
  return [...threads.values()].sort((a, b) => (order.get(a.comment.id) ?? 0) - (order.get(b.comment.id) ?? 0));
}

/** 댓글 목록에서 처음에 보여 주는 수 (가장 새 것부터 세어서. 답글은 세지 않는다) */
export const COMMENT_PAGE = 3;

/**
 * 댓글은 쓴 순서대로(새 댓글이 맨 아래, 입력칸 바로 위) 놓되, 처음에는 가장 새 것 몇 개만 보여 준다.
 * 더 있으면 목록 위의 "댓글 더 보기"로 앞의 댓글을 모두 펼친다. more 는 아직 가려진 댓글 수
 */
export function latestComments<T>(comments: T[], expanded: boolean, page: number = COMMENT_PAGE): { shown: T[]; more: number } {
  if (expanded || comments.length <= page) return { shown: comments, more: 0 };
  return { shown: comments.slice(comments.length - page), more: comments.length - page };
}

/** 답글을 접고 펴는 버튼에 적는 글 */
export function repliesLabel(count: number, open: boolean): string {
  return open ? "답글 숨기기" : `답글 ${count}개 보기`;
}

/**
 * 이 댓글의 답글이 펼쳐져 보이는가. 답글은 처음에 접혀 있고, 펼친 댓글(opened)과 지금 답글을 쓰고 있는 댓글(replyingTo)만 펼친다
 */
export function repliesOpen(threadId: string, opened: string[], replyingTo: string | null): boolean {
  return replyingTo === threadId || opened.includes(threadId);
}

"use client";

import { useState, type ReactNode } from "react";
import { POST_LIST_PAGE, firstPage } from "@/lib/posts";

/**
 * 글 여러 개를 한 카드 안에 목록으로 놓는다 (ADR-036).
 * 글마다 따로 둥근 테두리를 두지 않고 카드는 하나만, 글 사이는 얇은 선으로만 나눈다.
 * 처음에는 네 개까지 보여 주고, 더 있으면 카드 맨 아래에 "더 보기"를 둔다. 놓는 순서(공지 먼저)와 한 줄의 모양은 쓰는 쪽이 정한다
 */
export function PostListCard<T extends { id: string }>({
  posts,
  label,
  moreLabel,
  renderRow,
  moreClass = "min-h-12 text-base",
}: {
  posts: T[];
  /** 목록의 이름 (화면을 읽어 주는 기기용) */
  label: string;
  moreLabel: string;
  renderRow: (post: T) => ReactNode;
  /** "더 보기" 버튼의 크기 (사장님 화면에서는 더 크게) */
  moreClass?: string;
}) {
  const [all, setAll] = useState(false);
  const { shown, more } = firstPage(posts, all, POST_LIST_PAGE);

  return (
    <div className="overflow-hidden rounded-[22px] border-2 border-line bg-card">
      <ul aria-label={label} className="flex flex-col divide-y divide-line">
        {shown.map((p) => (
          <li key={p.id}>{renderRow(p)}</li>
        ))}
      </ul>
      {more > 0 && (
        <button type="button" onClick={() => setAll(true)} className={`w-full border-t border-line font-display active:!transform-none ${moreClass}`}>
          {moreLabel} <span className="font-sans text-sm text-muted">({more}개 남음)</span>
        </button>
      )}
    </div>
  );
}

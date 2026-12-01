import { ArticleLink } from "./ArticleLink";

/** 기사 사진 (정사각형). 사진이 없는 기사는 신문 그림을 대신 놓는다 */
function Thumb({ src }: { src: string | null }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="block size-[92px] rounded-2xl border border-line object-cover" />;
  }
  return (
    <span className="flex size-[92px] items-center justify-center rounded-2xl border border-line bg-sand text-sand-ink">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 5.5h13v13H6a2 2 0 0 1-2-2z" />
        <path d="M17 9h3v7.5a2 2 0 0 1-2 2" />
        <path d="M7.5 9.5h6" />
        <path d="M7.5 13h6" />
      </svg>
    </span>
  );
}

/**
 * 옥천신문 기사 카드 한 장 (ADR-023, ADR-034): 왼쪽에 정사각형 사진, 오른쪽에 글.
 * 맨 위에 "옥천신문"과 기사가 올라온 날, 제목은 두 줄까지, 줄거리는 한 줄까지. 카드를 누르면 옥천신문 원문이 열린다.
 * 아래에는 보관함 단추 하나: 누르면 내 보관함에 담기고(다시 누르면 빠진다), 옆 숫자는 이 기사를 담은 사람 수다.
 * 소통광장의 옥천신문 줄과 내 공간의 옥천신문 보관함이 함께 쓴다
 */
export function ArticleCard({
  articleId,
  title,
  summary,
  image,
  date,
  saved,
  count,
  onToggle,
}: {
  articleId: string;
  title: string;
  summary: string | null;
  image: string | null;
  /** 기사가 올라온 날 ("11월 28일"). 모르면 null */
  date: string | null;
  saved: boolean;
  count: number;
  onToggle: () => void;
}) {
  return (
    <li className="flex gap-3 rounded-[22px] border-2 border-line bg-card p-3">
      {/* 사진도 눌리지만, 같은 곳으로 가는 링크가 두 번 읽히지 않게 글 쪽 링크만 알린다 */}
      <ArticleLink articleId={articleId} tabIndex={-1} aria-hidden className="shrink-0 self-start">
        <Thumb src={image} />
      </ArticleLink>
      <div className="flex min-w-0 flex-1 flex-col">
        <ArticleLink articleId={articleId} className="flex flex-col gap-0.5">
          <span className="flex items-center justify-between gap-2 text-[12px] text-muted">
            <span className="font-bold text-sage-deep">옥천신문</span>
            {date && <span className="shrink-0">{date}</span>}
          </span>
          <span className="line-clamp-2 text-[16px] leading-[1.4] font-bold tracking-[-0.01em] break-keep">{title}</span>
          {summary && <span className="truncate text-[14px] leading-normal text-muted">{summary}</span>}
        </ArticleLink>
        <span className="mt-auto flex items-center text-[13px]">
          <button
            type="button"
            aria-pressed={saved}
            aria-label={`${saved ? "보관함에서 빼기" : "보관함에 담기"}. 지금 ${count}명이 담았어요`}
            onClick={onToggle}
            className={`-ml-2 flex min-h-11 items-center gap-1 px-2 font-bold active:scale-95 ${saved ? "text-sage-deep" : "text-muted"}`}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
              <path d="M6.5 4h11v16l-5.5-4-5.5 4z" />
            </svg>
            보관함 {count}
          </button>
        </span>
      </div>
    </li>
  );
}

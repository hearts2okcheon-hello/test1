import { postParts } from "@/lib/signs";
import type { StorePost } from "@/lib/types";
import { SourceLine } from "./SourceLine";

// 글 한 칸을 이루는 작은 조각들: 사장님 소식의 머리·종류 표시·본문, 동네 이야기와 옥천신문 기사의 공감 버튼·댓글 그림

/** 누가 언제 알렸는지를 글 맨 위에 둔다. 공지인지 소식인지도 함께 보여 준다 */
export function PostHead({ post }: { post: Pick<StorePost, "kind" | "source" | "created_at" | "updated_at"> }) {
  return (
    <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
      <PostKindTag kind={post.kind} />
      <span>
        <SourceLine source={post.source} at={post.created_at} />
        {post.updated_at ? " · 수정됨" : ""}
      </span>
    </span>
  );
}

/** 글의 종류 표시: 공지는 노랑, 소식은 연초록 (홈의 실시간 가게소식과 같은 색) */
export function PostKindTag({ kind }: { kind: StorePost["kind"] }) {
  return kind === "notice" ? (
    <span className="shrink-0 rounded-[10px] bg-yellow px-2 py-0.5 font-display text-[13px] whitespace-nowrap text-ink">공지</span>
  ) : (
    <span className="shrink-0 rounded-[10px] bg-sage-soft px-2 py-0.5 font-display text-[13px] whitespace-nowrap text-sage-deep">소식</span>
  );
}

/**
 * 가게 이름 옆 · 댓글 칸의 작은 그림 (ADR-037, ADR-040).
 * 가게(사장님이 쓴 글 · 댓글)는 가게 사진을 모서리 둥근 네모로, 사진이 없으면 가게 그림. 주민은 누구인지 드러나지 않는 사람 그림을 동그라미로.
 * round 면 가게도 동그라미로 그린다 (글 화면의 "가게 보기" 버튼).
 * 꾸밈이라 화면을 읽어 주는 기기에는 알리지 않는다 (이름은 옆에 글자로 있다)
 */
export function PlazaAvatar({ store = false, src = null, size = 28, round = false }: { store?: boolean; src?: string | null; size?: number; round?: boolean }) {
  const box = { width: size, height: size, borderRadius: store && !round ? Math.round(size * 0.34) : size };
  if (store && src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading="lazy" className="shrink-0 border border-line bg-sand object-cover" style={box} />;
  }
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center border border-line ${store ? "bg-yellow-soft text-olive" : "bg-sand text-sand-ink"}`} style={box}>
      <svg width={Math.round(size * 0.6)} height={Math.round(size * 0.6)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {store ? (
          <>
            <path d="M4 10l1.5-5h13L20 10" />
            <path d="M5 10v9h14v-9" />
            <path d="M4 10h16" />
            <path d="M10 19v-5h4v5" />
          </>
        ) : (
          <>
            <circle cx="12" cy="8.5" r="3.6" />
            <path d="M5 20c.9-3.7 3.7-5.6 7-5.6s6.1 1.9 7 5.6" />
          </>
        )}
      </svg>
    </span>
  );
}

/** 사장님이 쓴 글 · 댓글에 붙는 글자 표시. 가게 이름 왼쪽에는 가게 사진을 두고, 이 표시는 이름 뒤나 표지 아래에 둔다 (ADR-037) */
export function OwnerMark() {
  return <span className="shrink-0 text-[12px] font-bold whitespace-nowrap text-olive">사장님</span>;
}

/** 첫 줄은 제목처럼, 나머지는 본문 크기로. clamp 면 목록에서 세 줄까지만 (사진은 오른쪽에 작게) */
export function PostBody({ post, clamp = false }: { post: Pick<StorePost, "body" | "image_url">; clamp?: boolean }) {
  const { title, rest } = postParts(post.body);
  return (
    <span className="flex gap-3">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={`text-[17px] leading-snug font-bold break-words whitespace-pre-wrap ${clamp ? "line-clamp-2" : ""}`}>{title}</span>
        {rest && <span className={`text-[15px] leading-relaxed break-words whitespace-pre-wrap ${clamp ? "line-clamp-3" : ""}`}>{rest}</span>}
      </span>
      {post.image_url &&
        (clamp ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.image_url} alt="" loading="lazy" className="size-[88px] shrink-0 rounded-2xl object-cover" />
        ) : null)}
    </span>
  );
}

/**
 * 한 카드 안의 목록(components/PostListCard)에 놓는 글 한 줄: 종류 · 누가 언제, 그 아래 제목처럼 굵은 첫 줄과 흐린 본문 한 줄.
 * 사진이 있으면 오른쪽에 작게 둔다
 */
export function PostRow({ post }: { post: Pick<StorePost, "kind" | "source" | "created_at" | "updated_at" | "body" | "image_url"> }) {
  const { title, rest } = postParts(post.body);
  return (
    <span className="flex items-center gap-3">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <PostHead post={post} />
        <span className="line-clamp-2 text-[16px] leading-snug font-bold break-words">{title}</span>
        {rest && <span className="truncate text-[14px] leading-normal text-muted">{rest}</span>}
      </span>
      {post.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.image_url} alt="" loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
      )}
    </span>
  );
}

/**
 * 공감 단추: 하트 대신 엄지 그림, 글자 없이 그림과 수만 (ADR-035).
 * 눌렀으면 속을 채우고 색을 바꾼다. 화면을 읽어 주는 기기에는 "공감 N개"라고 알린다
 */
export function LikeButton({ on, count, onClick, small = false }: { on: boolean; count: number; onClick: () => void; /** 댓글에 붙는 작은 것 */ small?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${small ? "좋아요" : "공감"} ${count}개`}
      onClick={onClick}
      className={`flex min-h-11 min-w-11 items-center font-bold active:scale-95 ${small ? "justify-center gap-1 px-2 text-[13px]" : "gap-1.5 text-[15px]"} ${on ? "text-sage-deep" : small ? "text-muted" : ""}`}
    >
      <svg width={small ? 17 : 21} height={small ? 17 : 21} viewBox="0 0 24 24" aria-hidden fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        {/* 소매 */}
        <path d="M2.5 10.5H6V21H2.5z" />
        {/* 엄지를 든 손 */}
        <path d="M9.2 10.5l3.3-6.9a2.3 2.3 0 0 1 3.1 2V9.5h3.9a2 2 0 0 1 2 2.3l-1.2 7.5a2 2 0 0 1-2 1.7H9.2z" />
      </svg>
      {count}
    </button>
  );
}

export function CommentIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
      <path d="M4 5.5h16v11H10l-4.5 3.5V16.5H4z" />
    </svg>
  );
}

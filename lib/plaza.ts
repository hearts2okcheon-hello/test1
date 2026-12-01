// 소통광장 "우리동네 소식" (ADR-018, ADR-035).
// 줄은 옥천신문(최근 기사) · 동네 이야기 둘. 동네 이야기에는 주민 글과 사장님이 쓴 글(소식 · 공지)이 함께 나온다

import { postEditHref, postHref, storyEditHref, storyHref } from "./posts";
import { postParts } from "./signs";

export const PLAZA_TABS = [
  { id: "okinews", name: "옥천신문" },
  { id: "community", name: "동네 이야기" },
] as const;

export type PlazaTab = (typeof PLAZA_TABS)[number]["id"];

/** 없어진 줄(사장님 소식 · 이웃 제보)의 예전 주소. 동네 이야기로 연다 */
const OLD_TABS = ["owner", "neighbor"];

/** 주소의 ?tab= 값. 모르는 값이면 null (그때는 보던 줄이나 맨 앞 옥천신문을 연다) */
export function plazaTab(value: string | null | undefined): PlazaTab | null {
  if (value && OLD_TABS.includes(value)) return "community";
  return PLAZA_TABS.find((t) => t.id === value)?.id ?? null;
}

/** story 주민 글 · store 사장님 글(가게 소식 · 공지) */
export type PlazaKind = "story" | "store";

/**
 * 동네 이야기의 글 한 줄 (get_plaza_posts).
 * author_name 은 주민 글이면 늘 "익명"(닉네임은 글에 보이지 않는다, ADR-037), 사장님 글이면 가게 이름.
 * author_image 는 사장님 글의 가게 사진 (가게 프로필 사진, 없으면 가게 사진 첫 장, 그것도 없으면 null).
 * title 은 주민 글에만 있고 없을 수도 있다. store_id · post_kind · source 는 사장님 글에만 있다. 글쓴이 id 는 오지 않는다
 */
export type PlazaPost = {
  kind: PlazaKind;
  id: string;
  title: string | null;
  body: string;
  image_url: string | null;
  author_name: string;
  author_image: string | null;
  store_id: string | null;
  post_kind: "news" | "notice" | null;
  source: "owner" | "okcheon" | null;
  created_at: string;
  updated_at: string | null;
  is_mine: boolean;
  like_count: number;
  liked_by_me: boolean;
  comment_count: number;
};

/** 댓글 하나. role: writer 글쓴이 · owner 그 가게 사장님(이름은 가게 이름) · resident 그 밖의 사람(글마다 "익명1, 익명2 …"). 지운 댓글은 body 가 없다 */
export type PlazaComment = {
  id: string;
  parent_id: string | null;
  name: string;
  role: "writer" | "owner" | "resident";
  body: string | null;
  deleted: boolean;
  created_at: string;
  is_mine: boolean;
  like_count: number;
  liked_by_me: boolean;
};

/** 글 하나와 그 댓글 (get_plaza_post) */
export type PlazaPostDetail = PlazaPost & { comments: PlazaComment[] };

/** 동네 이야기 위의 작성자 고르기 */
export const AUTHOR_FILTERS = [
  { id: "all", name: "전체" },
  { id: "resident", name: "주민" },
  { id: "owner", name: "사장님" },
] as const;

export type AuthorFilter = (typeof AUTHOR_FILTERS)[number]["id"];

export function byAuthor<T extends { kind: PlazaKind }>(posts: T[], filter: AuthorFilter): T[] {
  if (filter === "all") return posts;
  return posts.filter((p) => (filter === "owner" ? p.kind === "store" : p.kind === "story"));
}

/**
 * 글의 제목과 내용. 제목을 따로 적은 글은 그대로, 제목이 없는 글(예전 글 · 사장님 글)은 첫 줄이 제목이고 나머지가 내용이다.
 * 목록과 글 화면이 모두 이 규칙으로 그린다 (제목은 굵게, 내용은 연하게)
 */
export function plazaText(post: { title: string | null; body: string }): { title: string; rest: string } {
  const title = post.title?.trim();
  return title ? { title, rest: post.body.trim() } : postParts(post.body);
}

type Target = { kind: PlazaKind; id: string; store_id: string | null };

/** 글을 누르면 갈 곳: 주민 글은 동네 이야기 글 화면, 사장님 글은 그 가게의 글 화면 */
export function plazaHref(post: Target): string {
  return post.kind === "store" && post.store_id ? postHref(post.store_id, post.id) : storyHref(post.id);
}

export function plazaEditHref(post: Target): string {
  return post.kind === "store" && post.store_id ? postEditHref(post.store_id, post.id) : storyEditHref(post.id);
}

/** 글의 표지 아래에 적는 글쓴이 표시: 주민 글은 "익명", 사장님 글은 "사장님" (가게 이름과 사진은 위에 따로 보인다) */
export function authorLabel(post: Pick<PlazaPost, "kind" | "author_name">): string {
  return post.kind === "store" ? "사장님" : post.author_name;
}

/**
 * 댓글에 보일 이름. 익명 번호("익명1")와 가게 이름은 받은 그대로,
 * 글쓴이가 자기 글에 단 댓글은 "익명(글쓴이)" (글에 보이는 이름 뒤에 글쓴이임을 붙인다)
 */
export function commentName(comment: Pick<PlazaComment, "role" | "name">, post: Pick<PlazaPost, "kind" | "author_name">): string {
  return comment.role === "writer" ? `${post.author_name}(글쓴이)` : comment.name;
}

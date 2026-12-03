// 소통광장 "우리동네 소식" (ADR-018, ADR-035, ADR-039, ADR-040).
// 줄은 옥천신문(최근 기사) · 동네이야기(주민 글) · 사장님 소식(사장님이 쓴 가게 소식 · 공지) 셋.
// 줄 이름은 "동네이야기"로 붙여 쓴다(팀이 정한 이름). 문장 속에서는 "동네 이야기"로 띄어 쓴다

import { postEditHref, postHref, storyEditHref, storyHref } from "./posts";
import { postParts } from "./signs";

/** guide 는 그 줄을 골랐을 때 줄 아래에 한 줄로 보이는 안내문구 */
export const PLAZA_TABS = [
  { id: "okinews", name: "옥천신문", guide: "옥천신문의 기사를 모아봤어요." },
  { id: "community", name: "동네이야기", guide: "이웃과 동네 이야기를 나눠보세요." },
  { id: "owner", name: "사장님 소식", guide: "사장님이 직접 전하는 가게 이야기를 확인해보세요." },
] as const;

export type PlazaTab = (typeof PLAZA_TABS)[number]["id"];

/** 고른 줄의 안내문구 (한 번에 하나만 보인다) */
export function plazaGuide(tab: PlazaTab): string {
  return PLAZA_TABS.find((t) => t.id === tab)?.guide ?? "";
}

/** 없어진 줄(이웃 제보)의 예전 주소. 동네 이야기로 연다 */
const OLD_TABS = ["neighbor"];

/** 주소의 ?tab= 값. 모르는 값이면 null (그때는 보던 줄이나 맨 앞 옥천신문을 연다) */
export function plazaTab(value: string | null | undefined): PlazaTab | null {
  if (value && OLD_TABS.includes(value)) return "community";
  return PLAZA_TABS.find((t) => t.id === value)?.id ?? null;
}

/** story 주민 글 · store 사장님 글(가게 소식 · 공지) */
export type PlazaKind = "story" | "store";

/** 그 줄에 나오는 글의 종류: 동네 이야기는 주민 글, 사장님 소식은 사장님 글. 옥천신문 줄은 기사라서 없다 */
export function plazaKindOf(tab: PlazaTab): PlazaKind | null {
  return tab === "community" ? "story" : tab === "owner" ? "store" : null;
}

/**
 * 동네 이야기 · 사장님 소식의 글 한 줄 (get_plaza_posts).
 * author_name 은 주민 글이면 "익명" 또는 글쓴이가 고른 닉네임(ADR-039), 사장님 글이면 가게 이름.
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

/**
 * 글의 제목과 내용. 목록과 글 화면이 모두 이 규칙으로 그린다 (제목은 굵게 먼저, 그다음 내용).
 * - 제목을 따로 적은 글은 그대로.
 * - 제목을 적지 않은 주민 글은 제목이 없다: 제목 자리를 비워 두지 않고 내용부터 보여 준다 (첫 줄을 제목으로 올리지 않는다).
 * - 사장님 글은 제목 칸 없이 "첫 줄이 제목"인 한 글로 저장하므로 첫 줄이 제목이고 나머지가 내용이다 (lib/posts 의 joinTitle)
 */
export function plazaText(post: { kind: PlazaKind; title: string | null; body: string }): { title: string; rest: string } {
  const title = post.title?.trim();
  if (title) return { title, rest: post.body.trim() };
  return post.kind === "store" ? postParts(post.body) : { title: "", rest: post.body.trim() };
}

type Target = { kind: PlazaKind; id: string; store_id: string | null };

/** 글을 누르면 갈 곳: 주민 글은 동네 이야기 글 화면, 사장님 글은 그 가게의 글 화면 */
export function plazaHref(post: Target): string {
  return post.kind === "store" && post.store_id ? postHref(post.store_id, post.id) : storyHref(post.id);
}

export function plazaEditHref(post: Target): string {
  return post.kind === "store" && post.store_id ? postEditHref(post.store_id, post.id) : storyEditHref(post.id);
}

/** 글 화면 맨 위에 적는 이름: 그 글이 나오는 줄의 이름과 같다 (주민 글은 동네이야기, 사장님 글은 사장님 소식) */
export function plazaTitle(post: Pick<PlazaPost, "kind">): string {
  return PLAZA_TABS.find((t) => plazaKindOf(t.id) === post.kind)?.name ?? "동네이야기";
}

/** 글 화면에 주소로 바로 들어왔을 때 "뒤로"가 가는 곳 (지운 뒤에도 여기로): 주민 글은 동네 이야기 줄, 사장님 글은 그 가게 */
export function plazaBackHref(post: Pick<PlazaPost, "kind" | "store_id">): string {
  return post.kind === "store" && post.store_id ? `/stores/${post.store_id}` : "/news?tab=community";
}

/**
 * 댓글 칸에 미리 적어 두는 글: 내 댓글이 어떤 이름으로 보일지 알려 준다.
 * 남의 글에는 익명(글마다 익명1, 익명2 …), 내가 쓴 주민 글에는 글쓴이, 내 가게의 글에는 사장님(가게 이름). 답글을 쓰는 동안에는 "답글 달기"
 */
export function commentPlaceholder(post: Pick<PlazaPost, "kind" | "is_mine">, replying = false): string {
  if (replying) return "답글 달기";
  if (!post.is_mine) return "익명으로 댓글 달기";
  return post.kind === "store" ? "사장님으로 댓글 달기" : "글쓴이로 댓글 달기";
}

/** 동네 이야기를 쓸 때 고르는 작성자 표시 (ADR-039) */
export type StoryAuthor = "anonymous" | "nickname";

/**
 * 동네 이야기 글쓰기의 작성자 표시 고르기: 익명으로 작성(기본값) · 개인 닉네임으로 작성.
 * name 은 그렇게 올렸을 때 글에 보일 이름이다. 닉네임이 없으면 닉네임으로는 쓸 수 없다 (그래도 보내면 DB 가 익명으로 올린다).
 * 가게 이름으로 쓰는 칸은 없다: 사장님이 가게 이름으로 쓰는 글은 "가게 소식·공지"로 따로 쓰고 사장님 소식 줄에 나온다
 */
export function storyAuthors(nickname: string | null | undefined): { id: StoryAuthor; label: string; name: string; disabled: boolean }[] {
  const nick = nickname?.trim() ?? "";
  return [
    { id: "anonymous", label: "익명으로 작성", name: "익명", disabled: false },
    { id: "nickname", label: "개인 닉네임으로 작성", name: nick || "내 정보에 닉네임을 적으면 고를 수 있어요", disabled: !nick },
  ];
}

/**
 * 글쓰기의 작성자 표시 아래에 늘 보여 주는 안내문 (ADR-040). 줄이거나 따로 펼치는 글로 숨기지 않는다:
 * 글이 어떤 이름으로 올라가는지 · 댓글은 글마다 익명 번호로 보인다는 것 · 문제가 있는 글은 옥천신문이 작성 계정을 확인할 수 있다는 것
 */
export function storyNotice(author: StoryAuthor, nickname: string | null | undefined): string {
  const nick = nickname?.trim();
  const first = author === "nickname" && nick ? `글은 내 닉네임(${nick})으로 올라가요. 댓글은` : "글은 익명으로 올라가요. 댓글도";
  return `${first} 글마다 익명1, 익명2 …로 보여요. 문제가 있는 글은 옥천신문이 작성 계정을 확인할 수 있어요.`;
}

/**
 * 댓글에 보일 이름. 익명 번호("익명1")와 가게 이름은 받은 그대로,
 * 글쓴이가 자기 글에 단 댓글은 "익명(글쓴이)" · 닉네임으로 쓴 글이면 "닉네임(글쓴이)" (글에 보이는 이름 뒤에 글쓴이임을 붙인다)
 */
export function commentName(comment: Pick<PlazaComment, "role" | "name">, post: Pick<PlazaPost, "kind" | "author_name">): string {
  return comment.role === "writer" ? `${post.author_name}(글쓴이)` : comment.name;
}

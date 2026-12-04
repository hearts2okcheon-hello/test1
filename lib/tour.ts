// 단계별 안내(코치마크, ADR-043 · ADR-044 · ADR-045): 화면을 어둡게 하고 한 곳만 밝게 남겨 말풍선으로 짚어 준다.
// 기본 안내(앱 설치 → 검색 → 소통광장 → 내 공간)는 설명만 하고,
// 동네이야기 · 내 가게 · 가게 캘린더 체험은 짚은 곳을 직접 눌러 보는 연습이다 (실제로 올리거나 저장하지 않는다).
// 안내마다 따로 기록한다(버전 · 상태 · 마지막 단계 · 시각). 완료하거나 건너뛴 안내는 같은 버전이면 다시 띄우지 않는다

/** 안내 기록을 두는 기기 저장소(localStorage) 열쇠 */
export const GUIDE_RECORDS_KEY = "ok-guides";
/** 예전(ADR-043 · ADR-044) 기록. 읽어서 끝낸 것으로 옮기기만 한다 */
export const LEGACY_BASIC_KEY = "ok-tour-done";
export const LEGACY_OWNER_KEY = "ok-owner-tour-done";

export type GuideId = "basic" | "story" | "store" | "calendar";
export type StepId =
  | "install" | "search" | "plaza" | "my" | "login"
  | "pen" | "body" | "author" | "post"
  | "out" | "time" | "send"
  | "menu" | "period" | "kind" | "save";

export type TourPage = "/" | "/owner" | "/news" | "/write/story" | "/owner/store" | "/owner/calendar";

export type TourStep = {
  id: StepId;
  /** 이 단계를 보여 주는 화면 */
  page: TourPage;
  title: string;
  body: string;
  /** 설명 아래 작은 글 (연습 안내 · 예시) */
  note?: string;
  /** 짚어 줄 곳(data-tour 값). 앞의 것이 화면에 보이면 그것만 짚는다 (하위 동작으로 강조를 옮길 때) */
  targets: string[];
  /** 짚은 곳을 직접 누르고 쓸 수 있다 (아니면 설명만 하고 화면 전체를 막는다) */
  interactive?: boolean;
  /** 이 자리를 누르면 다음 단계로 넘어간다 (입력 칸은 넣지 않는다: 눌렀다고 넘어가면 안 된다) */
  advanceOn?: string[];
  /** 말풍선의 "다음"이 짚은 곳을 대신 눌러 준다 (누르면 화면이 열리는 단계) */
  clickOnNext?: boolean;
  /** 앞 단계의 하위 안내라 같은 번호를 쓴다 */
  sub?: boolean;
};

export type Guide = {
  id: GuideId;
  /** 안내를 바꾸면 올린다. 올린 안내만 다시 띄운다 */
  version: number;
  steps: readonly TourStep[];
  /** 마지막 단계의 주 버튼 글자 */
  finish: string;
  /** 연습(체험)인가. 연습 중에는 화면이 실제로 올리거나 저장하지 않는다 */
  practice: boolean;
  /** 연습의 마지막 버튼을 눌렀을 때 보여 줄 말 */
  doneMessage?: string;
};

/** 동네이야기 연습에서 내용 칸이 비어 있을 때 채우는 예시 */
export const PRACTICE_BODY = "우리 동네 산책길을 추천해요.";

const BASIC_STEPS: readonly TourStep[] = [
  {
    id: "install",
    page: "/",
    title: "홈 화면에 추가해 보세요",
    body: "위의 앱 설치를 누르면 홈 화면에 추가하는 방법을 볼 수 있어요.",
    targets: ["install"],
  },
  {
    id: "search",
    page: "/",
    title: "찾는 가게를 검색해 보세요",
    body: "가게 이름을 입력하면 원하는 가게를 찾을 수 있어요.",
    targets: ["search"],
  },
  {
    id: "plaza",
    page: "/",
    title: "동네 소식을 만나 보세요",
    body: "아래 소통광장을 누르면 기사와 이웃 소식을 볼 수 있어요.",
    targets: ["tab-news"],
  },
  {
    id: "my",
    page: "/",
    title: "내 공간을 이용해 보세요",
    body: "내 정보를 관리하고, 사장님은 가게도 관리할 수 있어요.",
    targets: ["tab-owner"],
    interactive: true,
    advanceOn: ["tab-owner"],
    clickOnNext: true,
  },
  {
    id: "login",
    page: "/owner",
    title: "내 공간을 시작해 보세요",
    body: "카카오로 로그인하면 내 정보와 가게를 등록할 수 있어요.",
    targets: ["kakao"],
    interactive: true,
    advanceOn: ["kakao"],
    sub: true,
  },
];

const STORY_STEPS: readonly TourStep[] = [
  {
    id: "pen",
    page: "/news",
    title: "동네이야기를 써 보세요",
    body: "연필 버튼을 눌러 이야기를 작성해 보세요.",
    // 연필을 누르면 메뉴가 펼쳐지고, 강조가 "동네이야기"로 옮겨 간다
    targets: ["fab-story", "write-fab"],
    interactive: true,
    advanceOn: ["fab-story"],
  },
  {
    id: "body",
    page: "/write/story",
    title: "이웃에게 전할 이야기를 적어요",
    body: "내용을 입력해 보세요. 제목과 사진은 넣지 않아도 돼요.",
    note: `예시: ${PRACTICE_BODY}`,
    targets: ["story-body"],
    interactive: true,
  },
  {
    id: "author",
    page: "/write/story",
    title: "어떤 이름으로 올릴까요?",
    body: "익명이나 개인 닉네임으로 올릴 수 있어요. 개인 닉네임을 고르면 글에는 내 닉네임이 표시돼요.",
    // 닉네임을 적어 두지 않았으면 고를 수 있는 익명 줄을 짚는다
    targets: ["story-author-nickname", "story-author-anonymous"],
    interactive: true,
  },
  {
    id: "post",
    page: "/write/story",
    title: "이야기를 올려 보세요",
    body: "올리기를 눌러 게시 과정을 연습해 보세요.",
    note: "연습 내용은 실제로 게시되지 않아요.",
    targets: ["story-post"],
    interactive: true,
  },
];

const STORE_STEPS: readonly TourStep[] = [
  {
    id: "out",
    page: "/owner/store",
    title: "외출 중을 눌러 보세요",
    body: "가게를 잠시 비울 때 선택해요. 다음 화면에서 돌아올 시간을 정할 수 있어요.",
    targets: ["notice-out"],
    interactive: true,
    advanceOn: ["notice-out"],
    clickOnNext: true,
  },
  {
    id: "time",
    page: "/owner/store",
    title: "돌아올 시간을 정해 주세요",
    body: "위아래로 밀어서 가게에 돌아올 시간을 골라요. 몰라도 괜찮아요.",
    note: "예시: 오후 3시",
    targets: ["notice-time"],
    interactive: true,
  },
  {
    id: "send",
    page: "/owner/store",
    title: "시간을 확인하고 알려요",
    body: "알리기를 눌러 외출 소식을 알리는 과정을 연습해 보세요.",
    note: "연습 중에는 실제 영업 상태가 바뀌거나 소식이 게시되지 않아요.",
    targets: ["notice-send"],
    interactive: true,
  },
];

const CALENDAR_STEPS: readonly TourStep[] = [
  {
    id: "menu",
    page: "/owner",
    title: "가게 일정을 미리 알려 보세요",
    body: "휴무나 영업시간 변경 일정을 등록할 수 있어요.",
    targets: ["my-calendar"],
    interactive: true,
    advanceOn: ["my-calendar"],
    clickOnNext: true,
  },
  {
    id: "period",
    page: "/owner/calendar",
    title: "일정 기간을 정해 주세요",
    body: "기간 설정을 눌러 일정이 적용될 시작일과 종료일을 선택해 주세요.",
    // 기간 설정이 열리면 강조를 날짜 칸으로 옮긴다
    targets: ["cal-dates", "cal-period"],
    interactive: true,
  },
  {
    id: "kind",
    page: "/owner/calendar",
    title: "휴무를 선택해 보세요",
    body: "선택한 기간에 가게가 쉰다는 것을 알려요.",
    targets: ["cal-kind-closed"],
    interactive: true,
    advanceOn: ["cal-kind-closed"],
    clickOnNext: true,
  },
  {
    id: "save",
    page: "/owner/calendar",
    title: "일정을 저장해 보세요",
    body: "선택한 기간과 일정 유형을 확인하고 저장하기를 눌러 주세요.",
    note: "연습 일정은 실제로 등록되지 않아요.",
    targets: ["cal-save"],
    interactive: true,
  },
];

export const GUIDES: Record<GuideId, Guide> = {
  // 버전 2 (2026-12-04): 강조 모양을 바꾼 뒤, 이미 본 기기에도 모든 안내를 한 번씩 다시 띄운다
  basic: { id: "basic", version: 2, steps: BASIC_STEPS, finish: "완료", practice: false },
  story: { id: "story", version: 2, steps: STORY_STEPS, finish: "완료", practice: true, doneMessage: "게시 연습을 마쳤어요." },
  store: { id: "store", version: 2, steps: STORE_STEPS, finish: "완료", practice: true, doneMessage: "외출 알리기 연습을 마쳤어요." },
  calendar: { id: "calendar", version: 2, steps: CALENDAR_STEPS, finish: "완료", practice: true, doneMessage: "등록 연습을 마쳤어요." },
};

/** 이 기기에서 보여 줄 기본 안내. 홈 화면 앱이면 앱 설치를, 로그인했으면 카카오 로그인 안내를 뺀다 */
export function basicSteps({ standalone, signedIn }: { standalone: boolean; signedIn: boolean }): TourStep[] {
  return BASIC_STEPS.filter((s) => !(standalone && s.id === "install") && !(signedIn && s.id === "login"));
}

/** 진행 번호: 실제로 보여 줄 단계만 세고, 하위 안내는 앞 단계와 같은 번호 */
export function stepNumber(steps: readonly TourStep[], index: number): { n: number; total: number } {
  const total = steps.filter((s) => !s.sub).length;
  const n = steps.slice(0, index + 1).filter((s) => !s.sub).length;
  return { n: Math.max(n, 1), total };
}

/**
 * 지금 띄울 안내. 한 번에 하나만.
 * - 기본 안내: 홈을 열었고, 카카오톡 같은 앱 안이 아닐 때 (앱 안에서는 사파리 · 크롬으로 넘어간 뒤에)
 * - 동네이야기: 로그인한 사람이 소통광장을 열었을 때 (글쓰기는 로그인해야 한다)
 * - 내 가게: 사장님이 내 가게 화면에 들어왔을 때 (내 공간에 머무는 동안에는 띄우지 않는다)
 * - 가게 캘린더: 가게가 있는 사장님이 내 공간을 열었을 때
 */
export function guideToStart(ctx: {
  path: string;
  inApp: boolean;
  signedIn: boolean;
  finished: Record<GuideId, boolean>;
  hasNoticeOut: boolean;
  hasCalendarMenu: boolean;
}): GuideId | null {
  const { path, finished } = ctx;
  if (path === "/") return !finished.basic && !ctx.inApp ? "basic" : null;
  if (path === "/news") return !finished.story && ctx.signedIn ? "story" : null;
  if (path === "/owner/store") return !finished.store && ctx.hasNoticeOut ? "store" : null;
  if (path === "/owner") return !finished.calendar && ctx.hasCalendarMenu ? "calendar" : null;
  return null;
}

export type GuideStatus = "in_progress" | "done" | "skipped";
export type GuideRecord = { version: number; status: GuideStatus; step: StepId; at: string };
export type GuideRecords = Partial<Record<GuideId, GuideRecord>>;

/**
 * 기기에 적어 둔 기록을 읽는다. 깨졌으면 빈 기록. 예전 열쇠가 있으면 그 안내를 끝낸 것으로 옮긴다.
 * 예전 열쇠는 첫 버전(1)의 안내를 본 것이라 버전 1로 적는다 (버전이 올라가면 그 기기에도 다시 뜬다)
 */
export function readRecords(raw: string | null, legacy: { basic: boolean; owner: boolean }): GuideRecords {
  let records: GuideRecords = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) records = parsed as GuideRecords;
  } catch {}
  const migrate = (g: Guide, step: StepId) => (records[g.id] ? records : withRecord(records, { id: g.id, version: 1 }, "done", step, "legacy"));
  if (legacy.basic) records = migrate(GUIDES.basic, "my");
  if (legacy.owner) records = migrate(GUIDES.store, "send");
  return records;
}

/** 이 안내를 (같은 버전으로) 완료하거나 건너뛰었나 */
export function isFinished(records: GuideRecords, guide: Pick<Guide, "id" | "version">): boolean {
  const r = records[guide.id];
  return !!r && r.version === guide.version && (r.status === "done" || r.status === "skipped");
}

export function withRecord(records: GuideRecords, guide: Pick<Guide, "id" | "version">, status: GuideStatus, step: StepId, at: string): GuideRecords {
  return { ...records, [guide.id]: { version: guide.version, status, step, at } };
}

/**
 * 내 가게의 소식 버튼을 눌렀을 때 할 일.
 * 연습 중에는 절대 방송하거나 취소하지 않는다: 외출 중만 시간 고르기를 열고, 나머지는 아무 일도 없다
 */
export function noticeTap({ practicing, kind, on }: { practicing: boolean; kind: string; on: boolean }): "practice-open" | "none" | "cancel" | "post" {
  if (practicing) return kind === "out" ? "practice-open" : "none";
  return on ? "cancel" : "post";
}

/** 캘린더 연습에서 기간을 고르지 않았을 때 채우는 예시: 내일 하루 */
export function practiceDay(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

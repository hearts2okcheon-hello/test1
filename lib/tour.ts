// 처음 쓰는 사람 안내 (ADR-043, ADR-044): 말풍선으로 화면의 한 곳씩 짚어 준다.
// 주민 안내는 홈을 처음 열 때(앱 설치 → 소통광장 → 내 공간), 사장님 안내는 가게가 있는 사장님이 내 공간을 처음 열 때
// (내 가게 → 외출 중 → 돌아올 시간 → 알리기, 뒤의 둘은 연습이라 실제로 올라가지 않는다).
// 끝내거나 건너뛰면 이 기기(브라우저)에 적어 두고 다시 띄우지 않는다

/** 주민 안내를 끝냈다(건너뛰었다)는 표시. 기기 저장소(localStorage)에 둔다 */
export const TOUR_KEY = "ok-tour-done";
/** 사장님 안내를 끝냈다는 표시 */
export const OWNER_TOUR_KEY = "ok-owner-tour-done";

export type TourStepId = "install" | "plaza" | "my" | "store" | "out" | "time" | "send";

export type TourStep = {
  id: TourStepId;
  /** 이 단계를 보여 주는 화면 */
  page: "/" | "/owner" | "/owner/store";
  title: string;
  body: string;
  /** 설명 아래 작은 글 (연습 안내 · 예시) */
  note?: string;
  /** 짚어 줄 곳(data-tour 값). 앞의 것이 화면에 없으면 다음 것을 짚는다 */
  targets: string[];
  /** 안내가 띄우는 연습 화면에서 하는 단계 (실제로 올라가지 않는다) */
  practice?: boolean;
};

export type Tour = {
  id: "resident" | "owner";
  key: string;
  steps: readonly TourStep[];
  /** 마지막 단계의 주 버튼 글자 */
  finish: string;
  /** 마지막 단계의 보조 버튼이 "이전"인가 (아니면 "건너뛰기") */
  backOnLast: boolean;
};

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: "install",
    page: "/",
    title: "홈 화면에 추가해 보세요",
    body: "위의 앱 설치를 누르면 홈 화면에 추가하는 방법을 볼 수 있어요.",
    targets: ["install"],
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
    page: "/owner",
    title: "내 공간을 시작해 보세요",
    body: "카카오로 로그인하면 내 정보와 가게를 등록할 수 있어요.",
    // 이미 로그인한 사람에게는 카카오 버튼이 없다: 아래 내 공간 탭을 짚는다
    targets: ["kakao", "tab-owner"],
  },
];

/** 연습에서 고르는 외출 공지. 실제 화면의 "외출 중" 버튼과 같은 것 */
export const PRACTICE_KIND = "out";

export const OWNER_STEPS: readonly TourStep[] = [
  {
    id: "store",
    page: "/owner",
    title: "내 가게를 눌러 보세요",
    body: "가게의 영업 상태와 오늘 소식을 관리할 수 있어요.",
    targets: ["my-store"],
  },
  {
    id: "out",
    page: "/owner/store",
    title: "외출 중을 눌러 보세요",
    body: "가게를 잠시 비울 때 눌러요. 누르면 바로 손님에게 알려져요.",
    note: "연습 내용은 실제로 게시되지 않아요.",
    targets: [`notice-${PRACTICE_KIND}`],
  },
  {
    id: "time",
    page: "/owner/store",
    title: "돌아올 시간을 골라 보세요",
    body: "위아래로 밀어서 돌아올 시간을 골라요. 몰라도 괜찮아요.",
    note: "예시: 오후 3시에 돌아와요",
    targets: ["practice-time"],
    practice: true,
  },
  {
    id: "send",
    page: "/owner/store",
    title: "시간을 확인하고 알려요",
    body: "알리기를 눌러 외출 소식을 알리는 과정을 연습해 보세요.",
    note: "연습 중에는 실제로 게시되지 않아요.",
    targets: ["practice-send"],
    practice: true,
  },
];

export const OWNER_TOUR: Tour = { id: "owner", key: OWNER_TOUR_KEY, steps: OWNER_STEPS, finish: "완료", backOnLast: false };

/** 이 기기에서 보여 줄 주민 안내. 홈 화면 앱으로 열었으면 앱 설치 단계는 뺀다 */
export function tourSteps({ standalone }: { standalone: boolean }): TourStep[] {
  return TOUR_STEPS.filter((s) => !(standalone && s.id === "install"));
}

export function residentTour({ standalone }: { standalone: boolean }): Tour {
  return { id: "resident", key: TOUR_KEY, steps: tourSteps({ standalone }), finish: "시작하기", backOnLast: true };
}

/**
 * 주민 안내를 띄울까: 아직 끝내지 않았고, 홈을 열었고, 카카오톡 같은 앱 안이 아닐 때만.
 * (앱 안에서는 홈 화면 추가가 안 되어 사파리 · 크롬으로 넘어가므로, 넘어간 뒤에 띄운다)
 */
export function shouldStartTour({ done, path, inApp }: { done: boolean; path: string; inApp: boolean }): boolean {
  return !done && !inApp && path === "/";
}

/**
 * 사장님 안내를 띄울까: 아직 끝내지 않았고, 내 공간을 열었고, 내 가게가 있을 때만.
 * 가게가 없으면 적어 두지 않고 기다린다 (가게를 등록한 뒤 내 공간에 오면 띄운다)
 */
export function shouldStartOwnerTour({ done, path, hasStore }: { done: boolean; path: string; hasStore: boolean }): boolean {
  return !done && hasStore && path === "/owner";
}

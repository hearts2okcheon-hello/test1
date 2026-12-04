// 처음 쓰는 사람 안내 (ADR-043): 홈을 처음 열면 말풍선으로 앱 설치 → 소통광장 → 내 공간을 차례로 짚어 준다.
// 끝내거나 건너뛰면 이 기기(브라우저)에 적어 두고 다시 띄우지 않는다

/** 안내를 끝냈다(건너뛰었다)는 표시. 기기 저장소(localStorage)에 둔다 */
export const TOUR_KEY = "ok-tour-done";

export type TourStepId = "install" | "plaza" | "my";

export type TourStep = {
  id: TourStepId;
  /** 이 단계를 보여 주는 화면 */
  page: "/" | "/owner";
  title: string;
  body: string;
  /** 짚어 줄 곳(data-tour 값). 앞의 것이 화면에 없으면 다음 것을 짚는다 */
  targets: string[];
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

/** 이 기기에서 보여 줄 단계. 홈 화면 앱으로 열었으면 앱 설치 단계는 뺀다 */
export function tourSteps({ standalone }: { standalone: boolean }): TourStep[] {
  return TOUR_STEPS.filter((s) => !(standalone && s.id === "install"));
}

/**
 * 안내를 띄울까: 아직 끝내지 않았고, 홈을 열었고, 카카오톡 같은 앱 안이 아닐 때만.
 * (앱 안에서는 홈 화면 추가가 안 되어 사파리 · 크롬으로 넘어가므로, 넘어간 뒤에 띄운다)
 */
export function shouldStartTour({ done, path, inApp }: { done: boolean; path: string; inApp: boolean }): boolean {
  return !done && !inApp && path === "/";
}

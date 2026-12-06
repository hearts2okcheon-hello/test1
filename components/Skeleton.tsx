import Link from "next/link";
import { SKELETON_VIEWS, skeletonTitle, type SkeletonVariant, type SkeletonView } from "@/lib/skeleton";
import { BackButton } from "./BackButton";
import { Bone, Line, PushCardBone } from "./Bone";
import { SkeletonBottomNav, SkeletonStoreListHead } from "./SkeletonParts";

/**
 * 화면 뼈대(스켈레톤, ADR-031). 화면을 받아 오는 동안 오소리 로딩 창 대신, 그 화면의 모양대로 조각을 놓아 보여 준다.
 * 화면마다 loading.tsx 가 <PageSkeleton view="…" /> 한 줄로 쓴다. 유형은 셋이다:
 *   목록형(ListSkeleton) · 상세형(DetailSkeleton) · 입력형(FormSkeleton)
 * 바깥 틀(여백 · 칸의 테두리와 모서리 · 줄 높이)은 실제 화면과 같은 값을 써서, 다 받아 왔을 때 자리가 튀지 않는다.
 * 뒤로 가기 · 늘 같은 제목 · 아래 탭 줄은 진짜를 그리고, 자료에 따라 달라지는 것만 조각(components/Bone)으로 둔다
 */

type ViewOf<V extends SkeletonVariant> = { [K in SkeletonView]: (typeof SKELETON_VIEWS)[K]["variant"] extends V ? K : never }[SkeletonView];

export function PageSkeleton({ view }: { view: SkeletonView }) {
  switch (SKELETON_VIEWS[view].variant) {
    case "list":
      return <ListSkeleton view={view as ViewOf<"list">} />;
    case "detail":
      return <DetailSkeleton view={view as ViewOf<"detail">} />;
    case "form":
      return <FormSkeleton view={view as ViewOf<"form">} />;
  }
}

// ── 공통 조각 ────────────────────────────────────────────

/** 화면을 읽어 주는 기기에는 조각 대신 이 한마디만 들린다 */
function Status() {
  return (
    <p role="status" className="sr-only">
      화면을 불러오고 있어요.
    </p>
  );
}

const CARD = "rounded-[22px] border-2 border-line bg-card";
const H1 = "font-display text-[23px] font-normal";
const H1_BIG = "font-display text-[26px] leading-tight font-normal";

function BackArrow() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

/** 내 공간으로 돌아가는 동그란 버튼 (즐겨찾는 가게 · 내 가게의 머리와 같은 모양) */
function BackToMySpace() {
  return (
    <Link href="/owner" aria-label="내 공간으로 돌아가기" className="flex size-[46px] shrink-0 items-center justify-center rounded-full border-2 border-line bg-card">
      <BackArrow />
    </Link>
  );
}

/** 가게 칸 (components/StoreCard 와 같은 틀): 프로필 동그라미 · 이름 · 글 두 줄(영업시간 · 등록한 영업시간 기준), 그 아래 사진 세 칸 */
function StoreCardBone() {
  return (
    <div className={`flex flex-col gap-2.5 px-3.5 pt-3.5 pb-3 ${CARD}`}>
      <div className="flex h-[70px] items-start gap-3">
        <Bone className="size-12 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Line line="h-[30px]" className="h-[18px] w-32" />
          <div className="flex flex-col">
            <Line line="h-[18px]" className="h-3 w-44 max-w-full" />
            <Line line="h-[18px]" className="h-3 w-32 max-w-full" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="aspect-[4/3] w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

function StoreCards({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] items-start gap-3">
      {Array.from({ length: count }, (_, i) => (
        <StoreCardBone key={i} />
      ))}
    </div>
  );
}

/** 입력칸 하나: 이름표 한 줄과 그 아래 칸 */
function FieldBone({ label = "w-20" }: { label?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Line line="h-7" className={`h-[18px] ${label}`} />
      <Bone className="h-14 rounded-2xl" />
    </div>
  );
}

/** 화면 아래에 붙어 있는 저장 버튼 자리 (취소 버튼이 함께 있는 화면은 cancel) */
function SaveBar({ cancel = false }: { cancel?: boolean }) {
  return (
    <div className="sticky bottom-0 -mx-[18px] mt-auto flex gap-2 bg-paper px-[18px] pt-2 pb-[max(14px,env(safe-area-inset-bottom))]">
      {cancel && <Bone className="h-16 w-[72px] shrink-0 rounded-[22px]" />}
      <Bone className="h-16 flex-1 rounded-[22px]" />
    </div>
  );
}

// ── 목록형: 전체 가게 · 즐겨찾는 가게 · 알림 · 옥천신문 보관함 · 내 공간 ─────

function ListSkeleton({ view }: { view: ViewOf<"list"> }) {
  const title = skeletonTitle(view) ?? "";

  if (view === "stores") {
    return (
      <>
        <main aria-busy="true" className="ok-wide flex flex-1 flex-col gap-4 px-5 pt-5 pb-28">
          <Status />
          {/* 제목과 켜진 탭은 주소에서 읽는다 (고른 것이 없으면 "전체 가게") */}
          <SkeletonStoreListHead />
          <div className="flex flex-col gap-4">
            {/* 이 목록에서 가게 찾기 */}
            <div className="flex min-h-12 items-center gap-2.5 rounded-full border-2 border-line bg-card px-4">
              <Bone className="size-5 shrink-0 rounded-full" />
              <Bone className="h-4 w-36" />
            </div>
            {/* 영업중 N곳 · 순서 고르기(기본 순 · 가까운 순) · 상태 고르기. 좁은 화면은 두 줄, 넓은 화면은 한 줄 (app/stores/(list)/StoreList 와 같은 틀) */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
              <Line line="h-5 min-w-0 flex-1" className="h-3.5 w-36" />
              <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
                <Bone className="h-11 w-[171px] shrink-0 rounded-full" />
                <Bone className="h-11 w-[77px] shrink-0 rounded-full" />
              </div>
            </div>
            <StoreCards count={4} />
          </div>
        </main>
        <SkeletonBottomNav />
      </>
    );
  }

  if (view === "mySpace") {
    return (
      <>
        <main aria-busy="true" className="flex flex-1 flex-col gap-4 px-[18px] pt-4 pb-5">
          <Status />
          <div className="flex items-center gap-2">
            <h1 className={`flex-1 ${H1}`}>{title}</h1>
            {/* 오른쪽 위 관리자 문 */}
            <Bone className="size-14 shrink-0 rounded-full" />
          </div>
          {/* 프로필 카드 (components/ProfileCard 와 같은 틀): 사진 · 이름 · 닉네임 · 내 정보 관리 */}
          <div className={`flex items-center gap-3.5 px-4 py-4 ${CARD}`}>
            <Bone className="size-[68px] shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Line line="h-[25px]" className="h-5 w-28" />
              <Line line="h-[22.5px]" className="h-3.5 w-36 max-w-full" />
              <Line line="h-[22.5px]" className="h-3.5 w-24" />
            </div>
          </div>
          {/* 메뉴 목록 (components/MyMenu): 아이콘과 이름이 한 줄씩. 가게가 있는 사장님은 줄이 더 많다 */}
          <div className="flex flex-col gap-1">
            {["w-24", "w-28", "w-32", "w-12"].map((w, i) => (
              <div key={i} className="flex min-h-16 items-center gap-4 px-2">
                <Bone className="size-[26px] shrink-0 rounded-lg" />
                <Bone className={`h-[18px] ${w}`} />
              </div>
            ))}
          </div>
          {/* 선 아래: 로그아웃 */}
          <div className="mt-auto flex flex-col gap-3 border-t-2 border-line pt-4">
            <Bone className="h-16 rounded-[20px]" />
          </div>
        </main>
        <SkeletonBottomNav />
      </>
    );
  }

  if (view === "bookmarks") {
    return (
      <>
        <main aria-busy="true" className="flex flex-1 flex-col gap-4 px-[18px] pt-4 pb-5">
          <Status />
          <header className="flex items-center gap-2.5">
            <BackToMySpace />
            <h1 className={H1}>{title}</h1>
          </header>
          {/* 모두 N개 */}
          <Line line="h-6" className="h-4 w-20" />
          {/* 기사 카드 (components/ArticleCard 와 같은 틀): 왼쪽 정사각형 사진, 오른쪽에 올라온 날 · 제목 · 줄거리 · 보관함 */}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] items-start gap-3">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className={`flex gap-3 p-3 ${CARD}`}>
                <Bone className="size-[92px] shrink-0 rounded-2xl" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="flex flex-col gap-0.5">
                    <Line line="h-[18px]" className="h-3 w-16" />
                    {/* 기사 제목은 대개 두 줄이다 */}
                    <span className="flex flex-col">
                      <Line line="h-[22.4px]" className="h-4 w-full" />
                      <Line line="h-[22.4px]" className="h-4 w-3/5" />
                    </span>
                    <Line line="h-[21px]" className="h-3.5 w-3/4" />
                  </span>
                  <Line line="h-11" className="h-4 w-20" />
                </div>
              </li>
            ))}
          </ul>
        </main>
        <SkeletonBottomNav />
      </>
    );
  }

  if (view === "favorites") {
    return (
      <>
        <main aria-busy="true" className="flex flex-1 flex-col gap-4 px-[18px] pt-4 pb-5">
          <Status />
          <header className="flex items-center gap-2.5">
            <BackToMySpace />
            <h1 className={H1}>{title}</h1>
          </header>
          {/* 모두 N곳 */}
          <Line line="h-6" className="h-4 w-20" />
          <StoreCards count={3} />
        </main>
        <SkeletonBottomNav />
      </>
    );
  }

  return (
    <main aria-busy="true" className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <Status />
      <header className="flex items-center gap-2.5">
        <BackButton />
        <h1 className={H1}>{title}</h1>
      </header>
      <PushCardBone />
      {/* 안 읽은 알림 N개 · 모두 읽음 */}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <Bone className="h-3.5 w-28" />
        <Bone className="h-11 w-[88px] shrink-0 rounded-full" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Line line="h-5 px-1" className="h-3.5 w-8" />
        <ul className={`flex flex-col gap-1 p-1.5 ${CARD}`}>
          {["w-3/5", "w-1/2", "w-2/3", "w-1/2", "w-3/5"].map((w, i) => (
            <li key={i} className="flex items-start gap-3 rounded-2xl px-2 py-2">
              <Bone className="size-10 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-center gap-2">
                  <span className="flex h-[22px] min-w-0 flex-1 items-center">
                    <Bone className={`h-4 ${w}`} />
                  </span>
                  <Bone className="h-3 w-10 shrink-0" />
                </div>
                <Line line="h-[21px]" className="h-3.5 w-4/5" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

// ── 상세형: 가게 화면 · 내 가게 ───────────────────────────

function DetailSkeleton({ view }: { view: ViewOf<"detail"> }) {
  if (view === "store") {
    return (
      <>
        {/* 가게 이름 · 태그 · 달력 · 별 */}
        <header className="flex items-center gap-2.5 px-5 pt-4 pb-2">
          <BackButton />
          <div className="flex min-w-0 flex-1 flex-col">
            <Line line="h-[28.75px]" className="h-[22px] w-40 max-w-full" />
            <Line line="h-[19.5px]" className="h-3 w-24" />
          </div>
          <Bone className="size-11 shrink-0 rounded-full" />
          <Bone className="size-11 shrink-0 rounded-full" />
        </header>
        <main aria-busy="true" className="flex flex-1 flex-col gap-[18px] px-5 pt-1 pb-4">
          <Status />
          {/* 사진: 옆으로 넘겨 보는 줄 */}
          <div className="-mx-5 flex gap-2 overflow-hidden px-5">
            {[0, 1, 2].map((i) => (
              <Bone key={i} className="size-[212px] shrink-0 rounded-[18px]" />
            ))}
          </div>
          {/* 탭 줄: 홈 · 정보 · 공지 (받아 오는 동안에는 홈 탭의 모양을 보여 준다) */}
          <Bone className="h-[60px] rounded-[20px]" />
          {/* 오늘 소식 머리말 자리: 상태 한 줄 */}
          <Line line="h-[30.5px]" className="mx-1 h-7 w-44 rounded-[9px]" />
          {/* 오늘 영업 예정: 제목 · 큰 시간 · 요일별 영업시간 보기 */}
          <div className={`flex flex-col ${CARD}`}>
            <div className="flex flex-col gap-2 px-4 pt-4 pb-3.5">
              <Line line="h-[28.5px]" className="h-[18px] w-32" />
              <Line line="h-[37px]" className="h-7 w-48" />
            </div>
            <div aria-hidden className="mx-3 border-t border-line" />
            <div className="flex h-12 items-center px-4">
              <Bone className="h-4 w-36" />
            </div>
          </div>
          {/* 위치 & 바로 연결: 제목 · 지도 · 주소 · 전화하기 */}
          <div className={`flex flex-col gap-2.5 px-4 py-4 ${CARD}`}>
            <Line line="h-[28.5px]" className="h-[18px] w-36" />
            <Bone className="aspect-[2/1] w-full rounded-2xl" />
            <span className="flex h-[22.5px] items-center justify-center">
              <Bone className="h-4 w-48 max-w-full" />
            </span>
            <Bone className="h-14 rounded-2xl" />
          </div>
          {/* 오늘 이웃들의 제보: 제목 · 제보 한 줄이 든 카드 (ADR-048) */}
          <div className="flex flex-col gap-2.5">
            <Line line="h-[28.5px]" className="h-[18px] w-36" />
            <Bone className="h-[74px] rounded-[22px]" />
          </div>
          {/* 아래에 붙어 있는 "알려주기" 버튼 자리 */}
          <div className="sticky bottom-0 z-20 -mx-5 mt-auto bg-paper px-5 pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))]">
            <Bone className="h-14 rounded-[22px]" />
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <main aria-busy="true" className="flex flex-1 flex-col gap-4 px-[18px] pt-4 pb-5">
        <Status />
        <header className="flex items-center gap-2.5">
          <BackToMySpace />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-base text-muted">{skeletonTitle(view)}</span>
            <Line line="h-[30px]" className="h-6 w-36 max-w-full" />
          </div>
          {/* 손님 화면 보기 */}
          <Bone className="h-12 w-[118px] shrink-0 rounded-2xl" />
        </header>
        {/* 오늘의 가게 상태: 제목 · 지금 상태 · 한 줄 안내 · 영업 중/오늘 휴무 두 칸 */}
        <div className={`flex flex-col gap-3 px-4 py-4 ${CARD}`}>
          <div className="flex items-center gap-2">
            <span className="flex h-[35px] min-w-0 flex-1 items-center">
              <Bone className="h-[22px] w-40 max-w-full" />
            </span>
            <Bone className="h-8 w-20 shrink-0 rounded-full" />
          </div>
          <span className="flex flex-col">
            <Line line="h-[24.75px]" className="h-4 w-full" />
            <Line line="h-[24.75px]" className="h-4 w-2/5" />
          </span>
          <Bone className="h-20 rounded-[20px]" />
        </div>
        {/* 오늘 소식: 누르면 바로 방송되는 여섯 칸 */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-0.5">
            <Line line="h-[33px]" className="h-[21px] w-60 max-w-full" />
            <Line line="h-[22px]" className="h-3.5 w-60 max-w-full" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Bone key={i} className="h-[68px] rounded-[20px]" />
            ))}
          </div>
        </div>
        {/* 내가 올린 소식 */}
        <div className="flex flex-col gap-2">
          <Line line="h-[33px]" className="h-[21px] w-32" />
          <Bone className="h-[132px] rounded-[20px]" />
        </div>
      </main>
      <SkeletonBottomNav />
    </>
  );
}

// ── 입력형: 내 정보 · 가게 정보(고치기·등록) · 소식·공지 올리기 · 가게 캘린더 ──

function FormSkeleton({ view }: { view: ViewOf<"form"> }) {
  const title = skeletonTitle(view);

  if (view === "post") {
    return (
      <main aria-busy="true" className="flex flex-1 flex-col gap-4 px-[18px] pt-4 pb-6">
        <Status />
        <header className="flex items-center gap-2.5">
          <Bone className="size-[76px] shrink-0 rounded-[22px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Line line="h-6" className="h-4 w-28" />
            <h1 className={H1_BIG}>{title}</h1>
          </div>
        </header>
        {/* 가게 소식 · 공지 고르기 */}
        <div className="flex gap-2">
          <Bone className="h-16 flex-1 rounded-[20px]" />
          <Bone className="h-16 flex-1 rounded-[20px]" />
        </div>
        {/* 무슨 소식인가요? */}
        <div className="flex flex-col gap-1.5">
          <Line line="h-7" className="h-[18px] w-36" />
          <Bone className="h-[237px] rounded-2xl" />
          <Line line="h-5 justify-end" className="h-3.5 w-14" />
        </div>
        {/* 사진 추가 */}
        <Bone className="size-[88px] rounded-xl" />
        {/* 취소 · 올리기 */}
        <div className="flex gap-2">
          <Bone className="h-16 w-[72px] shrink-0 rounded-[22px]" />
          <Bone className="h-16 flex-1 rounded-[22px]" />
        </div>
      </main>
    );
  }

  if (view === "calendar") {
    return (
      <main aria-busy="true" className="flex flex-1 flex-col gap-4 px-[18px] pt-4 pb-6">
        <Status />
        <header className="flex items-center gap-2.5">
          <BackButton fallback="/owner" />
          <div className="flex min-w-0 flex-1 flex-col">
            <Line line="h-6" className="h-4 w-28" />
            <h1 className={H1_BIG}>{title}</h1>
          </div>
        </header>
        {/* 안내 두 줄 */}
        <div className="flex flex-col">
          <Line line="h-[29.25px]" className="h-4 w-full" />
          <Line line="h-[29.25px]" className="h-4 w-3/5" />
        </div>
        {/* 달력: 달 넘기기 · 요일 · 날짜 다섯 줄 · 색 설명 */}
        <div className={`flex flex-col gap-2 p-3 ${CARD}`}>
          <div className="flex items-center">
            <Bone className="size-12 shrink-0 rounded-full" />
            <span className="flex flex-1 justify-center">
              <Bone className="h-5 w-28" />
            </span>
            <Bone className="size-12 shrink-0 rounded-full" />
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={`w${i}`} className="flex h-8 items-center justify-center">
                <Bone className="size-4 rounded-md" />
              </span>
            ))}
            {Array.from({ length: 35 }, (_, i) => (
              <span key={i} className="flex min-h-[54px] items-center justify-center">
                <Bone className="size-7 rounded-lg" />
              </span>
            ))}
          </div>
          <Line line="h-6 px-1 pt-1" className="h-3.5 w-44" />
        </div>
        {/* 기간 설정 */}
        <Bone className="h-[69px] rounded-[20px]" />
        {/* 일정 유형 네 칸 */}
        <div className="flex flex-col gap-2">
          <Line line="h-7" className="h-[18px] w-48" />
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Bone key={i} className="h-[78px] rounded-[20px]" />
            ))}
          </div>
        </div>
        {/* 저장하기 */}
        <Bone className="h-16 rounded-[22px]" />
      </main>
    );
  }

  // 내 정보 · 가게 정보: "‹ 뒤로" · 제목과 한 줄 안내 · 칸들 · 아래에 붙은 저장 버튼
  return (
    <main aria-busy="true" className="flex flex-1 flex-col px-[18px] pt-4">
      <Status />
      <div className="flex flex-1 flex-col gap-3.5">
        <Bone className="h-12 w-[78px] rounded-2xl" />
        <header className="flex flex-col gap-0.5">
          {title ? <h1 className={H1_BIG}>{title}</h1> : <Line line="h-[33px]" className="h-6 w-44" />}
          <Line line="h-6" className="h-4 w-52 max-w-full" />
        </header>

        {view === "profile" ? (
          <>
            {/* 프로필 사진 */}
            <div className={`flex flex-col items-center gap-2 px-3.5 py-4 ${CARD}`}>
              <Bone className="size-[110px] rounded-full" />
              <Bone className="h-12 w-40 rounded-2xl" />
              <Line line="h-5" className="h-3.5 w-52 max-w-full" />
            </div>
            {/* 이름 · 닉네임 · 사는 곳 … */}
            <div className={`flex flex-col gap-3 px-3.5 py-4 ${CARD}`}>
              <FieldBone label="w-14" />
              <FieldBone label="w-20" />
              <FieldBone label="w-16" />
              <FieldBone label="w-24" />
              <FieldBone label="w-20" />
            </div>
          </>
        ) : (
          <>
            {/* 1. 가게 이름 · 카테고리 · 동네 태그 */}
            <div className={`flex flex-col gap-3 px-3.5 py-4 ${CARD}`}>
              <Line line="h-[29px]" className="h-5 w-60 max-w-full" />
              <div className="flex items-center gap-3">
                <Bone className="size-[84px] shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Line line="h-7" className="h-[18px] w-36 max-w-full" />
                  <Line line="h-[21px]" className="h-3.5 w-full" />
                  <Line line="h-[21px]" className="h-3.5 w-full" />
                  <Line line="h-[21px]" className="h-3.5 w-3/4" />
                </div>
              </div>
              <FieldBone label="w-20" />
              <FieldBone label="w-16" />
              <FieldBone label="w-20" />
              <FieldBone label="w-20" />
              <FieldBone label="w-24" />
            </div>
          </>
        )}

        <SaveBar cancel={view === "storeEdit"} />
      </div>
    </main>
  );
}

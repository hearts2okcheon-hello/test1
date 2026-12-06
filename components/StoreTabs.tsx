"use client";

import { createContext, useContext, useId, useState, type KeyboardEvent, type ReactNode } from "react";

export type StoreTab = "home" | "info" | "notice";

const TABS: { id: StoreTab; name: string }[] = [
  { id: "home", name: "홈" },
  { id: "info", name: "정보" },
  { id: "notice", name: "공지" },
];

const GoTab = createContext<(tab: StoreTab) => void>(() => {});

/**
 * 가게 화면의 탭 (ADR-036): 홈(오늘 소식 머리말 · 오늘 영업 예정 · 최신 공지 · 위치 · 이웃 제보) · 정보(소개글 · 메뉴 · 전화번호 · 기사) · 공지(지금까지 올린 공지).
 * 세 칸의 내용은 서버에서 그려서 넘겨받고, 여기서는 보이는 칸만 바꾼다. 다른 칸은 감춰 둘 뿐이라 지도처럼 한 번 그린 것을 다시 그리지 않는다.
 * 탭 줄은 두 칸 고르기 버튼과 같은 모양(sand 바탕 위의 칸)이다. ← → Home End 로도 옮긴다
 */
export function StoreTabs({ home, info, notice, noticeCount, initial = "home" }: { home: ReactNode; info: ReactNode; notice: ReactNode; noticeCount: number; initial?: StoreTab }) {
  const uid = useId();
  const [tab, setTab] = useState<StoreTab>(initial);
  const panes: Record<StoreTab, ReactNode> = { home, info, notice };

  function onKey(e: KeyboardEvent<HTMLButtonElement>) {
    const i = TABS.findIndex((t) => t.id === tab);
    const j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : -1;
    const next = TABS[j];
    if (!next || next.id === tab) return;
    e.preventDefault();
    setTab(next.id);
    document.getElementById(`${uid}-tab-${next.id}`)?.focus();
  }

  return (
    <GoTab.Provider value={setTab}>
      <div role="tablist" aria-label="가게 화면 나누어 보기" className="grid grid-cols-3 gap-1.5 rounded-[20px] bg-sand p-1.5">
        {TABS.map((t) => {
          const on = t.id === tab;
          return (
            <button
              key={t.id}
              id={`${uid}-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`${uid}-pane-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={onKey}
              className={`min-h-12 rounded-2xl border-2 font-display text-[17px] active:!transform-none ${on ? "border-line bg-card text-ink" : "border-transparent text-sand-ink"}`}
            >
              {t.name}
              {t.id === "notice" && noticeCount > 0 && <span className="ml-1 font-sans text-sm text-muted">{noticeCount}</span>}
            </button>
          );
        })}
      </div>
      {TABS.map((t) => (
        <div key={t.id} id={`${uid}-pane-${t.id}`} role="tabpanel" aria-labelledby={`${uid}-tab-${t.id}`} hidden={t.id !== tab} className="flex flex-col gap-[18px]">
          {panes[t.id]}
        </div>
      ))}
    </GoTab.Provider>
  );
}

/** 탭 안에서 다른 탭으로 넘어가는 글자 단추 (홈의 최신 공지 아래 "공지 모두 보기") */
export function StoreTabLink({ to, children, className = "" }: { to: StoreTab; children: ReactNode; className?: string }) {
  const go = useContext(GoTab);
  return (
    <button type="button" onClick={() => go(to)} className={className}>
      {children}
    </button>
  );
}

"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * 옆으로 넘겨 보는 칸의 움직임: 지금 몇 번째 장인지 세고, 점을 누르면 그 장으로 넘긴다.
 * 넘기는 칸에 scroller(ref)와 onScroll 을 걸고, 장마다 그 칸의 폭을 다 차지하게 둔다 (`w-full shrink-0 snap-center`)
 */
export function useCarousel(count: number) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const current = Math.max(0, Math.min(index, count - 1));

  function onScroll() {
    const el = scroller.current;
    if (!el || el.clientWidth === 0) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  }

  // 화면이 준비되기 전에 이미 넘겨 둔 경우(뒤로 가기로 돌아왔거나 뜨자마자 밀었을 때)에도 점이 지금 장을 가리키게 한 번 맞춘다
  useEffect(() => {
    const el = scroller.current;
    if (el && el.clientWidth > 0) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  }, []);

  function go(i: number) {
    const el = scroller.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: calm ? "auto" : "smooth" });
    setIndex(i);
  }

  return { scroller, current, onScroll, go };
}

/** 지금 몇 번째 장인지 보여 주는 점. 누르면 그 장으로 넘긴다. 한 장뿐이면 그리지 않는다 */
export function CarouselDots({ count, current, onGo }: { count: number; current: number; onGo: (index: number) => void }) {
  if (count < 2) return null;
  return (
    <div className="flex justify-center">
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={`${i + 1}번째로 넘기기`}
          aria-current={i === current ? "true" : undefined}
          onClick={() => onGo(i)}
          className="flex h-7 min-w-7 items-center justify-center px-1 active:!transform-none"
        >
          <span className={`block h-2 rounded-full transition-all duration-200 motion-reduce:transition-none ${i === current ? "w-5 bg-sage" : "w-2 bg-line-strong"}`} />
        </button>
      ))}
    </div>
  );
}

/**
 * 옆으로 넘겨 보는 칸 (소통광장의 광고 배너, 가게 소식의 공지).
 * 한 번에 한 장이 보이고, 손가락으로 밀거나 아래 점을 눌러 넘긴다. 지금 몇 번째인지는 점으로 보여 준다.
 * 스스로 옆으로 넘어가는 목록이라, 이 위에서 민 손짓은 탭 넘기기(TabSwipe)가 가져가지 않는다
 */
export function Carousel({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  const slides = Children.toArray(children);
  const { scroller, current, onScroll, go } = useCarousel(slides.length);

  return (
    <div role="group" aria-roledescription="carousel" aria-label={label} className={`flex flex-col gap-1.5 ${className}`}>
      <div ref={scroller} onScroll={onScroll} className="ok-scroll-x flex snap-x snap-mandatory overflow-x-auto">
        {slides.map((slide, i) => (
          <div key={i} role="group" aria-roledescription="slide" aria-label={`${slides.length}장 가운데 ${i + 1}번째`} className="w-full shrink-0 snap-center">
            {slide}
          </div>
        ))}
      </div>
      <CarouselDots count={slides.length} current={current} onGo={go} />
    </div>
  );
}

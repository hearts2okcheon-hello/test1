"use client";

import { useEffect, useRef, useState } from "react";
import { kakaoMapUrl } from "@/lib/hours";
import { hasKakaoMaps, loadKakaoMaps, searchAddress } from "@/lib/kakaoMaps";
import type { Point } from "@/lib/near";
import { MapTile } from "./MapTile";

/**
 * 위치 & 바로 연결: 카카오 지도에 가게 위치를 핀으로. 키가 없거나 위치를 못 찾으면 지도 그림.
 * 가게에 적어 둔 좌표(point)가 있으면 그 자리에 바로 그리고 (거리 표시와 같은 자리 — ADR-041), 없으면 주소로 찾는다
 */
export function KakaoMap({ address, name, point }: { address: string; name: string; point?: Point | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(!hasKakaoMaps);
  const lat = point?.lat ?? null;
  const lng = point?.lng ?? null;

  useEffect(() => {
    if (!hasKakaoMaps || !box.current) return;
    let alive = true;
    loadKakaoMaps()
      .then(async (maps) => {
        const at = lat !== null && lng !== null ? { lat, lng } : await searchAddress(maps, address);
        if (!alive || !box.current) return;
        if (!at) return setFailed(true);
        const pos = new maps.LatLng(at.lat, at.lng);
        const map = new maps.Map(box.current, { center: pos, level: 3 });
        new maps.Marker({ map, position: pos, title: name });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [address, name, lat, lng]);

  if (failed) return <MapTile address={address} />;

  // isolate: 카카오 지도 안의 z-index 가 아래 고정 버튼 위로 새어 나오지 않게 가둔다
  return (
    <div className="relative isolate z-0" data-no-swipe>
      <div ref={box} role="img" aria-label={`${name} 위치 지도`} className="aspect-[2/1] w-full overflow-hidden rounded-2xl border-2 border-line bg-cream" />
      <a
        href={kakaoMapUrl(address)}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute right-2 bottom-2 z-10 rounded-xl border-2 border-line bg-card px-2.5 py-1 text-sm font-bold"
      >
        카카오맵 열기 ›
      </a>
    </div>
  );
}

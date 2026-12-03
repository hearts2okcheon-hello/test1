// 카카오 지도 SDK 를 한 번만 불러 쓰는 곳.
// 가게 화면의 지도(components/KakaoMap)와, 가게 주소의 좌표 찾기(가게 등록 · 고치기 — ADR-041)가 함께 쓴다.
// 브라우저에서만 쓴다 (window · document). 키는 공개용 JavaScript 키다

import { addressCandidates, exactAddress, validPoint, type Point } from "./near";

const JS_KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;

/** 카카오 지도 키가 있는가. 없으면 지도 대신 그림을 보여 주고, 좌표는 찾지 않는다 */
export const hasKakaoMaps = !!JS_KEY;

export type KakaoMaps = {
  load(cb: () => void): void;
  LatLng: new (lat: number, lng: number) => unknown;
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => { relayout(): void; setCenter(p: unknown): void };
  Marker: new (opts: Record<string, unknown>) => unknown;
  services: { Geocoder: new () => { addressSearch(addr: string, cb: (r: { x: string; y: string; address_type?: string }[], status: string) => void): void }; Status: { OK: string } };
};
// 우편번호 검색(AddressSearch)도 window.kakao 를 쓰므로 여기서는 따로 꺼내 본다
const kakaoMaps = () => (window as unknown as { kakao?: { maps?: KakaoMaps } }).kakao?.maps;

let sdk: Promise<KakaoMaps> | null = null;

/** 카카오 지도 SDK (주소 검색 포함). 처음 부를 때 한 번만 받아 온다 */
export function loadKakaoMaps(): Promise<KakaoMaps> {
  if (!JS_KEY || typeof document === "undefined") return Promise.reject(new Error("kakao"));
  sdk ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${JS_KEY}&autoload=false&libraries=services`;
    s.async = true;
    s.onload = () => {
      const maps = kakaoMaps();
      if (maps) maps.load(() => resolve(maps));
      else reject(new Error("kakao"));
    };
    s.onerror = () => {
      sdk = null;
      reject(new Error("kakao"));
    };
    document.head.appendChild(s);
  });
  return sdk;
}

/**
 * 주소 한 줄을 카카오 주소 검색에 넣어 좌표를 받는다. 못 찾으면 null.
 * exact: 번지까지 맞은 주소만 받는다 (가게 좌표로 적어 둘 때). 지도에 그리기만 할 때는 길 · 동네까지만 맞아도 그 자리를 쓴다
 */
export function searchAddress(maps: KakaoMaps, query: string, exact = false): Promise<Point | null> {
  return new Promise((resolve) => {
    new maps.services.Geocoder().addressSearch(query, (result, status) => {
      const hit = status === maps.services.Status.OK ? result[0] : undefined;
      if (!hit || (exact && !exactAddress(hit.address_type))) return resolve(null);
      const lat = Number(hit.y);
      const lng = Number(hit.x);
      resolve(validPoint(lat, lng) ? { lat, lng } : null);
    });
  });
}

/**
 * 가게 주소의 좌표를 찾는다 (가까운 순 · 거리 표시에 쓴다).
 * 적힌 그대로 찾고, 번지 뒤에 층 · 호가 붙어 못 찾으면 번지까지만으로 한 번 더 찾는다 (lib/near 의 addressCandidates).
 * 번지까지 맞은 주소만 받는다: 길 이름 · 동네 이름만 적힌 주소는 좌표를 적지 않는다 (lib/near 의 exactAddress).
 * 키가 없거나, 못 찾거나, 오래 걸리면 null: 저장은 좌표 없이 그대로 한다
 */
export function geocodeAddress(address: string, timeoutMs = 5000): Promise<Point | null> {
  const candidates = addressCandidates(address);
  if (!JS_KEY || candidates.length === 0 || typeof window === "undefined") return Promise.resolve(null);
  const work = (async () => {
    const maps = await loadKakaoMaps();
    for (const q of candidates) {
      const point = await searchAddress(maps, q, true);
      if (point) return point;
    }
    return null;
  })().catch(() => null);
  return Promise.race([work, new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs))]);
}

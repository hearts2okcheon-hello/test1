// 가까운 순 (ADR-041): 손님 자리와 가게 사이의 직선거리를 재고, 가까운 가게부터 놓는다.
// 손님의 위치는 이 기기 안에서만 쓴다: 서버로 보내지 않고 어디에도 적어 두지 않는다 (components/useNearby).
// 가게의 좌표는 주소를 저장할 때 카카오 주소 검색으로 찾아 DB(stores.lat · lng)에 둔다 (lib/kakaoMaps).

/** 위도 · 경도 */
export type Point = { lat: number; lng: number };

/** 목록 순서: 기본 순(문 연 가게 먼저) · 가까운 순 */
export const SORTS = ["default", "near"] as const;
export type SortId = (typeof SORTS)[number];
export const SORT_LABEL: Record<SortId, string> = { default: "기본 순", near: "가까운 순" };

/**
 * 쓸 수 있는 좌표인가: 우리나라 안의 위도(33~39) · 경도(124~132)만 받는다.
 * 위도와 경도가 뒤바뀐 값을 걸러 낸다. DB 의 stores_point_ok · _okc_point_ok 와 같은 범위다
 */
export function validPoint(lat: unknown, lng: unknown): boolean {
  return typeof lat === "number" && typeof lng === "number" && lat >= 33 && lat <= 39 && lng >= 124 && lng <= 132;
}

/** 가게의 좌표. 없거나 범위를 벗어나면 null */
export function storePoint(s: { lat?: number | null; lng?: number | null }): Point | null {
  return validPoint(s.lat, s.lng) ? { lat: s.lat as number, lng: s.lng as number } : null;
}

const EARTH_M = 6371000;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** 두 곳 사이의 직선거리(m). 지구를 공으로 보고 잰다 (길을 따라 걷는 거리는 이보다 길다) */
export function distanceMeters(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * 거리 글자: 1km 안쪽은 10m 단위("350m"), 그 위는 소수 한 자리("1.4km"), 10km 부터는 소수 없이("12km").
 * 아주 가까워도 "0m"라고 하지 않고 "10m"라고 한다. 잴 수 없는 값은 빈 글자
 */
export function distanceLabel(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return "";
  const m = Math.max(10, Math.round(meters / 10) * 10);
  if (m < 1000) return `${m}m`;
  const km = Math.round(meters / 100) / 10;
  return km < 10 ? `${km.toFixed(1)}km` : `${Math.round(meters / 1000)}km`;
}

/**
 * 가까운 순: 좌표가 있는 가게를 가까운 것부터 놓고, 좌표가 없는 가게는 원래 순서대로 맨 뒤에 둔다.
 * 가게마다 거리(m)를 함께 준다 (좌표가 없으면 null). 거리가 같으면 원래 순서를 지킨다
 */
export function byDistance<T extends { lat?: number | null; lng?: number | null }>(stores: T[], here: Point): { store: T; meters: number | null }[] {
  const rows = stores.map((store, i) => {
    const p = storePoint(store);
    return { store, meters: p ? distanceMeters(here, p) : null, i };
  });
  rows.sort((a, b) => (a.meters === null ? (b.meters === null ? a.i - b.i : 1) : b.meters === null ? -1 : a.meters - b.meters || a.i - b.i));
  return rows.map(({ store, meters }) => ({ store, meters }));
}

/**
 * 목록에 놓을 줄. 내 자리(here)가 있으면 가까운 순으로 놓고 가게마다 거리 글자를 붙인다.
 * 없으면(기본 순) 받은 순서 그대로, 거리 없이 둔다. 좌표가 없는 가게의 거리는 null
 */
export function storeRows<T extends { lat?: number | null; lng?: number | null }>(stores: T[], here: Point | null): { store: T; distance: string | null }[] {
  if (!here) return stores.map((store) => ({ store, distance: null }));
  return byDistance(stores, here).map(({ store, meters }) => ({ store, distance: meters === null ? null : distanceLabel(meters) }));
}

/** 위치를 쓰지 못한 까닭: 허용하지 않음 · 지금 못 찾음 · 이 브라우저는 위치를 모름 */
export type NearProblem = "denied" | "unavailable" | "unsupported";

/** 브라우저가 알려 준 실패 번호(GeolocationPositionError.code)를 까닭으로 바꾼다. 1 은 허용하지 않음, 2(못 찾음) · 3(시간 초과)은 지금 못 찾음 */
export function nearProblem(code: number): Exclude<NearProblem, "unsupported"> {
  return code === 1 ? "denied" : "unavailable";
}

/** 가까운 순을 눌렀을 때 오소리가 건네는 말. on 은 이 기기에서 처음 켰을 때 한 번 */
export const NEAR_MESSAGE: Record<NearProblem | "on", string> = {
  on: "가까운 가게부터 보여 드려요. 내 위치는 어디에도 저장하지 않아요.",
  denied: "위치를 쓸 수 없어요. 휴대폰이나 브라우저 설정에서 위치를 허용해 주세요.",
  unavailable: "지금 위치를 찾지 못했어요. 잠시 뒤 다시 눌러 주세요.",
  unsupported: "이 브라우저에서는 위치를 쓸 수 없어요.",
};

/** 내 자리는 잰 지 2분이 넘으면 다시 잰다 (걸어서 150m쯤 움직였을 시간) */
export const HERE_FRESH_MS = 2 * 60 * 1000;
export function hereIsStale(at: number, now: number): boolean {
  return now - at > HERE_FRESH_MS;
}

/**
 * 카카오 주소 검색 결과의 종류(address_type)가 가게 자리로 쓸 만큼 정확한가.
 * 번지까지 맞은 도로명 주소(ROAD_ADDR) · 지번 주소(REGION_ADDR)만 쓴다.
 * 길 이름(ROAD)이나 동네 이름(REGION)까지만 맞으면 그 길 · 동네의 한가운데가 나와서 거리가 크게 틀린다
 */
export function exactAddress(type: string | undefined): boolean {
  return type === "ROAD_ADDR" || type === "REGION_ADDR";
}

// 번지: "1" · "12-3" · "123번지" (쉼표가 붙어 있어도 번지로 본다)
const LOT = /^\d+(-\d+)?(번지)?,?$/;

/**
 * 주소로 좌표를 찾을 때 차례로 넣어 볼 말.
 * 먼저 적힌 그대로 찾고, 번지 뒤에 층 · 호 · 건물 이름이 붙어 있어서 못 찾으면 번지까지만으로 한 번 더 찾는다.
 * 번지가 없는 말은 줄이지 않는다: 길이나 읍 한가운데를 가게 자리로 삼으면 거리가 크게 틀린다
 */
export function addressCandidates(address: string): string[] {
  const words = address.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const full = words.join(" ");
  const lot = words.findIndex((w, i) => i > 0 && LOT.test(w));
  if (lot < 0 || lot === words.length - 1) return [full];
  return [full, [...words.slice(0, lot), words[lot].replace(/,$/, "")].join(" ")];
}

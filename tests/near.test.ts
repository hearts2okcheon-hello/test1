import { describe, expect, it } from "vitest";
import { NEAR_MESSAGE, SORTS, SORT_LABEL, addressCandidates, byDistance, distanceLabel, distanceMeters, exactAddress, hereIsStale, nearProblem, storePoint, storeRows, validPoint } from "@/lib/near";

// 옥천읍 언저리의 좌표 (시험용 값)
const HERE = { lat: 36.3, lng: 127.57 };

describe("두 곳 사이의 직선거리 (T-NEAR-01)", () => {
  it("같은 곳은 0m", () => {
    expect(distanceMeters(HERE, HERE)).toBe(0);
  });
  it("위도 0.01도는 약 1,112m", () => {
    expect(distanceMeters(HERE, { lat: 36.31, lng: 127.57 })).toBeCloseTo(1112, 0);
  });
  it("경도 0.01도는 옥천의 위도에서 약 896m (위도가 높을수록 짧아진다)", () => {
    const d = distanceMeters(HERE, { lat: 36.3, lng: 127.58 });
    expect(d).toBeGreaterThan(895);
    expect(d).toBeLessThan(897);
  });
  it("어느 쪽에서 재도 같다", () => {
    const there = { lat: 36.3123, lng: 127.5512 };
    expect(distanceMeters(HERE, there)).toBeCloseTo(distanceMeters(there, HERE), 6);
  });
});

describe("거리 글자 (T-NEAR-02)", () => {
  it("1km 안쪽은 10m 단위로", () => {
    expect(distanceLabel(344)).toBe("340m");
    expect(distanceLabel(346)).toBe("350m");
    expect(distanceLabel(994)).toBe("990m");
  });
  it("아주 가까워도 0m 라고 하지 않는다", () => {
    expect(distanceLabel(0)).toBe("10m");
    expect(distanceLabel(4)).toBe("10m");
  });
  it("1km 부터는 소수 한 자리 (스타벅스 앱처럼 1.0km · 1.4km)", () => {
    expect(distanceLabel(996)).toBe("1.0km");
    expect(distanceLabel(1040)).toBe("1.0km");
    expect(distanceLabel(1360)).toBe("1.4km");
    expect(distanceLabel(9940)).toBe("9.9km");
  });
  it("10km 부터는 소수 없이", () => {
    expect(distanceLabel(9960)).toBe("10km");
    expect(distanceLabel(12345)).toBe("12km");
  });
  it("잴 수 없는 값은 빈 글자", () => {
    expect(distanceLabel(Number.NaN)).toBe("");
    expect(distanceLabel(-5)).toBe("");
  });
});

describe("가까운 순으로 놓기 (T-NEAR-03)", () => {
  const stores = [
    { name: "먼 집", lat: 36.34, lng: 127.57 },
    { name: "주소 없는 집", lat: null, lng: null },
    { name: "가까운 집", lat: 36.301, lng: 127.57 },
    { name: "좌표 없는 집", lat: null, lng: null },
    { name: "중간 집", lat: 36.31, lng: 127.57 },
  ];
  it("가까운 가게부터, 좌표가 없는 가게는 원래 순서대로 맨 뒤", () => {
    expect(byDistance(stores, HERE).map((r) => r.store.name)).toEqual(["가까운 집", "중간 집", "먼 집", "주소 없는 집", "좌표 없는 집"]);
  });
  it("가게마다 거리를 함께 준다 (좌표가 없으면 null)", () => {
    const rows = byDistance(stores, HERE);
    expect(rows[0].meters).toBeCloseTo(111, 0);
    expect(rows[3].meters).toBeNull();
  });
  it("거리가 같으면 원래 순서를 지키고, 받은 목록은 바꾸지 않는다", () => {
    const twins = [
      { name: "나", lat: 36.31, lng: 127.57 },
      { name: "가", lat: 36.31, lng: 127.57 },
    ];
    expect(byDistance(twins, HERE).map((r) => r.store.name)).toEqual(["나", "가"]);
    expect(stores[0].name).toBe("먼 집");
  });
});

describe("쓸 수 있는 좌표인가 (T-NEAR-04)", () => {
  it("우리나라 안의 위도 · 경도만 받는다", () => {
    expect(validPoint(36.3, 127.57)).toBe(true);
    expect(validPoint(33.2, 126.5)).toBe(true);
  });
  it("위도와 경도가 뒤바뀐 값, 빈 값, 숫자가 아닌 값은 받지 않는다", () => {
    expect(validPoint(127.57, 36.3)).toBe(false);
    expect(validPoint(null, 127.57)).toBe(false);
    expect(validPoint(36.3, undefined)).toBe(false);
    expect(validPoint(Number.NaN, 127.57)).toBe(false);
    expect(validPoint("36.3", "127.57")).toBe(false);
  });
  it("가게의 좌표를 꺼낸다. 없거나 틀리면 null", () => {
    expect(storePoint({ lat: 36.3, lng: 127.57 })).toEqual({ lat: 36.3, lng: 127.57 });
    expect(storePoint({ lat: null, lng: 127.57 })).toBeNull();
    expect(storePoint({ lat: 127.57, lng: 36.3 })).toBeNull();
    expect(storePoint({})).toBeNull();
  });
});

describe("주소로 좌표를 찾을 때 넣어 볼 말 (T-NEAR-05)", () => {
  it("번지에서 끝나는 주소는 그대로 한 번만", () => {
    expect(addressCandidates("충북 옥천군 옥천읍 중앙로 1")).toEqual(["충북 옥천군 옥천읍 중앙로 1"]);
    expect(addressCandidates("  충북 옥천군   옥천읍 삼양로8길 12-3 ")).toEqual(["충북 옥천군 옥천읍 삼양로8길 12-3"]);
  });
  it("번지 뒤에 층 · 호 · 건물 이름이 붙어 있으면, 못 찾았을 때 번지까지만으로 한 번 더", () => {
    expect(addressCandidates("충북 옥천군 옥천읍 중앙로 1 2층 201호")).toEqual(["충북 옥천군 옥천읍 중앙로 1 2층 201호", "충북 옥천군 옥천읍 중앙로 1"]);
    expect(addressCandidates("충북 옥천군 옥천읍 금구리 123-4 옥천상가")).toEqual(["충북 옥천군 옥천읍 금구리 123-4 옥천상가", "충북 옥천군 옥천읍 금구리 123-4"]);
    expect(addressCandidates("충북 옥천군 옥천읍 중앙로 1, 2층")).toEqual(["충북 옥천군 옥천읍 중앙로 1, 2층", "충북 옥천군 옥천읍 중앙로 1"]);
  });
  it("번지가 없는 말은 줄이지 않는다 (길이나 읍 한가운데를 가게 자리로 삼지 않는다)", () => {
    expect(addressCandidates("옥천역 앞")).toEqual(["옥천역 앞"]);
    expect(addressCandidates("충북 옥천군 옥천읍 중앙로")).toEqual(["충북 옥천군 옥천읍 중앙로"]);
  });
  it("빈 주소는 찾지 않는다", () => {
    expect(addressCandidates("   ")).toEqual([]);
  });
});

describe("주소 검색 결과가 가게 자리로 쓸 만큼 정확한가 (T-NEAR-05)", () => {
  it("번지까지 맞은 주소(도로명 주소 · 지번 주소)만 쓴다", () => {
    expect(exactAddress("ROAD_ADDR")).toBe(true);
    expect(exactAddress("REGION_ADDR")).toBe(true);
  });
  it("길 이름이나 동네 이름까지만 맞은 결과는 쓰지 않는다 (그 길 · 동네의 한가운데가 나온다)", () => {
    expect(exactAddress("ROAD")).toBe(false);
    expect(exactAddress("REGION")).toBe(false);
    expect(exactAddress(undefined)).toBe(false);
    expect(exactAddress("")).toBe(false);
  });
});

describe("목록 순서 고르기 (T-NEAR-06)", () => {
  it("기본 순 · 가까운 순 두 가지", () => {
    expect(SORTS.map((s) => SORT_LABEL[s])).toEqual(["기본 순", "가까운 순"]);
  });
});

describe("목록에 놓을 줄 (T-NEAR-07)", () => {
  const stores = [
    { name: "먼 집", lat: 36.3125, lng: 127.57 },
    { name: "좌표 없는 집", lat: null, lng: null },
    { name: "가까운 집", lat: 36.3031, lng: 127.57 },
  ];
  it("내 자리가 없으면(기본 순) 받은 순서 그대로, 거리 없이", () => {
    expect(storeRows(stores, null)).toEqual([
      { store: stores[0], distance: null },
      { store: stores[1], distance: null },
      { store: stores[2], distance: null },
    ]);
  });
  it("내 자리가 있으면(가까운 순) 가까운 가게부터 놓고 거리 글자를 붙인다", () => {
    expect(storeRows(stores, HERE).map((r) => [r.store.name, r.distance])).toEqual([
      ["가까운 집", "340m"],
      ["먼 집", "1.4km"],
      ["좌표 없는 집", null],
    ]);
  });
  it("빈 목록은 빈 목록", () => {
    expect(storeRows([], HERE)).toEqual([]);
  });
});

describe("위치를 쓰지 못한 까닭 (T-NEAR-08)", () => {
  it("브라우저의 실패 번호 1(허용하지 않음)은 denied, 2(못 찾음) · 3(시간 초과)은 unavailable", () => {
    expect(nearProblem(1)).toBe("denied");
    expect(nearProblem(2)).toBe("unavailable");
    expect(nearProblem(3)).toBe("unavailable");
  });
  it("까닭마다, 그리고 처음 켰을 때 건넬 말이 있다", () => {
    for (const key of ["on", "denied", "unavailable", "unsupported"] as const) expect(NEAR_MESSAGE[key].length).toBeGreaterThan(0);
    expect(NEAR_MESSAGE.on).toContain("저장하지 않아요");
    expect(NEAR_MESSAGE.denied).toContain("허용");
  });
});

describe("내 자리를 다시 잴 때 (T-NEAR-09)", () => {
  const at = 1_000_000;
  it("잰 지 2분이 넘으면 다시 잰다", () => {
    expect(hereIsStale(at, at + 2 * 60 * 1000 + 1)).toBe(true);
  });
  it("2분 안쪽이면 그대로 쓴다", () => {
    expect(hereIsStale(at, at)).toBe(false);
    expect(hereIsStale(at, at + 2 * 60 * 1000)).toBe(false);
  });
});

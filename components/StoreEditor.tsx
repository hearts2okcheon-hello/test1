"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { askDelete } from "@/lib/confirm";
import { formatPhone, kakaoMapUrl } from "@/lib/hours";
import { uploadStoreImage } from "@/lib/images";
import { geocodeAddress, hasKakaoMaps } from "@/lib/kakaoMaps";
import type { Point } from "@/lib/near";
import { PHOTO_CATEGORIES, STORE_CATEGORIES } from "@/lib/signs";
import { createClient } from "@/lib/supabase/client";
import type { PhotoCategory, RegularHours, StoreMenu, StorePhoto, Weekday } from "@/lib/types";
import { AddressSearch } from "./AddressSearch";
import { PhotoPicker } from "./PhotoPicker";
import { SubmitButton, SubmitError, useSubmit } from "./SubmitButton";
import { useToast } from "./Toast";

const DAYS: [Weekday, string][] = [
  ["mon", "월"], ["tue", "화"], ["wed", "수"], ["thu", "목"], ["fri", "금"], ["sat", "토"], ["sun", "일"],
];

type DayRow = { open: boolean; from: string; to: string };
type MenuRow = { key: string; name: string; price: string; photo_url: string | null; file: File | null; preview: string | null };
type PhotoRow = { key: string; category: PhotoCategory; url: string | null; file: File | null; preview: string };

export type StoreEditorValues = {
  storeId: string | null;
  name: string;
  phone: string;
  phonePublic: boolean;
  storePhone: string;
  storePhonePublic: boolean;
  logoUrl: string | null;
  category: string | null;
  neighborhood: string | null;
  intro: string | null;
  address: string | null;
  hours: RegularHours | null;
  menus: StoreMenu[];
  photos: StorePhoto[];
};

function initialDays(hours: RegularHours | null): Record<Weekday, DayRow> {
  const out = {} as Record<Weekday, DayRow>;
  for (const [d] of DAYS) {
    if (!hours) {
      // 처음 등록: 월~토 09~20시, 일요일 휴무로 채워 두고 고치게 한다
      out[d] = { open: d !== "sun", from: "09:00", to: "20:00" };
    } else {
      const r = hours[d]?.[0];
      out[d] = r ? { open: true, from: r[0], to: r[1] } : { open: false, from: "09:00", to: "20:00" };
    }
  }
  return out;
}

const INPUT = "min-h-14 w-full min-w-0 rounded-2xl border-2 border-line bg-white px-3.5 text-lg";

const CUSTOM_CATEGORY = "__custom";

/** 가게 등록·수정 화면 하나로 쓴다. 순서는 가게 페이지와 같고, 번호는 보이는 구역대로 매긴다 */
export function StoreEditor({ initial }: { initial: StoreEditorValues }) {
  const router = useRouter();
  const { node, show } = useToast();
  const submit = useSubmit();
  const [storeId, setStoreId] = useState(initial.storeId);
  const registering = initial.storeId === null;
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(formatPhone(initial.phone));
  const [phonePublic, setPhonePublic] = useState(initial.phonePublic);
  const [storePhone, setStorePhone] = useState(formatPhone(initial.storePhone));
  const [storePhonePublic, setStorePhonePublic] = useState(initial.storePhonePublic);
  const [category, setCategory] = useState(initial.category ?? "");
  const [customCategory, setCustomCategory] = useState(false);
  const [neighborhood, setNeighborhood] = useState(initial.neighborhood ?? "");
  const [firstPost, setFirstPost] = useState("");
  const [intro, setIntro] = useState(initial.intro ?? "");
  const [address, setAddress] = useState(initial.address ?? "");
  const [days, setDays] = useState(() => initialDays(initial.hours));
  const [menus, setMenus] = useState<MenuRow[]>(() =>
    initial.menus.map((m) => ({ key: m.id, name: m.name, price: m.price === null ? "" : String(m.price), photo_url: m.photo_url, file: null, preview: m.photo_url })),
  );
  const [photos, setPhotos] = useState<PhotoRow[]>(() =>
    initial.photos.map((p) => ({ key: p.id, category: p.category, url: p.url, file: null, preview: p.url })),
  );
  const [galleryTab, setGalleryTab] = useState<PhotoCategory>("store");
  const [logoUrl, setLogoUrl] = useState(initial.logoUrl);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const keyRef = useRef(0);
  const nextKey = () => `new-${keyRef.current++}`;
  // 주소의 좌표 (가까운 순 · 거리 표시에 쓴다 — ADR-041). 주소를 고르거나 칸을 떠날 때 찾아 두고, 저장할 때 함께 보낸다
  const located = useRef<{ address: string; point: Point | null } | null>(null);
  const addressNow = useRef(address);
  addressNow.current = address;
  const [noPlace, setNoPlace] = useState(false);

  /** 주소의 좌표를 찾는다 (번지까지 맞은 주소만). 같은 주소는 다시 찾지 않는다. 못 찾으면 주소 칸 아래에 알린다 (저장은 막지 않는다) */
  async function locate(text: string): Promise<Point | null> {
    const a = text.trim();
    if (!a) return null;
    if (located.current?.address !== a) located.current = { address: a, point: await geocodeAddress(a) };
    const { point } = located.current;
    // 찾는 사이에 주소를 또 고쳤으면 그 결과는 알리지 않는다
    if (addressNow.current.trim() === a) setNoPlace(hasKakaoMaps && !point);
    return point;
  }

  function setDay(d: Weekday, patch: Partial<DayRow>) {
    setDays((cur) => ({ ...cur, [d]: { ...cur[d], ...patch } }));
  }

  function copyMonday() {
    setDays((cur) => {
      const next = { ...cur };
      for (const [d] of DAYS) if (next[d].open) next[d] = { ...next[d], from: cur.mon.from, to: cur.mon.to };
      return next;
    });
  }

  function setMenu(key: string, patch: Partial<MenuRow>) {
    setMenus((cur) => cur.map((m) => (m.key === key ? { ...m, ...patch } : m)));
  }

  function save() {
    if (submit.locked) return;
    if (!name.trim()) return show("가게 이름을 써 주세요.", "think");
    if (phone.replace(/\D/g, "").length < 9) return show("전화번호를 다시 확인해 주세요.", "think");
    if (storePhone.trim() && storePhone.replace(/\D/g, "").length < 9) return show("가게 번호를 다시 확인해 주세요. 없으면 비워 두세요.", "think");
    if (!DAYS.some(([d]) => days[d].open)) return show("영업하는 요일을 하루 이상 넣어 주세요.", "think");
    if (menus.some((m) => !m.name.trim())) return show("메뉴 이름을 써 주세요. 필요 없는 칸은 지워 주세요.", "think");

    const hours: RegularHours = {};
    for (const [d] of DAYS) hours[d] = days[d].open ? [[days[d].from, days[d].to]] : null;

    const fields = {
      p_name: name.trim(),
      p_phone: phone,
      p_phone_public: phonePublic,
      p_store_phone: storePhone.trim() || null,
      p_store_phone_public: storePhonePublic,
      p_regular_hours: hours,
      p_category: category || null,
      p_neighborhood: neighborhood.trim() || null,
      p_intro: intro.trim() || null,
      p_address: address.trim() || null,
    };

    // 저장이 끝나면 버튼에 완료가 잠깐 보인 뒤 옮겨 간다: 등록은 내 가게로, 고치기는 가게 화면으로 (ADR-028)
    let savedId = "";
    submit.run(
      async () => {
        const supabase = createClient();
        // 주소의 좌표를 함께 보낸다. 못 찾았으면 비워 보낸다 (주소가 그대로면 DB 에 있던 좌표가 남는다)
        const point = fields.p_address ? await locate(fields.p_address) : null;
        const place = { p_lat: point?.lat ?? null, p_lng: point?.lng ?? null };
        let id = storeId;
        if (id) {
          const { error } = await supabase.rpc("update_store_profile", { p_store_id: id, ...fields, ...place });
          if (error) throw error;
        } else {
          const { data, error } = await supabase.rpc("register_store", { ...fields, ...place });
          if (error) throw error;
          id = data as string;
          // 사진에서 실패해도 다시 누르면 새 가게가 아니라 수정이 된다
          setStoreId(id);
        }
        const targetId = id;
        savedId = id;

        const savedMenus = await Promise.all(
          menus.map(async (m) => ({
            name: m.name.trim(),
            price: m.price === "" ? null : Number(m.price),
            photo_url: m.file ? await uploadStoreImage(supabase, targetId, m.file) : m.photo_url,
          })),
        );
        const savedPhotos = await Promise.all(
          photos.map(async (p) => ({
            category: p.category,
            url: p.file ? await uploadStoreImage(supabase, targetId, p.file) : p.url,
          })),
        );
        const { error: mediaError } = await supabase.rpc("save_store_media", { p_store_id: targetId, p_menus: savedMenus, p_photos: savedPhotos });
        if (mediaError) throw mediaError;

        const savedLogo = logoFile ? await uploadStoreImage(supabase, targetId, logoFile) : logoUrl;
        if (savedLogo !== initial.logoUrl) {
          const { error: logoError } = await supabase.rpc("set_store_logo", { p_store_id: targetId, p_url: savedLogo });
          if (logoError) throw logoError;
        }

        if (registering && firstPost.trim()) {
          const { error } = await supabase.rpc("save_store_post", { p_store_id: targetId, p_body: firstPost.trim() });
          if (error) throw error;
        }
      },
      {
        then: () => {
          router.push(registering ? "/owner/store" : `/stores/${savedId}`);
          router.refresh();
        },
      },
    );
  }

  const tabPhotos = photos.filter((p) => p.category === galleryTab);
  let sectionNo = 0;
  const nextNo = () => ++sectionNo;

  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {registering ? (
        <Link href="/owner" className="flex min-h-12 w-fit items-center gap-1.5 rounded-2xl border-2 border-line bg-card px-3.5 text-base font-bold">
          <span aria-hidden>‹</span> 뒤로
        </Link>
      ) : (
        <button type="button" onClick={() => router.back()} className="flex min-h-12 w-fit items-center gap-1.5 rounded-2xl border-2 border-line bg-card px-3.5 text-base font-bold">
          <span aria-hidden>‹</span> 뒤로
        </button>
      )}

      <header className="flex items-center gap-2.5">
        <div className="flex flex-1 flex-col gap-0.5">
          <h1 className="font-display text-[26px] leading-tight font-normal">{registering ? "우리 가게 등록하기" : "가게 정보 고치기"}</h1>
          <p className="text-base text-muted">{registering ? "카카오 계정으로 들어왔어요." : "언제든 다시 고칠 수 있어요."}</p>
        </div>
      </header>

      <Section n={nextNo()} title="가게 이름 · 카테고리 · 동네 태그">
        <div className="flex items-center gap-3">
          <label className="flex size-[84px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-line-strong bg-cream text-center font-display text-3xl">
            {logoPreview ?? logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={(logoPreview ?? logoUrl)!} alt="가게 프로필 사진" className="size-full object-cover" />
            ) : (
              <span aria-hidden>{name.trim().charAt(0) || "+"}</span>
            )}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="가게 프로필 사진 고르기"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setLogoFile(f);
                  setLogoPreview(URL.createObjectURL(f));
                }
                e.target.value = "";
              }}
            />
          </label>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-lg font-bold">가게 프로필 사진 <span className="font-sans text-sm font-normal text-muted">(선택)</span></span>
            <span className="text-sm leading-normal text-muted">동그라미를 눌러 고르세요. 가게 이름 앞 동그라미에 보여요. 안 올리면 가게 이름 첫 글자가 보여요.</span>
            {(logoPreview || logoUrl) && (
              <button
                type="button"
                onClick={() => {
                  setLogoFile(null);
                  setLogoPreview(null);
                  setLogoUrl(null);
                }}
                className="min-h-11 w-fit rounded-xl px-1 text-base font-bold text-danger"
              >
                사진 빼기
              </button>
            )}
          </span>
        </div>
        <Field label="가게 이름" required>
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="예: 대박 맛집 카페" className={INPUT} />
        </Field>
        <Field label="카테고리">
          <select
            value={customCategory ? CUSTOM_CATEGORY : category}
            onChange={(e) => {
              const custom = e.target.value === CUSTOM_CATEGORY;
              setCustomCategory(custom);
              setCategory(custom ? "" : e.target.value);
            }}
            className={INPUT}
          >
            <option value="">골라 주세요</option>
            {[...new Set([...STORE_CATEGORIES, ...(initial.category ? [initial.category] : [])])].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
            <option value={CUSTOM_CATEGORY}>직접 적기</option>
          </select>
        </Field>
        {customCategory && (
          <input aria-label="카테고리 직접 적기" autoFocus value={category} maxLength={20} onChange={(e) => setCategory(e.target.value)} placeholder="예: 꽃집" className={INPUT} />
        )}
        <Field label="동네 태그">
          <input value={neighborhood} maxLength={30} onChange={(e) => setNeighborhood(e.target.value)} placeholder="예: 구읍 사랑방" className={INPUT} />
        </Field>
        <Field label="전화번호" required hint="사장님 휴대폰 번호예요. 옥천신문이 확인 연락할 때 써요.">
          <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} placeholder="010-0000-0000" className={INPUT} />
        </Field>
        <PublicSwitch label="사장님 전화번호" on={phonePublic} onChange={setPhonePublic} />
        <Field label="가게 번호 (선택)" hint="가게 전화가 따로 있으면 적어 주세요. 없으면 비워 두세요.">
          <input type="tel" inputMode="tel" value={storePhone} onChange={(e) => setStorePhone(formatPhone(e.target.value))} placeholder="043-000-0000" className={INPUT} />
        </Field>
        {storePhone.trim() !== "" && <PublicSwitch label="가게 번호" on={storePhonePublic} onChange={setStorePhonePublic} />}
      </Section>

      {registering && (
        <Section n={nextNo()} title="실시간 사장님 소식 & 공지" optional>
          <p className="text-base text-muted">손님께 전할 첫 소식이 있으면 써 주세요. 사진은 등록한 뒤에 소식을 올릴 때 넣을 수 있어요.</p>
          <textarea value={firstPost} maxLength={500} rows={3} onChange={(e) => setFirstPost(e.target.value)} placeholder="예: 오늘 갓 만든 떡볶이 나왔어요!" className={`${INPUT} py-3`} />
        </Section>
      )}

      <Section n={nextNo()} title="소개글" optional>
        <p className="text-base text-muted">주민 댓글은 가게 페이지에서 소개글 아래에 달려요.</p>
        <textarea value={intro} maxLength={500} rows={3} onChange={(e) => setIntro(e.target.value)} placeholder="예: 이웃들과 소소한 정을 나누는 분식집입니다." className={`${INPUT} py-3`} />
      </Section>

      <Section n={nextNo()} title="대표 메뉴 & 가격" optional>
        {menus.map((m) => (
          <div key={m.key} className="flex items-start gap-2.5 rounded-[18px] border-2 border-line bg-white p-2.5">
            <PhotoPicker
              preview={m.preview}
              label="메뉴 사진"
              onPick={(file) => setMenu(m.key, { file, preview: URL.createObjectURL(file) })}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <input aria-label="메뉴 이름" value={m.name} maxLength={40} onChange={(e) => setMenu(m.key, { name: e.target.value })} placeholder="메뉴 이름" className="min-h-12 w-full rounded-xl border-2 border-line px-3 text-lg" />
              <span className="flex items-center gap-1.5">
                <input aria-label="가격" inputMode="numeric" value={m.price} onChange={(e) => setMenu(m.key, { price: e.target.value.replace(/\D/g, "").slice(0, 7) })} placeholder="가격" className="min-h-12 w-full min-w-0 rounded-xl border-2 border-line px-3 text-lg" />
                <span className="text-lg">원</span>
              </span>
              <button
                type="button"
                onClick={async () => {
                  if (await askDelete({ detail: m.name.trim() ? `메뉴 "${m.name.trim()}"` : "이 메뉴 칸" })) setMenus((cur) => cur.filter((x) => x.key !== m.key));
                }}
                className="min-h-11 self-end rounded-xl px-2 text-base font-bold text-danger"
              >
                이 메뉴 지우기
              </button>
            </div>
          </div>
        ))}
        <AddButton onClick={() => setMenus((cur) => [...cur, { key: nextKey(), name: "", price: "", photo_url: null, file: null, preview: null }])}>메뉴 더하기</AddButton>
      </Section>

      <Section n={nextNo()} title="위치 & 바로 연결" optional>
        <Field label="도로명 주소" hint="직접 적거나, 아래 버튼으로 찾아 누르면 주소가 들어와요. 손님이 지도를 누르면 카카오맵에서 이 주소를 찾아 주고, 손님과 가게 사이의 거리도 이 주소로 재요.">
          <input
            value={address}
            maxLength={100}
            onChange={(e) => {
              setAddress(e.target.value);
              setNoPlace(false);
            }}
            onBlur={() => void locate(address)}
            placeholder="예: 충북 옥천군 옥천읍 중앙로 1"
            className={INPUT}
          />
        </Field>
        {noPlace && (
          <p role="status" className="text-base leading-normal font-bold text-danger">
            이 주소로는 가게의 정확한 위치를 찾지 못했어요. 번지까지 적거나, 아래 버튼으로 주소를 찾아 고르면 지도와 거리가 정확해져요.
          </p>
        )}
        <AddressSearch
          onPick={(picked) => {
            setAddress(picked);
            setNoPlace(false);
            void locate(picked);
          }}
        />
        {address.trim() && (
          <a href={kakaoMapUrl(address)} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-2xl border-2 border-line bg-white text-base font-bold">
            카카오맵에서 위치 확인하기
          </a>
        )}
      </Section>

      <Section n={nextNo()} title="운영 날짜 & 영업시간" required>
        <p className="text-base text-muted">쉬는 요일은 눌러서 &ldquo;휴무&rdquo;로 바꿔 주세요. 영업중·영업종료·정기휴일은 이 시간으로 자동 표시돼요.</p>
        {DAYS.map(([d, label]) => (
          <div key={d} className="flex flex-wrap items-center gap-2">
            <span className="w-6 text-lg font-bold">{label}</span>
            <button
              type="button"
              aria-pressed={days[d].open}
              onClick={() => setDay(d, { open: !days[d].open })}
              className={`min-h-12 w-[68px] rounded-xl border-2 text-base font-bold ${days[d].open ? "border-sage-deep bg-sage-soft" : "border-yellow-deep bg-yellow-soft"}`}
            >
              {days[d].open ? "영업" : "휴무"}
            </button>
            {days[d].open && (
              <span className="flex w-full items-center gap-1 pb-1">
                <input aria-label={`${label}요일 여는 시간`} type="time" value={days[d].from} onChange={(e) => setDay(d, { from: e.target.value })} className="min-h-12 w-full min-w-0 rounded-xl border-2 border-line bg-white px-1 text-base" />
                <span aria-hidden>~</span>
                <input aria-label={`${label}요일 닫는 시간`} type="time" value={days[d].to} onChange={(e) => setDay(d, { to: e.target.value })} className="min-h-12 w-full min-w-0 rounded-xl border-2 border-line bg-white px-1 text-base" />
              </span>
            )}
          </div>
        ))}
        {days.mon.open && (
          <button type="button" onClick={copyMonday} className="min-h-12 rounded-2xl border-2 border-line bg-white text-base font-bold">
            월요일 시간을 다른 요일에도 넣기
          </button>
        )}
      </Section>

      {/* 가게 화면의 "사진 고치기"가 이 칸으로 바로 온다 (#photos) */}
      <Section n={nextNo()} title="사진 갤러리" optional id="photos">
        <p className="text-base text-muted">대표 메뉴나 가게 분위기 사진을 올려 주세요. 앞에서부터 3장이 가게 목록의 가게 이름 아래에 보여요. (없으면 메뉴 사진이 보여요)</p>
        <div role="tablist" aria-label="사진 종류" className="flex gap-1.5">
          {PHOTO_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={galleryTab === c.id}
              onClick={() => setGalleryTab(c.id)}
              className={`min-h-12 flex-1 rounded-2xl border-2 text-base font-bold ${galleryTab === c.id ? "border-ink bg-yellow" : "border-line bg-white"}`}
            >
              {c.label} {photos.filter((p) => p.category === c.id).length}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {tabPhotos.map((p) => (
            <div key={p.key} className="relative aspect-square overflow-hidden rounded-xl border-2 border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt="" className="size-full object-cover" />
              <button
                type="button"
                aria-label="이 사진 지우기"
                onClick={async () => {
                  if (await askDelete({ detail: "이 사진이 빠져요." })) setPhotos((cur) => cur.filter((x) => x.key !== p.key));
                }}
                className="absolute top-1 right-1 flex size-9 items-center justify-center rounded-full border-2 border-line bg-card text-lg font-bold"
              >
                ×
              </button>
            </div>
          ))}
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-dashed border-line-strong bg-cream text-center text-sm font-bold">
            <span aria-hidden className="text-3xl leading-none">+</span>
            사진 더하기
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                setPhotos((cur) => [...cur, ...files.map((file) => ({ key: nextKey(), category: galleryTab, url: null, file, preview: URL.createObjectURL(file) }))]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </Section>

      <div className="sticky bottom-0 -mx-[18px] flex flex-col gap-2 bg-paper px-[18px] pt-2 pb-[max(14px,env(safe-area-inset-bottom))]">
        <SubmitError message={submit.error} />
        <div className="flex gap-2">
          {!registering && (
            <button type="button" onClick={() => router.back()} className="min-h-16 shrink-0 rounded-[22px] border-2 border-line bg-card px-4 text-lg font-bold">
              취소
            </button>
          )}
          {/* 처음 등록하는 화면은 버튼 이름을 그대로 둔다 (등록하고 마을방송에 올리기 → 등록하는 중… → 등록했어요!) */}
          <SubmitButton
            kind={registering ? "register" : "save"}
            idleLabel={registering ? "등록하고 마을방송에 올리기" : undefined}
            phase={submit.phase}
            className="min-h-16 flex-1 rounded-[22px] font-display text-[21px]"
          />
        </div>
      </div>
      {node}
    </form>
  );
}

function Section({ n, title, optional, required, id, children }: { n: number; title: string; optional?: boolean; required?: boolean; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-4 flex-col gap-3 rounded-[22px] border-2 border-line bg-card px-3.5 py-4">
      <h2 className="font-display text-[21px] leading-snug font-normal">
        {n}. {title}
        {optional && <span className="ml-1.5 font-sans text-sm text-muted">(선택)</span>}
        {required && <span className="ml-1.5 font-sans text-sm font-bold text-danger">(필수)</span>}
      </h2>
      {children}
    </section>
  );
}

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-lg font-bold">
        {label}
        {required && <span className="ml-1 text-sm text-danger">필수</span>}
      </span>
      {children}
      {hint && <span className="text-sm leading-normal text-muted">{hint}</span>}
    </label>
  );
}

function AddButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-14 rounded-2xl border-2 border-dashed border-line-strong bg-cream text-lg font-bold">
      + {children}
    </button>
  );
}

/** 번호를 가게 페이지에 보일지 고르는 두 칸 버튼 */
function PublicSwitch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  const cell = (active: boolean) => `min-h-14 rounded-2xl border-2 text-lg font-bold ${active ? "border-sage-deep bg-sage-soft text-sage-deep" : "border-transparent text-muted"}`;
  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-label={`${label} 공개 여부`} className="grid grid-cols-2 gap-1.5 rounded-[20px] bg-sand p-1.5">
        <button type="button" aria-pressed={on} onClick={() => onChange(true)} className={cell(on)}>
          공개
        </button>
        <button type="button" aria-pressed={!on} onClick={() => onChange(false)} className={cell(!on)}>
          비공개
        </button>
      </div>
      <span className="text-base leading-normal text-muted">
        {on ? `${label}가 가게 페이지에 보이고, 손님이 눌러서 전화할 수 있어요.` : `${label}는 손님에게 보이지 않아요. 옥천신문 확인 연락에만 써요.`}
      </span>
    </div>
  );
}

-- 가게 좌표 (ADR-041): 가까운 순 정렬과 거리 표시에 쓰는 위도 · 경도.
-- 주소를 저장할 때 화면이 카카오 주소 검색으로 찾은 좌표를 함께 보낸다 (lib/kakaoMaps.ts).
-- 손님의 위치는 여기에 오지 않는다: 거리는 손님 기기에서만 계산한다 (components/useNearby.ts).
--
-- 옛 화면(좌표를 보내지 않는 화면)과도 맞는다: 새 인자는 모두 기본값이 null 이다.
--   · 주소가 그대로면 좌표를 보내지 않아도 있던 좌표가 남는다
--   · 주소가 바뀌었는데 좌표가 없으면 옛 좌표를 지운다 (틀린 거리를 보여 주지 않는다)
--   · 틀린 좌표(한쪽만 · 우리나라 밖 · 위도와 경도가 뒤바뀜)는 버리고 나머지는 그대로 저장한다

alter table stores
  add column lat double precision,
  add column lng double precision;

-- 둘 다 있거나 둘 다 없다. 우리나라 범위(위도 33~39 · 경도 124~132) 밖은 적지 못한다.
-- "is not null"을 따로 적는다: 한쪽이 비면 between 이 null 이 되고, null 인 check 는 통과해 버린다
alter table stores add constraint stores_point_ok
  check ((lat is null and lng is null) or (lat is not null and lng is not null and lat between 33 and 39 and lng between 124 and 132));

create function _okc_point_ok(p_lat double precision, p_lng double precision)
returns boolean
language sql
immutable
as $$
  select p_lat is not null and p_lng is not null and p_lat between 33 and 39 and p_lng between 124 and 132
$$;
revoke execute on function _okc_point_ok(double precision, double precision) from public, anon, authenticated;

-- ── 가게 목록: 좌표를 함께 준다 (맨 끝에 붙여서 앞의 칸 순서는 그대로다) ──────────
-- get_store_detail · get_owner_home 은 이 함수의 줄을 그대로 담으므로 좌표가 함께 간다
drop function get_store_signs(text);
create function get_store_signs(p_category text default null)
returns table (
  store_id uuid, name text, category text, address text, regular_hours jsonb,
  sign text, source text, at_time time, memo text, signed_at timestamptz, notice_id uuid, report_kind text, agree_count int,
  neighborhood text, schedule_status text, schedule_basis text, listed boolean, cover_url text, logo_url text, card_photos jsonb,
  lat double precision, lng double precision
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.name, s.category, s.address, s.regular_hours,
         c.sign, c.source, c.at_time, c.memo, c.signed_at, c.notice_id, c.report_kind, c.agree_count,
         s.neighborhood, st.status, st.basis,
         (st.status = 'open' or c.sign <> 'none'),
         (select p.url from store_photos p where p.store_id = s.id order by p.sort, p.created_at limit 1),
         s.logo_url,
         coalesce((
           select jsonb_agg(y.url) from (
             select x.url from (
               select p.url, 0 as grp, p.sort, p.created_at from store_photos p where p.store_id = s.id
               union all
               select m.photo_url, 1, m.sort, null from store_menus m where m.store_id = s.id and m.photo_url is not null
             ) x order by x.grp, x.sort, x.created_at limit 4
           ) y
         ), '[]'::jsonb),
         s.lat, s.lng
    from stores s
    cross join lateral current_sign(s.id) c
    cross join lateral okc_schedule_status(s.id) st
   where p_category is null or s.category = p_category
   order by (c.sign = 'none'), c.signed_at desc nulls last, s.name
$$;
grant execute on function get_store_signs(text) to anon, authenticated, service_role;

-- ── 사장님: 가게 등록 ──────────────────────────────────────────────────────────
drop function register_store(text, text, jsonb, text, text, text, text, boolean, text, boolean);
create function register_store(
  p_name text, p_phone text, p_regular_hours jsonb,
  p_category text default null, p_neighborhood text default null, p_intro text default null, p_address text default null,
  p_phone_public boolean default false, p_store_phone text default null, p_store_phone_public boolean default false,
  p_lat double precision default null, p_lng double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code owner_codes;
  v_id uuid;
  v_store_phone text := case when btrim(coalesce(p_store_phone, '')) = '' then null else _okc_normalize_phone(p_store_phone) end;
  v_address text := nullif(btrim(p_address), '');
  -- 주소가 있고 좌표가 맞을 때만 좌표를 적는다
  v_point boolean := v_address is not null and _okc_point_ok(p_lat, p_lng);
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  select c.* into v_code
    from owner_code_members m join owner_codes c on c.id = m.code_id
   where m.user_id = auth.uid()
   order by m.created_at desc limit 1
     for update of c;

  if v_code.id is null then
    if okc_is_anonymous() then
      raise exception 'LOGIN_REQUIRED';
    end if;
    if exists (select 1 from store_members where user_id = auth.uid()) then
      raise exception 'ALREADY_REGISTERED';
    end if;
  elsif v_code.store_id is not null then
    raise exception 'ALREADY_REGISTERED';
  end if;
  perform _okc_check_store_fields(p_name, p_phone, p_intro, p_regular_hours);

  insert into stores (name, category, neighborhood, phone, phone_public, store_phone, store_phone_public, intro, address, regular_hours, lat, lng)
  values (btrim(p_name), nullif(btrim(p_category), ''), nullif(btrim(p_neighborhood), ''),
          _okc_normalize_phone(p_phone), coalesce(p_phone_public, false),
          v_store_phone, v_store_phone is not null and coalesce(p_store_phone_public, false),
          nullif(btrim(p_intro), ''), v_address, p_regular_hours,
          case when v_point then p_lat end, case when v_point then p_lng end)
  returning id into v_id;

  insert into profiles (id, role) values (auth.uid(), 'owner') on conflict (id) do nothing;
  if v_code.id is not null then
    update owner_codes set store_id = v_id where id = v_code.id;
    insert into store_members (store_id, user_id)
    select v_id, m.user_id from owner_code_members m where m.code_id = v_code.id;
  else
    insert into store_members (store_id, user_id) values (v_id, auth.uid());
  end if;

  insert into events (name, store_id) values ('store_registered', v_id);
  return v_id;
end;
$$;
revoke execute on function register_store(text, text, jsonb, text, text, text, text, boolean, text, boolean, double precision, double precision) from public, anon;
grant execute on function register_store(text, text, jsonb, text, text, text, text, boolean, text, boolean, double precision, double precision) to authenticated, service_role;

-- ── 사장님 · 옥천신문: 가게 정보 고치기 ────────────────────────────────────────
drop function update_store_profile(uuid, text, text, jsonb, text, text, text, text, boolean, text, boolean);
create function update_store_profile(
  p_store_id uuid, p_name text, p_phone text, p_regular_hours jsonb,
  p_category text default null, p_neighborhood text default null, p_intro text default null, p_address text default null,
  p_phone_public boolean default null, p_store_phone text default null, p_store_phone_public boolean default false,
  p_lat double precision default null, p_lng double precision default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store_phone text := case when btrim(coalesce(p_store_phone, '')) = '' then null else _okc_normalize_phone(p_store_phone) end;
  v_address text := nullif(btrim(p_address), '');
  v_point boolean := _okc_point_ok(p_lat, p_lng);
begin
  perform _okc_actor_source(p_store_id);
  perform _okc_check_store_fields(p_name, p_phone, p_intro, p_regular_hours);
  update stores
     set name = btrim(p_name),
         phone = _okc_normalize_phone(p_phone),
         phone_public = coalesce(p_phone_public, phone_public),
         store_phone = v_store_phone,
         store_phone_public = v_store_phone is not null and coalesce(p_store_phone_public, false),
         regular_hours = p_regular_hours,
         category = nullif(btrim(p_category), ''),
         neighborhood = nullif(btrim(p_neighborhood), ''),
         intro = nullif(btrim(p_intro), ''),
         -- 좌표: 주소가 없으면 없다 → 맞는 좌표가 왔으면 그것 → 주소가 그대로면 있던 것 → 주소만 바뀌었으면 지운다
         lat = case when v_address is null then null when v_point then p_lat when v_address is not distinct from address then lat end,
         lng = case when v_address is null then null when v_point then p_lng when v_address is not distinct from address then lng end,
         address = v_address
   where id = p_store_id;
end;
$$;
revoke execute on function update_store_profile(uuid, text, text, jsonb, text, text, text, text, boolean, text, boolean, double precision, double precision) from public, anon;
grant execute on function update_store_profile(uuid, text, text, jsonb, text, text, text, text, boolean, text, boolean, double precision, double precision) to authenticated, service_role;

-- ── 옥천신문: 가게 대리 등록 · 고치기 ──────────────────────────────────────────
drop function admin_register_store(text, text, text, jsonb, boolean, text, boolean);
drop function admin_upsert_store(text, text, text, jsonb, boolean, uuid);

create function admin_upsert_store(
  p_name text, p_category text default null, p_address text default null, p_regular_hours jsonb default null,
  p_is_pilot boolean default true, p_store_id uuid default null,
  p_lat double precision default null, p_lng double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_address text := nullif(btrim(p_address), '');
  v_point boolean := _okc_point_ok(p_lat, p_lng);
begin
  if not okc_is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception 'INVALID_NAME';
  end if;

  if p_store_id is null then
    insert into stores (name, category, address, regular_hours, is_pilot, lat, lng)
    values (btrim(p_name), nullif(btrim(p_category), ''), v_address,
            p_regular_hours, coalesce(p_is_pilot, true),
            case when v_address is not null and v_point then p_lat end,
            case when v_address is not null and v_point then p_lng end)
    returning id into v_id;
  else
    update stores
       set name = btrim(p_name),
           category = nullif(btrim(p_category), ''),
           lat = case when v_address is null then null when v_point then p_lat when v_address is not distinct from address then lat end,
           lng = case when v_address is null then null when v_point then p_lng when v_address is not distinct from address then lng end,
           address = v_address,
           regular_hours = p_regular_hours,
           is_pilot = coalesce(p_is_pilot, is_pilot)
     where id = p_store_id
    returning id into v_id;
    if v_id is null then
      raise exception 'NOT_FOUND';
    end if;
  end if;
  return v_id;
end;
$$;
revoke execute on function admin_upsert_store(text, text, text, jsonb, boolean, uuid, double precision, double precision) from public, anon;
grant execute on function admin_upsert_store(text, text, text, jsonb, boolean, uuid, double precision, double precision) to authenticated, service_role;

create function admin_register_store(
  p_name text, p_category text default null, p_address text default null, p_regular_hours jsonb default null,
  p_is_pilot boolean default true, p_phone text default null, p_phone_public boolean default false,
  p_lat double precision default null, p_lng double precision default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not okc_is_admin() or okc_is_anonymous() then
    raise exception 'NOT_ADMIN';
  end if;
  v_id := admin_upsert_store(p_name, p_category, p_address, p_regular_hours, p_is_pilot, null, p_lat, p_lng);
  if nullif(btrim(p_phone), '') is not null then
    update stores set phone = _okc_normalize_phone(p_phone), phone_public = coalesce(p_phone_public, false) where id = v_id;
  end if;
  return jsonb_build_object('store_id', v_id);
end;
$$;
revoke execute on function admin_register_store(text, text, text, jsonb, boolean, text, boolean, double precision, double precision) from public, anon;
grant execute on function admin_register_store(text, text, text, jsonb, boolean, text, boolean, double precision, double precision) to authenticated, service_role;

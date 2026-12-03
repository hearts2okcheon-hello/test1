-- 가게 좌표: 가까운 순 정렬과 거리 표시에 쓰는 위도 · 경도 (ADR-041, test.md T-NEAR-10 ~ 16)
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a2', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'owner@test.local'),
  ('00000000-0000-0000-0000-0000000000d2', 'other@test.local');
insert into profiles (id, role) values ('00000000-0000-0000-0000-0000000000a2', 'admin');
create temp table v (k text primary key, val text);

-- ── 칸 ─────────────────────────────────────────────
select ok((select count(*) = 2 from information_schema.columns
            where table_schema = 'public' and table_name = 'stores' and column_name in ('lat', 'lng') and data_type = 'double precision'),
          'T-NEAR-10 가게에 위도 · 경도 칸이 있음');

-- ── 등록할 때 좌표를 함께 적는다 ───────────────────
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
insert into v select 'store', register_store('위치 분식', '043-200-1234', '{"mon":[["09:00","20:00"]]}', '분식', null, null,
  '충북 옥천군 옥천읍 중앙로 1', true, null, false, 36.3065, 127.5712);
select is((select lat::text || ',' || lng::text from stores where id = (select val::uuid from v where k = 'store')), '36.3065,127.5712', 'T-NEAR-11 등록할 때 보낸 좌표가 들어감');

-- ── 읽을 때 좌표가 함께 온다 ───────────────────────
select is((select lat::text || ',' || lng::text from get_store_signs() where name = '위치 분식'), '36.3065,127.5712', 'T-NEAR-12 가게 목록이 좌표를 줌');
select is(get_store_detail((select val::uuid from v where k = 'store')) -> 'store' ->> 'lat', '36.3065', 'T-NEAR-12 가게 화면도 좌표를 받음');
select is(get_owner_home() -> 'store' ->> 'lng', '127.5712', 'T-NEAR-12 내 가게도 좌표를 받음');

-- ── 고칠 때 ────────────────────────────────────────
-- 좌표를 보내지 않아도(옛 화면 · 주소 찾기 실패) 주소가 그대로면 좌표가 남는다
select update_store_profile((select val::uuid from v where k = 'store'), '위치 분식', '043-200-1234', '{"mon":[["09:00","20:00"]]}', '분식', null, null, '충북 옥천군 옥천읍 중앙로 1');
select is((select lat::text || ',' || lng::text from stores where id = (select val::uuid from v where k = 'store')), '36.3065,127.5712', 'T-NEAR-13 주소가 그대로면 좌표를 보내지 않아도 남음');
-- 주소가 바뀌었는데 좌표가 없으면 옛 좌표를 지운다 (틀린 거리를 보여 주지 않는다)
select update_store_profile((select val::uuid from v where k = 'store'), '위치 분식', '043-200-1234', '{"mon":[["09:00","20:00"]]}', '분식', null, null, '충북 옥천군 옥천읍 삼양로 20');
select ok((select lat is null and lng is null from stores where id = (select val::uuid from v where k = 'store')), 'T-NEAR-13 주소가 바뀌고 좌표가 없으면 옛 좌표를 지움');
-- 주소와 좌표를 함께 보내면 그 좌표가 들어간다
select update_store_profile((select val::uuid from v where k = 'store'), '위치 분식', '043-200-1234', '{"mon":[["09:00","20:00"]]}', '분식', null, null, '충북 옥천군 옥천읍 삼양로 20', true, null, false, 36.3101, 127.5803);
select is((select lat::text || ',' || lng::text from stores where id = (select val::uuid from v where k = 'store')), '36.3101,127.5803', 'T-NEAR-13 주소와 함께 보낸 좌표가 들어감');
-- 같은 주소에 새 좌표를 보내면 바뀐다
select update_store_profile((select val::uuid from v where k = 'store'), '위치 분식', '043-200-1234', '{"mon":[["09:00","20:00"]]}', '분식', null, null, '충북 옥천군 옥천읍 삼양로 20', true, null, false, 36.3102, 127.5804);
select is((select lat::text || ',' || lng::text from stores where id = (select val::uuid from v where k = 'store')), '36.3102,127.5804', 'T-NEAR-13 같은 주소에 새 좌표를 보내면 바뀜');
-- 주소를 지우면 좌표도 없다 (좌표를 보내도)
select update_store_profile((select val::uuid from v where k = 'store'), '위치 분식', '043-200-1234', '{"mon":[["09:00","20:00"]]}', '분식', null, null, null, true, null, false, 36.3102, 127.5804);
select ok((select address is null and lat is null and lng is null from stores where id = (select val::uuid from v where k = 'store')), 'T-NEAR-13 주소가 없으면 좌표도 없음');

-- ── 틀린 좌표 ──────────────────────────────────────
-- 위도 · 경도가 뒤바뀐 값은 버리고 나머지는 그대로 저장한다 (저장이 막히지 않는다)
select update_store_profile((select val::uuid from v where k = 'store'), '위치 분식', '043-200-1234', '{"mon":[["09:00","20:00"]]}', '분식', null, null, '충북 옥천군 옥천읍 중앙로 1', true, null, false, 127.5712, 36.3065);
select ok((select address = '충북 옥천군 옥천읍 중앙로 1' and lat is null and lng is null from stores where id = (select val::uuid from v where k = 'store')), 'T-NEAR-14 뒤바뀐 좌표는 버리고 나머지는 저장');
select update_store_profile((select val::uuid from v where k = 'store'), '위치 분식', '043-200-1234', '{"mon":[["09:00","20:00"]]}', '분식', null, null, '충북 옥천군 옥천읍 중앙로 1', true, null, false, 36.3065, null);
select ok((select lat is null and lng is null from stores where id = (select val::uuid from v where k = 'store')), 'T-NEAR-14 한쪽만 온 좌표는 버림');
-- 표에 바로 적는 것도 막는다
select throws_ok(format($$ update stores set lat = 36.3 where id = %L $$, (select val from v where k = 'store')), '23514'::char(5), null, 'T-NEAR-14 위도만 적을 수 없음');
select throws_ok(format($$ update stores set lat = 127.57, lng = 36.3 where id = %L $$, (select val from v where k = 'store')), '23514'::char(5), null, 'T-NEAR-14 우리나라 밖의 좌표는 적을 수 없음');

-- 남의 가게는 좌표도 못 바꾼다
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}';
select throws_ok(format($$ select update_store_profile(%L, '바꿈', '0432001234', '{"mon":[["09:00","20:00"]]}', null, null, null, '충북 옥천군 옥천읍 중앙로 1', true, null, false, 36.3, 127.5) $$, (select val from v where k = 'store')),
                 'P0001', 'NOT_OWNER', 'T-NEAR-14 남의 가게 좌표는 못 바꿈');

-- ── 관리자 대리 등록 ───────────────────────────────
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
insert into v select 'astore', admin_register_store('관리자 등록 가게', '카페', '충북 옥천군 옥천읍 중앙로 5', null, true, null, false, 36.3066, 127.5713) ->> 'store_id';
select is((select lat::text || ',' || lng::text from stores where id = (select val::uuid from v where k = 'astore')), '36.3066,127.5713', 'T-NEAR-15 관리자가 등록할 때도 좌표가 들어감');
select admin_upsert_store('관리자 등록 가게', '카페', '충북 옥천군 옥천읍 삼양로 9', null, true, (select val::uuid from v where k = 'astore'));
select ok((select address = '충북 옥천군 옥천읍 삼양로 9' and lat is null and lng is null from stores where id = (select val::uuid from v where k = 'astore')), 'T-NEAR-15 관리자가 주소만 바꾸면 옛 좌표를 지움');
select admin_upsert_store('관리자 등록 가게', '카페', '충북 옥천군 옥천읍 삼양로 9', null, true, (select val::uuid from v where k = 'astore'), 36.3111, 127.5811);
select is((select lat::text || ',' || lng::text from stores where id = (select val::uuid from v where k = 'astore')), '36.3111,127.5811', 'T-NEAR-15 관리자가 좌표와 함께 고치면 들어감');
select isnt(admin_register_store('좌표 없는 가게', '카페', '충북 옥천군 옥천읍 중앙로 7') ->> 'store_id', null, 'T-NEAR-15 좌표 없이도(옛 화면) 등록됨');
select ok((select lat is null and lng is null from stores where name = '좌표 없는 가게'), 'T-NEAR-15 좌표 없이 등록한 가게는 좌표가 비어 있음');

-- ── 권한 · 옛 모양 ─────────────────────────────────
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('register_store', 'update_store_profile', 'admin_register_store', 'admin_upsert_store', 'get_store_signs')),
          5, 'T-NEAR-16 함수마다 하나씩만 있음 (옛 모양이 남아 겹치지 않음)');
select ok(has_function_privilege('anon', 'get_store_signs(text)', 'execute'), 'T-NEAR-16 가게 목록은 로그인 없이 읽음');
select ok(not has_function_privilege('anon', 'register_store(text, text, jsonb, text, text, text, text, boolean, text, boolean, double precision, double precision)', 'execute'), 'T-NEAR-16 로그인 없이 가게 등록 함수를 부를 수 없음');
select ok(not has_function_privilege('anon', 'update_store_profile(uuid, text, text, jsonb, text, text, text, text, boolean, text, boolean, double precision, double precision)', 'execute'), 'T-NEAR-16 로그인 없이 가게 고치기 함수를 부를 수 없음');
select ok(not has_function_privilege('anon', 'admin_register_store(text, text, text, jsonb, boolean, text, boolean, double precision, double precision)', 'execute')
          and not has_function_privilege('anon', 'admin_upsert_store(text, text, text, jsonb, boolean, uuid, double precision, double precision)', 'execute'), 'T-NEAR-16 로그인 없이 관리자 등록 함수를 부를 수 없음');
select ok(not has_function_privilege('authenticated', '_okc_point_ok(double precision, double precision)', 'execute'), 'T-NEAR-16 좌표 검사 함수는 직접 부를 수 없음');

select * from finish();
rollback;

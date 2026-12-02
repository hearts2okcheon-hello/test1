-- 오늘 소식 버튼(일찍 열어요 · 잠깐 쉬어요 · 다시 눌러 취소), 영업 상태 문구, 홈 소식은 상태만, 동네 이야기 익명·닉네임 (test.md T-QUICK · T-TOWN-22~23, ADR-038 · ADR-039)
-- 영업시간을 "지금"에서 몇 분 앞뒤로 잡는다. 자정 앞뒤 5분에는 시간이 날을 넘겨서 맞지 않을 수 있다
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- 지금(서울)에서 p_offset 초 떨어진 시각. 오늘을 벗어나지 않게 자른다
create function pg_temp.tm(p_offset int) returns text language sql as $$
  select to_char(time '00:00' + make_interval(secs => greatest(0, least(86399,
           extract(epoch from (now() at time zone 'Asia/Seoul')::time)::int + p_offset))), 'HH24:MI:SS')
$$;
create function pg_temp.hours(variadic p_offsets int[]) returns jsonb language sql as $$
  select jsonb_build_object(lower(to_char(now() at time zone 'Asia/Seoul', 'Dy')),
           (select jsonb_agg(jsonb_build_array(pg_temp.tm(p_offsets[i]), pg_temp.tm(p_offsets[i + 1])) order by i)
              from generate_series(1, array_length(p_offsets, 1), 2) i))
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000800a1', 'quick-r1@test.local'),
  ('00000000-0000-0000-0000-0000000800a2', 'quick-r2@test.local'),
  ('00000000-0000-0000-0000-0000000800a3', 'quick-r3@test.local'),
  ('00000000-0000-0000-0000-0000000800b1', 'quick-o1@test.local');
insert into profiles (id, nickname) values
  ('00000000-0000-0000-0000-0000000800a1', '산책러'),
  ('00000000-0000-0000-0000-0000000800a2', '붕어빵'),
  ('00000000-0000-0000-0000-0000000800b1', '호떡사장');
-- 가게: q1 오늘 영업을 마침 · q2 아직 여는 시각 전 · q3 영업시간 사이 · q4 지금 영업시간 안
insert into stores (id, name, regular_hours) values
  ('00000000-0000-0000-0000-0000000800e1', '마친가게', pg_temp.hours(-240, -120)),
  ('00000000-0000-0000-0000-0000000800e2', '열기전가게', pg_temp.hours(120, 240)),
  ('00000000-0000-0000-0000-0000000800e3', '쉬는가게', pg_temp.hours(-240, -120, 120, 240)),
  ('00000000-0000-0000-0000-0000000800e4', '여는가게', pg_temp.hours(-240, 240));
insert into store_members (store_id, user_id)
select s.id, '00000000-0000-0000-0000-0000000800b1' from stores s where s.id::text like '00000000-0000-0000-0000-0000000800e%';

create temp table ids (k text primary key, id uuid);
grant all on ids to public;

-- ── 영업 상태 (등록한 영업시간 기준) ──
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e1')), 'closed/hours', 'T-QUICK-01 오늘 영업을 마쳤으면 영업종료');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e2')), 'before_open/hours', 'T-QUICK-01 여는 시각이 아직 안 됐으면 영업 전');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e3')), 'break_time/hours', 'T-QUICK-01 영업시간과 영업시간 사이는 쉬는 시간');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e4')), 'open/hours', 'T-QUICK-01 영업시간 안이면 영업중');
insert into store_day_plans (store_id, day, kind, start_time, end_time, created_by) values
  ('00000000-0000-0000-0000-0000000800e4', (now() at time zone 'Asia/Seoul')::date, 'out', pg_temp.tm(-60)::time, pg_temp.tm(60)::time, '00000000-0000-0000-0000-0000000800b1');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e4')), 'break_time/hours', 'T-QUICK-01 캘린더에 넣은 외출 시간도 쉬는 시간');
delete from store_day_plans where store_id = '00000000-0000-0000-0000-0000000800e4';

-- ── 오늘 일찍 열어요 ──
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000800b1","role":"authenticated"}';
insert into ids select 'early', post_notice('00000000-0000-0000-0000-0000000800e2', 'early_open');
select is((select sign from current_sign('00000000-0000-0000-0000-0000000800e2')), 'early_open', 'T-QUICK-02 팻말은 일찍 열어요');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e2')), 'before_open/hours', 'T-QUICK-02 시각을 고르지 않으면 영업 상태는 등록한 영업시간대로 (영업중이라고 하지 않는다)');
select is((select expires_at from notices where id = (select id from ids where k = 'early')),
          ((now() at time zone 'Asia/Seoul')::date + pg_temp.tm(120)::time) at time zone 'Asia/Seoul', 'T-QUICK-02 평소 여는 시각에 끝남 (그 뒤로는 영업시간대로)');
select post_notice('00000000-0000-0000-0000-0000000800e2', 'early_open', pg_temp.tm(60)::time);
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e2')), 'before_open/notice', 'T-QUICK-02 알린 시각 전에는 영업 전');
select post_notice('00000000-0000-0000-0000-0000000800e2', 'early_open', pg_temp.tm(-60)::time);
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e2')), 'open/notice', 'T-QUICK-02 알린 시각부터 영업중');
insert into ids select 'early4', post_notice('00000000-0000-0000-0000-0000000800e4', 'early_open');
select is((select expires_at from notices where id = (select id from ids where k = 'early4')),
          ((now() at time zone 'Asia/Seoul')::date + pg_temp.tm(240)::time) at time zone 'Asia/Seoul', 'T-QUICK-02 여는 시각이 이미 지났으면 닫는 시각에 끝남');

-- ── 잠깐 쉬어요 ──
insert into ids select 'break', post_notice('00000000-0000-0000-0000-0000000800e4', 'break', pg_temp.tm(120)::time);
select is((select sign from current_sign('00000000-0000-0000-0000-0000000800e4')), 'break', 'T-QUICK-03 팻말은 잠깐 쉬어요');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e4')), 'break_time/notice', 'T-QUICK-03 쉬는 동안은 쉬는 시간');
select is((select expires_at from notices where id = (select id from ids where k = 'break')),
          ((now() at time zone 'Asia/Seoul')::date + pg_temp.tm(120)::time) at time zone 'Asia/Seoul', 'T-QUICK-03 고른 시각에 끝남 (외출 중과 같다)');
select throws_ok($$ select post_notice('00000000-0000-0000-0000-0000000800e4', 'break', pg_temp.tm(-120)::time) $$, 'P0001', 'INVALID_TIME', 'T-QUICK-03 지난 시각은 못 고름');
select throws_ok($$ select post_notice('00000000-0000-0000-0000-0000000800e4', 'sold_out', pg_temp.tm(120)::time) $$, 'P0001', 'INVALID_TIME', 'T-QUICK-03 재료 소진에는 시각을 붙이지 못함');
select post_notice('00000000-0000-0000-0000-0000000800e3', 'late_open');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e3')), 'before_open/notice', 'T-QUICK-03 늦게 열어요는 영업 전');
select post_notice('00000000-0000-0000-0000-0000000800e3', 'sold_out');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e3')), 'closed/notice', 'T-QUICK-03 재료 소진은 영업종료');
select post_notice('00000000-0000-0000-0000-0000000800e3', 'out');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e3')), 'break_time/notice', 'T-QUICK-03 외출 중도 쉬는 시간');

-- ── 다시 눌러 취소 ──
insert into ids select 'open', post_notice('00000000-0000-0000-0000-0000000800e4', 'open');
insert into ids select 'out0', post_notice('00000000-0000-0000-0000-0000000800e4', 'out');
insert into ids select 'out', post_notice('00000000-0000-0000-0000-0000000800e4', 'out', pg_temp.tm(180)::time);
select is((select sign from current_sign('00000000-0000-0000-0000-0000000800e4')), 'out', 'T-QUICK-04 외출 중을 누르면 팻말이 바뀜');
select is((select count(*)::int from get_today_feed(50) where store_id = '00000000-0000-0000-0000-0000000800e4' and kind = 'out' and is_current), 1, 'T-QUICK-04 오늘 들어온 소식에 뜸');
select cancel_notice((select id from ids where k = 'out'));
select is((select sign from current_sign('00000000-0000-0000-0000-0000000800e4')), 'open', 'T-QUICK-04 취소하면 앞의 상태(영업 중)로 돌아감');
select is((select count(*)::int from notices where store_id = '00000000-0000-0000-0000-0000000800e4' and kind = 'out'), 0, 'T-QUICK-04 시각 없이 누른 뒤 시각을 고른 알림까지 함께 지워짐 (버튼이 다시 켜지지 않는다)');
select is((select count(*)::int from get_today_feed(50) where store_id = '00000000-0000-0000-0000-0000000800e4' and kind = 'out'), 0, 'T-QUICK-04 오늘 들어온 소식에서도 사라짐');
select ok((select is_current from get_today_feed(50) where notice_id = (select id from ids where k = 'open')), 'T-QUICK-04 되살아난 앞 알림이 다시 지금 알림');
insert into ids select 'sold', post_notice('00000000-0000-0000-0000-0000000800e1', 'sold_out');
select cancel_notice((select id from ids where k = 'sold'));
select is((select sign from current_sign('00000000-0000-0000-0000-0000000800e1')), 'none', 'T-QUICK-04 앞 알림이 없으면 소식 없음으로');
select is((select status || '/' || basis from okc_schedule_status('00000000-0000-0000-0000-0000000800e1')), 'closed/hours', 'T-QUICK-04 영업 상태는 다시 영업시간대로');
insert into notices (id, store_id, kind, source, created_by, from_report_id, expires_at)
values ('00000000-0000-0000-0000-0000000800f1', '00000000-0000-0000-0000-0000000800e1', 'sold_out', 'owner', '00000000-0000-0000-0000-0000000800b1', gen_random_uuid(), okc_next_midnight());
select cancel_notice('00000000-0000-0000-0000-0000000800f1');
select ok((select ended_at is not null from notices where id = '00000000-0000-0000-0000-0000000800f1'), 'T-QUICK-04 이웃 제보에 답해서 생긴 알림은 지우지 않고 끝내기만 함');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000800a1","role":"authenticated"}';
select throws_ok($$ select cancel_notice((select id from ids where k = 'open')) $$, 'P0001', 'NOT_OWNER', 'T-QUICK-04 남의 가게 알림은 취소하지 못함');
select throws_ok($$ select cancel_notice(gen_random_uuid()) $$, 'P0001', 'NOT_FOUND', 'T-QUICK-04 없는 알림은 취소하지 못함');
select ok(not has_function_privilege('anon', 'cancel_notice(uuid)', 'execute'), 'T-QUICK-04 공개 키로는 취소하지 못함');

-- ── 홈의 실시간 가게소식: 상태 알림만 ──
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000800b1","role":"authenticated"}';
insert into ids select 'spost', save_store_post('00000000-0000-0000-0000-0000000800e4', E'신메뉴 소식\n오늘 나왔어요', 'news');
select is((select count(*)::int from get_today_feed(50) where item_type = 'post'), 0, 'T-QUICK-05 사장님이 쓴 글은 실시간 가게소식에 나오지 않음');
select ok((select count(*) > 0 from get_today_feed(50) where item_type = 'notice' and store_id = '00000000-0000-0000-0000-0000000800e4'), 'T-QUICK-05 팻말 알림은 나옴');

-- ── 동네 이야기: 익명(기본) 또는 닉네임 ──
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000800a1","role":"authenticated"}';
insert into ids select 'anon', post_community('익명으로 쓴 글');
select is((select author_name from get_plaza_post('story', (select id from ids where k = 'anon'))), '익명', 'T-TOWN-22 따로 고르지 않으면 익명 (닉네임이 있어도)');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000800a2","role":"authenticated"}';
insert into ids select 'nick', post_community('닉네임으로 쓴 글', '제목', null, false);
select is((select author_name from get_plaza_post('story', (select id from ids where k = 'nick'))), '붕어빵', 'T-TOWN-22 닉네임으로 쓰기를 고르면 내 닉네임');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000800a3","role":"authenticated"}';
insert into ids select 'nonick', post_community('닉네임이 없는 사람', null, null, false);
select is((select author_name from get_plaza_post('story', (select id from ids where k = 'nonick'))), '익명', 'T-TOWN-22 닉네임이 없으면 닉네임으로 쓰기를 골라도 익명');
select is((select string_agg(i.k, ',' order by i.k) from community_posts p join ids i on i.id = p.id where p.is_anonymous), 'anon,nonick', 'T-TOWN-22 익명인지 아닌지를 글에 적어 둠');

-- ── 소통광장의 줄마다 따로 ──
select ok((select count(*) filter (where kind <> 'story') = 0 and count(*) filter (where id = (select id from ids where k = 'nick')) = 1 from get_plaza_posts(60, 'story')), 'T-TOWN-23 동네 이야기 줄에는 주민 글만');
select ok((select count(*) filter (where kind <> 'store') = 0 and count(*) filter (where id = (select id from ids where k = 'spost')) = 1 from get_plaza_posts(60, 'store')), 'T-TOWN-23 사장님 소식 줄에는 사장님 글만');
select ok((select count(*) filter (where id = (select id from ids where k = 'nick')) = 1 and count(*) filter (where id = (select id from ids where k = 'spost')) = 1 from get_plaza_posts(60)), 'T-TOWN-23 종류를 주지 않으면 함께');
reset request.jwt.claims;
select ok(has_function_privilege('anon', 'get_plaza_posts(integer, text)', 'execute') and not has_function_privilege('anon', 'post_community(text, text, text, boolean)', 'execute'),
          'T-TOWN-23 목록은 누구나 읽고, 글은 로그인해야 씀');

select * from finish();
rollback;

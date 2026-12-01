-- 영업 상태는 영업시간대로 자동, 오픈 알림 없음 (test.md T-AUTO, ADR-033)
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000a0d1', 'auto-owner@test.local');
insert into profiles (id) values ('00000000-0000-0000-0000-00000000a0d1');

-- 서울의 지금. 닫는 시각을 "한 시간 뒤" · "한 시간 전"으로 만들어 쓴다 (자정 앞뒤에는 그 검사를 건너뛴다)
create temp table t_now as
select n.ts,
       lower(to_char(n.ts, 'Dy')) as dow,
       to_char(n.ts + interval '1 hour', 'HH24:MI') as close_later,
       to_char(n.ts - interval '1 hour', 'HH24:MI') as close_earlier,
       to_char(n.ts + interval '30 minutes', 'HH24:MI') as early_close,
       n.ts::time < time '22:50' as can_later,
       n.ts::time > time '01:10' as can_earlier
  from (select now() at time zone 'Asia/Seoul' as ts) n;

insert into stores (id, name, regular_hours)
select v.id::uuid, v.name, v.hours
  from t_now t,
       lateral (values
         -- 한 시간 뒤에 닫는 가게
         ('00000000-0000-0000-0000-00000000a0b1', '자동분식', jsonb_build_object(t.dow, jsonb_build_array(jsonb_build_array('00:00', t.close_later)))),
         -- 한 시간 전에 이미 닫은 가게
         ('00000000-0000-0000-0000-00000000a0b2', '자동빵집', jsonb_build_object(t.dow, jsonb_build_array(jsonb_build_array('00:00', t.close_earlier)))),
         -- 영업시간을 적지 않은 가게
         ('00000000-0000-0000-0000-00000000a0b3', '자동다방', null::jsonb),
         -- 자정을 넘겨 닫는 가게
         ('00000000-0000-0000-0000-00000000a0b4', '자동포차', jsonb_build_object(t.dow, jsonb_build_array(jsonb_build_array('18:00', '02:00')))),
         -- 종일 여는데 오늘은 캘린더에 "일찍 닫아요"를 넣어 둔 가게
         ('00000000-0000-0000-0000-00000000a0b5', '자동꽃집', jsonb_build_object(t.dow, jsonb_build_array(jsonb_build_array('00:00', '23:59')))),
         -- 여는 시간이 10분 지났고 오늘 소식이 없는 가게 (예전에는 오픈 알림 대상)
         ('00000000-0000-0000-0000-00000000a0b6', '자동문구', jsonb_build_object(lower(to_char(t.ts - interval '10 minutes', 'Dy')),
            jsonb_build_array(jsonb_build_array(to_char(t.ts - interval '10 minutes', 'HH24:MI'), '23:59'))))
       ) as v(id, name, hours);
insert into store_members (store_id, user_id)
select id, '00000000-0000-0000-0000-00000000a0d1' from stores where name like '자동%';
insert into store_day_plans (store_id, day, kind, end_time, created_by)
select '00000000-0000-0000-0000-00000000a0b5', t.ts::date, 'early_close', t.early_close::time, '00000000-0000-0000-0000-00000000a0d1' from t_now t;

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000a0d1","role":"authenticated"}';

-- T-AUTO-01 "영업 중이에요"는 오늘 닫는 시각에 끝난다
select post_notice('00000000-0000-0000-0000-00000000a0b1', 'open');
select ok((select not t.can_later or n.expires_at = (t.ts::date + t.close_later::time) at time zone 'Asia/Seoul'
             from t_now t, notices n where n.store_id = '00000000-0000-0000-0000-00000000a0b1' and n.ended_at is null),
          'T-AUTO-01 영업 중 알림은 오늘 닫는 시각에 끝남');
select ok((select not t.can_later or (s.status = 'open' and s.basis = 'notice') from t_now t, okc_schedule_status('00000000-0000-0000-0000-00000000a0b1') s),
          'T-AUTO-01 닫는 시각 전에는 알림대로 영업중');

select post_notice('00000000-0000-0000-0000-00000000a0b2', 'open');
select ok((select not t.can_earlier or n.expires_at = okc_next_midnight()
             from t_now t, notices n where n.store_id = '00000000-0000-0000-0000-00000000a0b2' and n.ended_at is null),
          'T-AUTO-01 닫는 시각이 지난 뒤에 올린 영업 중은 자정까지 (영업시간 밖에 문을 열었다는 알림)');

select post_notice('00000000-0000-0000-0000-00000000a0b3', 'open');
select is((select expires_at from notices where store_id = '00000000-0000-0000-0000-00000000a0b3' and ended_at is null), okc_next_midnight(),
          'T-AUTO-01 영업시간을 적지 않은 가게는 자정까지');

select post_notice('00000000-0000-0000-0000-00000000a0b4', 'open');
select is((select expires_at from notices where store_id = '00000000-0000-0000-0000-00000000a0b4' and ended_at is null), okc_next_midnight(),
          'T-AUTO-01 자정을 넘겨 닫는 가게는 자정까지 (그 뒤는 영업시간으로 계산)');

select post_notice('00000000-0000-0000-0000-00000000a0b5', 'open');
select ok((select t.ts::time >= time '23:20' or n.expires_at = (t.ts::date + t.early_close::time) at time zone 'Asia/Seoul'
             from t_now t, notices n where n.store_id = '00000000-0000-0000-0000-00000000a0b5' and n.ended_at is null),
          'T-AUTO-01 오늘 일찍 닫는다고 캘린더에 넣어 뒀으면 그 시각에 끝남');

-- T-AUTO-02 다른 알림은 전과 같이 자정까지
select post_notice('00000000-0000-0000-0000-00000000a0b3', 'sold_out');
select is((select expires_at from notices where store_id = '00000000-0000-0000-0000-00000000a0b3' and ended_at is null), okc_next_midnight(),
          'T-AUTO-02 재료 소진은 자정까지');
select post_notice('00000000-0000-0000-0000-00000000a0b1', 'closed_today');
select is((select expires_at from notices where store_id = '00000000-0000-0000-0000-00000000a0b1' and ended_at is null), okc_next_midnight(),
          'T-AUTO-02 오늘 쉬어요는 자정까지');

-- T-AUTO-03 영업 중 알림이 끝난 뒤에는 영업시간으로 계산한다 (닫는 시각이 지난 가게 → 영업종료)
reset request.jwt.claims;
update notices set expires_at = now() - interval '1 second' where store_id = '00000000-0000-0000-0000-00000000a0b2' and ended_at is null;
select is((select sign from current_sign('00000000-0000-0000-0000-00000000a0b2')), 'none', 'T-AUTO-03 끝난 영업 중 알림은 팻말에서 사라짐');
select ok((select not t.can_earlier or (s.status = 'closed' and s.basis = 'hours') from t_now t, okc_schedule_status('00000000-0000-0000-0000-00000000a0b2') s),
          'T-AUTO-03 닫는 시각이 지났으니 영업시간 기준 영업종료');
select ok((select t.ts::time < time '00:11' or (s.status = 'open' and s.basis = 'hours') from t_now t, okc_schedule_status('00000000-0000-0000-0000-00000000a0b6') s),
          'T-AUTO-03 알림이 없어도 영업시간 안이면 영업시간 기준 영업중');

-- T-AUTO-04 여는 시간에 사장님께 묻던 알림은 없다
select ok(to_regprocedure('public.enqueue_open_reminders()') is null, 'T-AUTO-04 오픈 알림 함수가 없음');
select is((select count(*)::int from cron.job where jobname = 'oksori-open-reminders'), 0, 'T-AUTO-04 5분마다 돌던 오픈 알림 일이 없음');
select is((select count(*)::int from cron.job where jobname = 'oksori-push-retry'), 1, 'T-AUTO-04 못 보낸 알림을 다시 보내는 일은 남아 있음');
select _okc_retry_push();
select is((select count(*)::int from push_outbox where user_id = '00000000-0000-0000-0000-00000000a0d1' and title like '%문 여셨나요%'), 0,
          'T-AUTO-04 여는 시간이 지나고 소식이 없어도 사장님께 알림이 가지 않음');

-- T-AUTO-05 다시 보내기는 밖에서 부를 수 없다
select ok(not has_function_privilege('anon', '_okc_retry_push()', 'execute'), 'T-AUTO-05 공개 키로는 못 부름');
select ok(not has_function_privilege('authenticated', '_okc_retry_push()', 'execute'), 'T-AUTO-05 로그인한 사람도 못 부름');

select * from finish();
rollback;

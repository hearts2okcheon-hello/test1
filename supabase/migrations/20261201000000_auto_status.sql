-- 영업 상태는 등록한 영업시간대로 자동으로 바뀐다 (ADR-033, 2026-12-01 팀 요청)
-- 1. "영업 중이에요" 알림은 오늘 닫는 시각에 끝난다. 그 뒤에는 영업시간으로 계산한 "영업종료"가 보인다
--    (예전에는 자정까지 "영업중"으로 남았다).
-- 2. 여는 시간에 사장님께 보내던 "오늘 문 여셨나요?" 알림을 없앤다. 평소에는 영업시간대로 알아서 바뀌므로 묻지 않는다.
-- 표와 칸은 그대로다 (push_reminders 는 더 쓰지 않지만 지우지 않는다).

-- 오늘(서울) 닫는 시각. 알 수 없으면 null:
-- 영업시간을 적지 않았거나, 오늘이 쉬는 요일이거나, 자정을 넘겨 닫는 가게(예: 18:00~02:00)
create function _okc_today_close(p_store_id uuid) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare
  v_now timestamp := now() at time zone 'Asia/Seoul';
  v_hours jsonb;
  v_close time;
  v_early time;
  r jsonb;
begin
  select regular_hours -> lower(to_char(v_now, 'Dy')) into v_hours from stores where id = p_store_id;
  if v_hours is null or jsonb_typeof(v_hours) <> 'array' then
    return null;
  end if;
  for r in select * from jsonb_array_elements(v_hours) loop
    if (r ->> 0)::time >= (r ->> 1)::time then
      return null;
    end if;
    v_close := greatest(coalesce(v_close, (r ->> 1)::time), (r ->> 1)::time);
  end loop;
  if v_close is null then
    return null;
  end if;
  -- 캘린더에 오늘 "일찍 닫아요"를 넣어 뒀으면 그 시각에 닫는다
  select min(p.end_time) into v_early from store_day_plans p
   where p.store_id = p_store_id and p.day = v_now::date and p.kind = 'early_close';
  return (v_now::date + least(v_close, coalesce(v_early, v_close))) at time zone 'Asia/Seoul';
end;
$$;
revoke execute on function _okc_today_close(uuid) from public, anon, authenticated;

-- 공지를 만들 때 끝나는 시각을 정한다 (이 함수 한 곳에서만)
--   늦게 열어요 · 외출 중(○시): 그 시각
--   영업 중이에요: 오늘 닫는 시각. 닫는 시각을 모르거나 이미 지났으면(영업시간 밖에 문을 열었다는 알림) 자정
--   그 밖: 자정
create or replace function _okc_insert_notice(
  p_store_id uuid, p_kind notice_kind, p_at_time time, p_memo text,
  p_source notice_source, p_by uuid, p_from_report_id uuid
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := gen_random_uuid();
  v_expires timestamptz;
  v_close timestamptz;
begin
  if p_kind in ('late_open', 'out') and p_at_time is not null then
    v_expires := ((now() at time zone 'Asia/Seoul')::date + p_at_time) at time zone 'Asia/Seoul';
    if v_expires <= now() then
      raise exception 'INVALID_TIME';
    end if;
  elsif p_kind = 'open' then
    v_close := _okc_today_close(p_store_id);
    v_expires := case when v_close is not null and v_close > now() then v_close else okc_next_midnight() end;
  else
    v_expires := okc_next_midnight();
  end if;

  insert into profiles (id) values (p_by) on conflict do nothing;

  update notices set ended_at = now(), replaced_by = v_id
   where store_id = p_store_id and okc_notice_valid(ended_at, expires_at);

  insert into notices (id, store_id, kind, at_time, memo, source, created_by, from_report_id, expires_at)
  values (v_id, p_store_id, p_kind, p_at_time, nullif(btrim(p_memo), ''), p_source, p_by, p_from_report_id, v_expires);

  insert into events (name, store_id, props)
  values ('notice_created', p_store_id,
          jsonb_build_object('kind', p_kind, 'source', p_source, 'from_report', p_from_report_id is not null));

  return v_id;
end;
$$;

-- 오픈 알림을 없앤다. 그 함수가 5분마다 함께 하던 "못 보낸 알림 다시 보내기"만 따로 남긴다
select cron.unschedule('oksori-open-reminders');
drop function enqueue_open_reminders();

create function _okc_retry_push() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from push_outbox where sent_at is null and created_at > now() - interval '1 day') then
    perform _okc_kick_push();
  end if;
end;
$$;
revoke execute on function _okc_retry_push() from public, anon, authenticated;

select cron.schedule('oksori-push-retry', '*/5 * * * *', $$select public._okc_retry_push()$$);

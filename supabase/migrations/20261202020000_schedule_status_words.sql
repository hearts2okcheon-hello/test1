-- 영업 상태를 더 나눈다: 영업 전 · 쉬는 시간 (ADR-038, 2026-12-02 사용자 승인)
-- 등록한 영업시간대로 자동으로 바뀌게 하니(ADR-033) 아침에 문 열기 전인 가게가 모두 "영업종료"로 보여 어색했다.
--   before_open  영업 전     오늘 여는 시각이 아직 안 됐다 (일찍 열어요로 알린 시각 전도 같다)
--   break_time   쉬는 시간   오늘 영업시간과 영업시간 사이, 또는 캘린더에 넣은 외출 시간
--   closed       영업종료    오늘 영업을 마쳤다
-- 그 밖의 값(open · regular_holiday · temp_closed · unknown)은 그대로다.
-- 알림이 걸려 있을 때: 늦게 열어요는 before_open, 외출 중 · 잠깐 쉬어요는 break_time, 재료 소진은 closed,
-- 일찍 열어요는 알린 시각 전 before_open · 그 뒤 open (시각을 고르지 않았으면 영업시간대로).
-- 주의: 이 변경은 새 화면이 올라간 뒤에 넣는다. 예전 화면은 새 값(before_open · break_time)의 글자를 몰라서 화면이 깨진다.
create or replace function okc_schedule_status(p_store_id uuid) returns table (status text, basis text)
language plpgsql stable security definer set search_path = public as $$
declare
  c record;
  v_hours jsonb;
  v_now timestamp := now() at time zone 'Asia/Seoul';
  v_time time := v_now::time;
  v_today text := lower(to_char(v_now, 'Dy'));
  v_yesterday text := lower(to_char(v_now - interval '1 day', 'Dy'));
  r jsonb;
  a time;
  b time;
  v_has_today boolean := false;
  v_late time;
  v_early time;
  v_out boolean;
  v_started boolean := false;  -- 오늘 여는 시각이 지난 시간대가 하나라도 있다
  v_later boolean := false;    -- 오늘 아직 열 시간대가 남았다
  v_within boolean := false;   -- 지금은 영업시간 안인데 캘린더의 외출 시간이라 열지 않았다
begin
  select * into c from current_sign(p_store_id);
  if c.sign in ('temp_closed', 'closed_today') then
    return query select 'temp_closed'::text, 'notice'::text; return;
  elsif c.sign = 'open' then
    return query select 'open'::text, 'notice'::text; return;
  elsif c.sign = 'early_open' and c.at_time is not null then
    -- 오늘 일찍 열어요: 알린 시각부터 영업중, 그 전에는 영업 전.
    -- 시각을 고르지 않았으면 언제 여는지 모르므로 영업중이라고 하지 않고, 아래에서 등록한 영업시간대로 본다
    if v_time >= c.at_time then
      return query select 'open'::text, 'notice'::text; return;
    end if;
    return query select 'before_open'::text, 'notice'::text; return;
  elsif c.sign = 'late_open' then
    return query select 'before_open'::text, 'notice'::text; return;
  elsif c.sign in ('out', 'break') then
    return query select 'break_time'::text, 'notice'::text; return;
  elsif c.sign = 'sold_out' then
    return query select 'closed'::text, 'notice'::text; return;
  elsif c.sign = 'early_close' and c.at_time is not null and v_time >= c.at_time then
    return query select 'closed'::text, 'notice'::text; return;
  end if;

  select regular_hours into v_hours from stores where id = p_store_id;
  if v_hours is null or not (v_hours ? v_today) then
    return query select 'unknown'::text, 'hours'::text; return;
  end if;

  select max(p.start_time) filter (where p.kind = 'late_open'),
         min(p.end_time) filter (where p.kind = 'early_close'),
         coalesce(bool_or(p.kind = 'out' and v_time >= p.start_time and v_time < p.end_time), false)
    into v_late, v_early, v_out
    from store_day_plans p where p.store_id = p_store_id and p.day = v_now::date;

  -- 어제 시작해서 자정을 넘긴 영업시간 안이면 영업중
  if jsonb_typeof(v_hours -> v_yesterday) = 'array' then
    for r in select * from jsonb_array_elements(v_hours -> v_yesterday) loop
      a := (r ->> 0)::time; b := (r ->> 1)::time;
      if a >= b and v_time < b then
        return query select 'open'::text, 'hours'::text; return;
      end if;
    end loop;
  end if;

  if jsonb_typeof(v_hours -> v_today) = 'array' then
    for r in select * from jsonb_array_elements(v_hours -> v_today) loop
      v_has_today := true;
      a := greatest((r ->> 0)::time, coalesce(v_late, (r ->> 0)::time));
      b := (r ->> 1)::time;
      if (r ->> 0)::time < b then
        b := least(b, coalesce(v_early, b));
        if v_time >= a and v_time < b then
          if not v_out then
            return query select 'open'::text, 'hours'::text; return;
          end if;
          v_within := true;
        end if;
      elsif v_time >= a and (v_early is null or v_time < v_early) then
        if not v_out then
          return query select 'open'::text, 'hours'::text; return;
        end if;
        v_within := true;
      end if;
      if v_time >= a then
        v_started := true;
      elsif v_early is null or a < v_early then
        v_later := true;
      end if;
    end loop;
  end if;

  if not v_has_today then
    return query select 'regular_holiday'::text, 'hours'::text; return;
  end if;
  if v_within then
    return query select 'break_time'::text, 'hours'::text; return;
  end if;
  if v_later then
    return query select (case when v_started then 'break_time' else 'before_open' end)::text, 'hours'::text; return;
  end if;
  return query select 'closed'::text, 'hours'::text;
end;
$$;

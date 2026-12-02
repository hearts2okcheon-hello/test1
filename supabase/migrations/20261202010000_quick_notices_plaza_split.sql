-- 오늘 소식 버튼(일찍 열어요 · 잠깐 쉬어요 · 다시 눌러 취소)과 소통광장 나누기 (ADR-038, ADR-039, 2026-12-02 팀 요청 · 사용자 승인)
--   1. 새 알림 종류의 끝나는 때: 잠깐 쉬어요는 고른 시각에(외출 중과 같다), 일찍 열어요는 평소 여는 시각에(그 뒤로는 영업시간대로).
--   2. 알림 취소(cancel_notice): 버튼을 다시 누르면 그 알림을 지우고, 그 알림이 밀어낸 앞 알림을 되살린다.
--   3. 홈의 실시간 가게소식(get_today_feed)에는 상태 알림만 준다. 사장님이 쓴 글은 소통광장의 사장님 소식에서 본다.
--   4. 동네 이야기 글은 익명(기본) 또는 닉네임으로 쓴다 (community_posts.is_anonymous).
--   5. 소통광장의 줄(동네 이야기 · 사장님 소식)마다 따로 받도록 get_plaza_posts 에 종류를 더한다.
-- 영업 상태 문구(영업 전 · 쉬는 시간)는 다음 파일(20261202020000)에서 바꾼다: 새 화면이 올라간 뒤에 넣어야 한다.

-- ── 1. 알림 넣기 ─────────────────────────────────────
-- 오늘 처음 여는 시각 (영업시간을 적지 않았거나 쉬는 요일이면 null)
create function _okc_today_open(p_store_id uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((now() at time zone 'Asia/Seoul')::date + min((r ->> 0)::time)) at time zone 'Asia/Seoul'
    from stores s
   cross join lateral (select s.regular_hours -> lower(to_char(now() at time zone 'Asia/Seoul', 'Dy')) as today) d
   cross join lateral jsonb_array_elements(case when jsonb_typeof(d.today) = 'array' then d.today else '[]'::jsonb end) r
   where s.id = p_store_id
$$;
revoke execute on function _okc_today_open(uuid) from public, anon, authenticated;

create or replace function _okc_insert_notice(
  p_store_id uuid, p_kind notice_kind, p_at_time time, p_memo text,
  p_source notice_source, p_by uuid, p_from_report_id uuid
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := gen_random_uuid();
  v_expires timestamptz;
  v_open timestamptz;
  v_close timestamptz;
begin
  if p_kind in ('late_open', 'out', 'break') and p_at_time is not null then
    -- 시각을 고른 "늦게 열어요 · 외출 중 · 잠깐 쉬어요"는 그 시각에 끝난다
    v_expires := ((now() at time zone 'Asia/Seoul')::date + p_at_time) at time zone 'Asia/Seoul';
    if v_expires <= now() then
      raise exception 'INVALID_TIME';
    end if;
  elsif p_kind in ('open', 'early_open') then
    -- "영업 중이에요"는 오늘 닫는 시각에 끝난다 (닫는 시각을 모르거나 지났으면 자정).
    -- "일찍 열어요"는 평소 여는 시각까지만 건다: 그 뒤로는 등록한 영업시간대로 보인다 (여는 시각을 모르거나 지났으면 영업 중이에요와 같다)
    v_close := _okc_today_close(p_store_id);
    v_expires := case when v_close is not null and v_close > now() then v_close else okc_next_midnight() end;
    if p_kind = 'early_open' then
      v_open := _okc_today_open(p_store_id);
      if v_open is not null and v_open > now() then
        v_expires := v_open;
      end if;
    end if;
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

create or replace function post_notice(p_store_id uuid, p_kind notice_kind, p_at_time time default null, p_memo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_source notice_source;
begin
  v_source := _okc_actor_source(p_store_id);
  if p_memo is not null and char_length(p_memo) > 40 then
    raise exception 'MEMO_TOO_LONG';
  end if;
  if p_at_time is not null and p_kind not in ('late_open', 'early_close', 'out', 'early_open', 'break') then
    raise exception 'INVALID_TIME';
  end if;
  return _okc_insert_notice(p_store_id, p_kind, p_at_time, p_memo, v_source, auth.uid(), null);
end;
$$;

-- ── 2. 알림 취소 ─────────────────────────────────────
-- 눌려 있는 버튼을 다시 누르면 부른다. 그 가게 사장님과 옥천신문만.
-- 알림을 지우고(오늘 들어온 소식에서도 사라진다), 그 알림이 밀어낸 앞 알림 가운데 아직 끝날 때가 안 된 것을 되살린다.
-- 같은 버튼을 이어 누른 알림(시각 없이 누른 뒤 시각을 고른 것)은 한 묶음으로 함께 취소한다:
-- 그러지 않으면 시각 없는 앞 알림이 되살아나서 버튼이 눌린 채로 남는다.
-- 이웃 제보에 답해서 생긴 알림은 지우지 않고 끝내기만 한다 (제보를 어떻게 정리했는지 기록이 남아야 한다).
create function cancel_notice(p_notice_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  n notices;
  v_ids uuid[];
begin
  select * into n from notices where id = p_notice_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  perform _okc_actor_source(n.store_id);
  if n.ended_at is not null then
    return;
  end if;
  with recursive chain as (
    select x.id from notices x where x.id = n.id
    union all
    select p.id from notices p join chain c on p.replaced_by = c.id
     where p.store_id = n.store_id and p.kind = n.kind
  )
  select array_agg(id) into v_ids from chain;

  update notices set ended_at = null, replaced_by = null
   where replaced_by = any (v_ids) and id <> all (v_ids) and expires_at > now();
  update notices set ended_at = coalesce(ended_at, now())
   where id = any (v_ids) and from_report_id is not null;
  delete from notices where id = any (v_ids) and from_report_id is null;
  insert into events (name, store_id, props) values ('notice_canceled', n.store_id, jsonb_build_object('kind', n.kind));
end;
$$;
revoke execute on function cancel_notice(uuid) from public, anon;
grant execute on function cancel_notice(uuid) to authenticated, service_role;

-- ── 3. 홈의 실시간 가게소식: 상태 알림만 ─────────────────
-- 오늘 올린 팻말 알림과 임시휴무. 사장님이 쓴 글(소식 · 공지)은 주지 않는다 (image_url 은 늘 비어 있다)
create or replace function get_today_feed(p_limit int default 20)
returns table (
  notice_id uuid, store_id uuid, store_name text, kind text, at_time time,
  memo text, source text, created_at timestamptz, is_current boolean,
  item_type text, item_id uuid, image_url text, closure_start date, closure_end date
)
language sql stable security definer set search_path = public as $$
  select * from (
    select n.id, s.id, s.name, n.kind::text, n.at_time, n.memo, n.source::text, n.created_at,
           coalesce(n.id = c.notice_id, false),
           'notice'::text, n.id, null::text, null::date, null::date
      from notices n
      join stores s on s.id = n.store_id
      cross join lateral current_sign(n.store_id) c
     where n.created_at >= okc_today_start()
    union all
    select null::uuid, s.id, s.name, 'temp_closed'::text, null::time, t.reason, t.source::text,
           greatest(t.created_at, okc_today_start()),
           true, 'closure'::text, t.id, null::text, t.start_date, t.end_date
      from temp_closures t
      join stores s on s.id = t.store_id
     where t.canceled_at is null
       and (t.created_at >= okc_today_start() or t.start_date = (now() at time zone 'Asia/Seoul')::date)
  ) f (notice_id, store_id, store_name, kind, at_time, memo, source, created_at, is_current,
       item_type, item_id, image_url, closure_start, closure_end)
   order by f.created_at desc
   limit greatest(1, least(p_limit, 50))
$$;

-- ── 4. 동네 이야기: 익명(기본) 또는 닉네임 ─────────────────
-- 이미 있는 글은 모두 익명이다 (기본값 true)
alter table community_posts add column is_anonymous boolean not null default true;

drop function post_community(text, text, text);
create function post_community(p_body text, p_title text default null, p_image_url text default null, p_anonymous boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(p_body);
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_anon boolean := coalesce(p_anonymous, true);
  v_name text;
  v_id uuid;
begin
  if auth.uid() is null or okc_is_anonymous() then
    raise exception 'LOGIN_REQUIRED';
  end if;
  if v_body is null or v_body = '' then
    raise exception 'INVALID_BODY';
  end if;
  if char_length(v_body) > 500 then
    raise exception 'TEXT_TOO_LONG';
  end if;
  if char_length(v_title) > 60 then
    raise exception 'TITLE_TOO_LONG';
  end if;
  perform _okc_check_story_image(p_image_url);
  if exists (select 1 from community_posts where author_id = auth.uid() and created_at > now() - interval '30 seconds')
     or (select count(*) from community_posts where author_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'COMMENT_TOO_FAST';
  end if;
  -- 닉네임으로 쓰기를 골랐어도 닉네임이 없으면 익명으로 올린다
  if not v_anon then
    select nullif(btrim(p.nickname), '') into v_name from profiles p where p.id = auth.uid();
    if v_name is null then
      v_anon := true;
    end if;
  end if;
  insert into community_posts (author_id, anon_name, is_anonymous, title, body, image_url)
  values (auth.uid(), case when v_anon then '익명' else v_name end, v_anon, v_title, v_body, p_image_url)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function post_community(text, text, text, boolean) from public, anon;
grant execute on function post_community(text, text, text, boolean) to authenticated, service_role;

-- ── 5. 읽는 함수: 닉네임으로 쓴 글은 닉네임, 줄마다 따로 ─────────
-- p_post_id 가 없으면 목록이다: p_kind 가 없으면 모두, story 면 주민 글만, store 면 사장님 글만
create or replace function _okc_plaza_rows(p_kind text, p_post_id uuid, p_limit int)
returns table (
  kind text, id uuid, title text, body text, image_url text, author_name text, author_image text,
  store_id uuid, post_kind text, source text, created_at timestamptz, updated_at timestamptz,
  is_mine boolean, like_count int, liked_by_me boolean, comment_count int
)
language sql stable security definer set search_path = public as $$
  select x.kind, x.id, x.title, x.body, x.image_url, x.author_name, x.author_image, x.store_id, x.post_kind, x.source,
         x.created_at, x.updated_at, x.is_mine, x.like_count, x.liked_by_me, x.comment_count
    from (
      select 'story'::text as kind, p.id, p.title, p.body, p.image_url,
             case when p.is_anonymous then '익명' else p.anon_name end as author_name, null::text as author_image,
             null::uuid as store_id, null::text as post_kind, null::text as source, p.created_at, p.updated_at,
             coalesce(p.author_id = auth.uid(), false) as is_mine,
             (select count(*)::int from community_likes l where l.post_id = p.id) as like_count,
             exists (select 1 from community_likes l where l.post_id = p.id and l.user_id = auth.uid()) as liked_by_me,
             (select count(*)::int from community_comments c where c.post_id = p.id and c.deleted_at is null) as comment_count
        from community_posts p
       where p.deleted_at is null
         and ((p_post_id is null and (p_kind is null or p_kind = 'story')) or (p_kind = 'story' and p.id = p_post_id))
      union all
      select 'store'::text, sp.id, null::text, sp.body, sp.image_url, s.name,
             coalesce(s.logo_url, (select ph.url from store_photos ph where ph.store_id = s.id order by ph.sort, ph.created_at limit 1)),
             sp.store_id, sp.kind, sp.source::text, sp.created_at, sp.updated_at,
             exists (select 1 from store_members m where m.store_id = sp.store_id and m.user_id = auth.uid()),
             (select count(*)::int from post_likes l where l.post_id = sp.id),
             exists (select 1 from post_likes l where l.post_id = sp.id and l.user_id = auth.uid()),
             (select count(*)::int from community_comments c where c.store_post_id = sp.id and c.deleted_at is null)
        from store_posts sp join stores s on s.id = sp.store_id
       where sp.deleted_at is null
         and ((p_post_id is null and (p_kind is null or p_kind = 'store')) or (p_kind = 'store' and sp.id = p_post_id))
    ) x
   order by x.created_at desc, x.id desc
   limit p_limit
$$;

drop function get_plaza_posts(integer);
create function get_plaza_posts(p_limit int default 40, p_kind text default null)
returns table (
  kind text, id uuid, title text, body text, image_url text, author_name text, author_image text,
  store_id uuid, post_kind text, source text, created_at timestamptz, updated_at timestamptz,
  is_mine boolean, like_count int, liked_by_me boolean, comment_count int
)
language sql stable security definer set search_path = public as $$
  select * from _okc_plaza_rows(case when p_kind in ('story', 'store') then p_kind end, null, greatest(1, least(coalesce(p_limit, 40), 60)))
$$;
grant execute on function get_plaza_posts(integer, text) to anon, authenticated, service_role;

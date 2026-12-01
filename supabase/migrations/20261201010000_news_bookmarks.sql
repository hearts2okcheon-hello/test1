-- 옥천신문 보관함 (ADR-034, 2026-12-01 팀 요청)
-- 소통광장의 옥천신문 기사에서 공감·댓글 대신 "보관함"을 둔다. 담은 기사는 내 공간의 옥천신문 보관함에서 계속 볼 수 있다.
-- 소통광장에는 최근 며칠 기사만 나오므로, 담을 때의 제목 · 줄거리 · 사진 · 올라온 날을 함께 적어 둔다 (기사 본문은 옮기지 않는다. 누르면 옥천신문 원문이 열린다).
-- 예전 공감(news_likes)은 화면에서만 뺀다: 표와 함수는 그대로 두고, get_news_stats 도 예전 칸을 그대로 돌려준다.

create table news_bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  article_id text not null check (article_id ~ '^[0-9]{1,12}$'),
  title text not null check (char_length(title) between 1 and 200),
  summary text check (char_length(summary) <= 300),
  -- 옥천신문 사진 서버의 주소만 담는다
  image text check (image is null or (image like 'https://cdn.okinews.com/%' and char_length(image) <= 500)),
  -- 기사가 올라온 날 (옥천신문이 적은 그대로, "2026-11-24…")
  published_at text check (published_at is null or (published_at ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' and char_length(published_at) <= 40)),
  created_at timestamptz not null default now(),
  primary key (user_id, article_id)
);
create index news_bookmarks_article on news_bookmarks (article_id);

-- 정책 없음 = 직접 접근 불가. RPC 로만 읽고 쓴다
alter table news_bookmarks enable row level security;
revoke all on news_bookmarks from public, anon, authenticated;

-- 보관함에 담기 · 빼기. 카카오로 로그인한 사람만 (익명 세션은 내 공간이 없어 보관함을 볼 수 없다). 한 사람이 200개까지
create function toggle_news_bookmark(
  p_article_id text, p_on boolean,
  p_title text default null, p_summary text default null, p_image text default null, p_published_at text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_summary text := nullif(btrim(coalesce(p_summary, '')), '');
begin
  if auth.uid() is null or okc_is_anonymous() then
    raise exception 'LOGIN_REQUIRED';
  end if;
  if p_article_id is null or p_article_id !~ '^[0-9]{1,12}$' then
    raise exception 'NOT_FOUND';
  end if;
  if not coalesce(p_on, false) then
    delete from news_bookmarks where user_id = auth.uid() and article_id = p_article_id;
    return;
  end if;
  if v_title is null then
    raise exception 'INVALID_BODY';
  end if;
  if exists (select 1 from news_bookmarks where user_id = auth.uid() and article_id = p_article_id) then
    return;
  end if;
  if (select count(*) from news_bookmarks where user_id = auth.uid()) >= 200 then
    raise exception 'TOO_MANY_BOOKMARKS';
  end if;
  insert into news_bookmarks (user_id, article_id, title, summary, image, published_at)
  values (
    auth.uid(), p_article_id, left(v_title, 200), left(v_summary, 300),
    case when p_image like 'https://cdn.okinews.com/%' and char_length(p_image) <= 500 then p_image end,
    case when p_published_at ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' and char_length(p_published_at) <= 40 then p_published_at end
  )
  on conflict do nothing;
end;
$$;

-- 내 보관함: 담은 순서(새로 담은 것 먼저). 기사마다 몇 명이 담았는지도 함께
create function get_my_news_bookmarks()
returns table (article_id text, title text, summary text, image text, published_at text, saved_at timestamptz, bookmarks int)
language sql stable security definer set search_path = public as $$
  select b.article_id, b.title, b.summary, b.image, b.published_at, b.created_at,
         (select count(*)::int from news_bookmarks x where x.article_id = b.article_id)
    from news_bookmarks b
   where b.user_id = auth.uid() and not okc_is_anonymous()
   order by b.created_at desc, b.article_id desc
   limit 200
$$;

-- 기사마다 보관함에 담은 사람 수와 내가 담았는지를 더한다. 돌려주는 칸이 바뀌므로 지우고 다시 만든다
-- (예전 칸 views · likes · liked_by_me 는 그대로라, 새 화면이 올라가기 전의 화면도 그대로 돈다)
drop function get_news_stats(text[]);
create function get_news_stats(p_article_ids text[])
returns table (article_id text, views int, likes int, liked_by_me boolean, bookmarks int, bookmarked_by_me boolean)
language sql stable security definer set search_path = public as $$
  select a.id,
         coalesce((select s.views from news_stats s where s.article_id = a.id), 0),
         (select count(*)::int from news_likes l where l.article_id = a.id),
         exists (select 1 from news_likes l where l.article_id = a.id and l.user_id = auth.uid()),
         (select count(*)::int from news_bookmarks b where b.article_id = a.id),
         exists (select 1 from news_bookmarks b where b.article_id = a.id and b.user_id = auth.uid())
    from unnest(p_article_ids[1:20]) as a(id)
$$;

-- 계정을 지우면 보관함도 지운다
create or replace function delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare
  v_store uuid;
begin
  if auth.uid() is null or okc_is_anonymous() then
    raise exception 'LOGIN_REQUIRED';
  end if;
  for v_store in select store_id from store_members where user_id = auth.uid() loop
    delete from store_members where store_id = v_store and user_id = auth.uid();
    if not exists (select 1 from store_members where store_id = v_store) then
      delete from stores where id = v_store;
    end if;
  end loop;
  delete from owner_code_members where user_id = auth.uid();
  delete from store_favorites where user_id = auth.uid();
  delete from news_bookmarks where user_id = auth.uid();
  delete from push_subscriptions where user_id = auth.uid();
  delete from push_outbox where user_id = auth.uid() and sent_at is null;
  update profiles
     set display_name = null, nickname = null, area = null, phone = null, avatar_url = null,
         registered_at = null, store_notice_ack_at = null, wants_store = null
   where id = auth.uid();
  insert into events (name) values ('account_deleted');
end;
$$;

revoke execute on function toggle_news_bookmark(text, boolean, text, text, text, text) from public, anon;
grant execute on function toggle_news_bookmark(text, boolean, text, text, text, text) to authenticated, service_role;
revoke execute on function get_my_news_bookmarks() from public, anon;
grant execute on function get_my_news_bookmarks() to authenticated, service_role;
grant execute on function get_news_stats(text[]) to anon, authenticated, service_role;

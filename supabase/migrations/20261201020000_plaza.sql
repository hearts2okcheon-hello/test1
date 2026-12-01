-- 동네 이야기 고쳐 짓기 (ADR-035, 2026-12-01 팀 요청)
--   1. 주민 글에 제목과 사진을 붙일 수 있다. 글쓴이는 글마다 새로 짓던 익명 이름 대신 내 닉네임으로 보인다 (사장님은 가게 이름으로도 쓸 수 있다 = 가게 소식).
--      사장님 글은 지금처럼 내용의 첫 줄이 제목이다 (칸을 따로 두지 않는다. 홈 · 가게 화면 · 알림이 모두 그 규칙으로 읽는다).
--   2. 사장님이 올린 글(소식 · 공지)도 동네 이야기에 함께 나온다 (get_plaza_posts). 표는 그대로 둘이다: community_posts(주민 글) · store_posts(사장님 글).
--   3. 댓글을 사장님 글에도 달 수 있고, 답글(한 단계) · 댓글 좋아요가 생긴다.
--   4. 댓글의 익명 이름은 글마다 "익명의 오소리 1, 2, 3…" (처음 댓글을 단 순서). 같은 글에서는 같은 번호, 다른 글에서는 다시 1번부터.
-- 작성자 id(author_id)는 여전히 어떤 응답에도 나가지 않는다.

-- ── 1. 글: 제목 · 사진 ───────────────────────────────
alter table community_posts add column title text check (title is null or char_length(title) between 1 and 60);
alter table community_posts add column image_url text;

-- 동네 이야기 사진은 내 폴더(stories/<내 id>/)에만 올린다
create policy "동네 이야기 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'store-media' and (storage.foldername(name))[1] = 'stories'
              and (storage.foldername(name))[2] = auth.uid()::text and not okc_is_anonymous());
create policy "동네 이야기 사진 확인" on storage.objects for select to authenticated
  using (bucket_id = 'store-media' and (storage.foldername(name))[1] = 'stories' and (storage.foldername(name))[2] = auth.uid()::text);
create policy "동네 이야기 사진 지우기" on storage.objects for delete to authenticated
  using (bucket_id = 'store-media' and (storage.foldername(name))[1] = 'stories' and (storage.foldername(name))[2] = auth.uid()::text);

create function _okc_check_story_image(p_url text) returns void
language plpgsql stable set search_path = public as $$
begin
  if p_url is not null and position('/storage/v1/object/public/store-media/stories/' || auth.uid()::text || '/' in p_url) = 0 then
    raise exception 'INVALID_PHOTO';
  end if;
end;
$$;
revoke execute on function _okc_check_story_image(text) from public, anon, authenticated;

-- 주민 글 쓰기. 글쓴이는 내 닉네임으로 보인다. 닉네임이 없으면(내 정보를 아직 등록하지 않음) 예전처럼 새로 지은 익명 이름
drop function post_community(text);
create function post_community(p_body text, p_title text default null, p_image_url text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(p_body);
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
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
  select nullif(btrim(p.nickname), '') into v_name from profiles p where p.id = auth.uid();
  v_name := coalesce(v_name, '익명의 오소리 ' || (100 + floor(random() * 900))::int);
  insert into community_posts (author_id, anon_name, title, body, image_url)
  values (auth.uid(), v_name, v_title, v_body, p_image_url)
  returning id into v_id;
  return v_id;
end;
$$;

-- 주민 글 고치기: 제목 · 내용 · 사진. 실제로 바뀐 때에만 고친 시각을 적는다
drop function update_community_post(uuid, text);
create function update_community_post(p_post_id uuid, p_body text, p_title text default null, p_image_url text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(p_body);
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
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
  update community_posts p
     set updated_at = case when p.body is distinct from v_body or p.title is distinct from v_title or p.image_url is distinct from p_image_url then now() else p.updated_at end,
         body = v_body, title = v_title, image_url = p_image_url
   where p.id = p_post_id and p.deleted_at is null and p.author_id = auth.uid();
  if not found then
    raise exception 'NOT_FOUND';
  end if;
end;
$$;

-- ── 2. 댓글: 사장님 글에도 · 답글 · 글마다 익명 번호 · 좋아요 ─────────
-- 한 댓글은 주민 글(post_id) 아니면 사장님 글(store_post_id) 가운데 하나에 달린다
alter table community_comments alter column post_id drop not null;
alter table community_comments add column store_post_id uuid references store_posts(id) on delete cascade;
alter table community_comments add column parent_id uuid references community_comments(id) on delete cascade;
alter table community_comments add column anon_no int check (anon_no > 0);
-- writer 글쓴이 · owner 그 가게 사장님 · resident 그 밖의 사람(익명 번호)
alter table community_comments add column role text not null default 'resident' check (role in ('writer', 'owner', 'resident'));
alter table community_comments add constraint community_comments_one_post check ((post_id is not null)::int + (store_post_id is not null)::int = 1);
create index community_comments_store_post on community_comments (store_post_id, created_at) where store_post_id is not null;
create index community_comments_parent on community_comments (parent_id) where parent_id is not null;

-- 글마다 누가 몇 번인지 (화면에 보이는 번호와 사람을 잇는 곳. 어떤 응답에도 나가지 않는다)
create table community_comment_numbers (
  post_id uuid references community_posts(id) on delete cascade,
  store_post_id uuid references store_posts(id) on delete cascade,
  user_id uuid not null,
  no int not null check (no > 0),
  created_at timestamptz not null default now(),
  check ((post_id is not null)::int + (store_post_id is not null)::int = 1),
  unique (post_id, user_id),
  unique (store_post_id, user_id),
  unique (post_id, no),
  unique (store_post_id, no)
);

create table community_comment_likes (
  comment_id uuid not null references community_comments(id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

alter table community_comment_numbers enable row level security;
alter table community_comment_likes enable row level security;
revoke all on community_comment_numbers, community_comment_likes from public, anon, authenticated;

-- 이미 있는 댓글의 이름을 새 규칙으로 맞춘다: 글쓴이는 "글쓴이", 나머지는 그 글에 처음 댓글을 단 순서대로 1번부터
update community_comments c
   set role = 'writer', anon_name = '글쓴이'
  from community_posts p
 where p.id = c.post_id and c.author_id is not null and c.author_id = p.author_id;

with firsts as (
  select c.post_id, coalesce(c.author_id::text, 'name:' || c.anon_name) as who, min(c.created_at) as first_at, min(c.id::text) as tie
    from community_comments c
   where c.role <> 'writer'
   group by 1, 2
), numbered as (
  select f.post_id, f.who, row_number() over (partition by f.post_id order by f.first_at, f.tie)::int as no from firsts f
)
update community_comments c
   set anon_no = n.no, anon_name = '익명의 오소리 ' || n.no
  from numbered n
 where c.role <> 'writer' and n.post_id = c.post_id and n.who = coalesce(c.author_id::text, 'name:' || c.anon_name);

insert into community_comment_numbers (post_id, user_id, no)
select distinct c.post_id, c.author_id, c.anon_no
  from community_comments c
 where c.role <> 'writer' and c.author_id is not null;

-- 댓글 쓰기 (주민 글 story · 사장님 글 store). 답글은 한 단계만: 답글에 답하면 그 답글이 달린 댓글 아래로 간다
create function post_plaza_comment(p_kind text, p_post_id uuid, p_body text, p_parent_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(p_body);
  v_author uuid;
  v_store uuid;
  v_store_name text;
  v_parent community_comments;
  v_parent_id uuid;
  v_role text := 'resident';
  v_name text;
  v_no int;
  v_id uuid;
begin
  if auth.uid() is null or okc_is_anonymous() then
    raise exception 'LOGIN_REQUIRED';
  end if;
  if p_kind = 'story' then
    select p.author_id into v_author from community_posts p where p.id = p_post_id and p.deleted_at is null;
  elsif p_kind = 'store' then
    select sp.store_id, s.name into v_store, v_store_name
      from store_posts sp join stores s on s.id = sp.store_id
     where sp.id = p_post_id and sp.deleted_at is null;
  end if;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_body is null or v_body = '' then
    raise exception 'INVALID_BODY';
  end if;
  if char_length(v_body) > 200 then
    raise exception 'TEXT_TOO_LONG';
  end if;
  if exists (select 1 from community_comments where author_id = auth.uid() and created_at > now() - interval '15 seconds')
     or (select count(*) from community_comments where author_id = auth.uid() and created_at > now() - interval '1 day') >= 50 then
    raise exception 'COMMENT_TOO_FAST';
  end if;

  if p_parent_id is not null then
    select * into v_parent from community_comments c where c.id = p_parent_id and c.deleted_at is null;
    if not found
       or (p_kind = 'story' and v_parent.post_id is distinct from p_post_id)
       or (p_kind = 'store' and v_parent.store_post_id is distinct from p_post_id) then
      raise exception 'NOT_FOUND';
    end if;
    v_parent_id := coalesce(v_parent.parent_id, v_parent.id);
  end if;

  if p_kind = 'story' and v_author = auth.uid() then
    v_role := 'writer';
    v_name := '글쓴이';
  elsif p_kind = 'store' and exists (select 1 from store_members m where m.store_id = v_store and m.user_id = auth.uid()) then
    v_role := 'owner';
    v_name := v_store_name;
  else
    -- 글마다 1번부터, 같은 글에서는 같은 번호. 여럿이 동시에 써도 번호가 겹치지 않게 글 하나씩 줄을 세운다
    perform pg_advisory_xact_lock(hashtextextended('okc-comment-no:' || p_post_id::text, 0));
    select n.no into v_no from community_comment_numbers n
     where n.user_id = auth.uid()
       and ((p_kind = 'story' and n.post_id = p_post_id) or (p_kind = 'store' and n.store_post_id = p_post_id));
    if v_no is null then
      select greatest(
               coalesce((select max(n.no) from community_comment_numbers n
                          where (p_kind = 'story' and n.post_id = p_post_id) or (p_kind = 'store' and n.store_post_id = p_post_id)), 0),
               coalesce((select max(c.anon_no) from community_comments c
                          where (p_kind = 'story' and c.post_id = p_post_id) or (p_kind = 'store' and c.store_post_id = p_post_id)), 0)
             ) + 1
        into v_no;
      insert into community_comment_numbers (post_id, store_post_id, user_id, no)
      values (case when p_kind = 'story' then p_post_id end, case when p_kind = 'store' then p_post_id end, auth.uid(), v_no);
    end if;
    v_name := '익명의 오소리 ' || v_no;
  end if;

  insert into community_comments (post_id, store_post_id, parent_id, author_id, anon_name, anon_no, role, body)
  values (case when p_kind = 'story' then p_post_id end, case when p_kind = 'store' then p_post_id end,
          v_parent_id, auth.uid(), v_name, v_no, v_role, v_body)
  returning id into v_id;
  return v_id;
end;
$$;

-- 예전 화면이 부르는 함수는 새 규칙으로 넘긴다
create or replace function post_community_comment(p_post_id uuid, p_body text) returns uuid
language sql security definer set search_path = public as $$
  select post_plaza_comment('story', p_post_id, p_body, null)
$$;

-- 댓글 좋아요 켜기/끄기. 익명 세션 포함, 한 사람이 한 댓글에 한 번. 누가 눌렀는지는 내보내지 않는다
create function toggle_comment_like(p_comment_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not exists (select 1 from community_comments c where c.id = p_comment_id and c.deleted_at is null) then
    raise exception 'NOT_FOUND';
  end if;
  if p_on then
    insert into community_comment_likes (comment_id, user_id) values (p_comment_id, auth.uid()) on conflict do nothing;
  else
    delete from community_comment_likes where comment_id = p_comment_id and user_id = auth.uid();
  end if;
end;
$$;

-- ── 3. 동네 이야기 한 줄: 주민 글과 사장님 글을 함께 ─────────────
-- kind: story 주민 글 · store 사장님 글. author_name: 닉네임 또는 가게 이름
-- title 은 주민 글에만 있다 (없을 수도 있다). 사장님 글은 내용의 첫 줄이 제목이고, 나누는 일은 화면이 한다 (lib/signs.ts 의 postParts 한 곳)
-- post_kind · source · store_id 는 사장님 글에만 (소식 news · 공지 notice, 사장님 owner · 옥천신문이 대신 okcheon)
create function _okc_plaza_rows(p_kind text, p_post_id uuid, p_limit int)
returns table (
  kind text, id uuid, title text, body text, image_url text, author_name text,
  store_id uuid, post_kind text, source text, created_at timestamptz, updated_at timestamptz,
  is_mine boolean, like_count int, liked_by_me boolean, comment_count int
)
language sql stable security definer set search_path = public as $$
  select x.kind, x.id, x.title, x.body, x.image_url, x.author_name, x.store_id, x.post_kind, x.source,
         x.created_at, x.updated_at, x.is_mine, x.like_count, x.liked_by_me, x.comment_count
    from (
      select 'story'::text as kind, p.id, p.title, p.body, p.image_url, p.anon_name as author_name,
             null::uuid as store_id, null::text as post_kind, null::text as source, p.created_at, p.updated_at,
             coalesce(p.author_id = auth.uid(), false) as is_mine,
             (select count(*)::int from community_likes l where l.post_id = p.id) as like_count,
             exists (select 1 from community_likes l where l.post_id = p.id and l.user_id = auth.uid()) as liked_by_me,
             (select count(*)::int from community_comments c where c.post_id = p.id and c.deleted_at is null) as comment_count
        from community_posts p
       where p.deleted_at is null and (p_post_id is null or (p_kind = 'story' and p.id = p_post_id))
      union all
      select 'store'::text, sp.id, null::text, sp.body, sp.image_url, s.name,
             sp.store_id, sp.kind, sp.source::text, sp.created_at, sp.updated_at,
             exists (select 1 from store_members m where m.store_id = sp.store_id and m.user_id = auth.uid()),
             (select count(*)::int from post_likes l where l.post_id = sp.id),
             exists (select 1 from post_likes l where l.post_id = sp.id and l.user_id = auth.uid()),
             (select count(*)::int from community_comments c where c.store_post_id = sp.id and c.deleted_at is null)
        from store_posts sp join stores s on s.id = sp.store_id
       where sp.deleted_at is null and (p_post_id is null or (p_kind = 'store' and sp.id = p_post_id))
    ) x
   order by x.created_at desc, x.id desc
   limit p_limit
$$;

create function get_plaza_posts(p_limit int default 40)
returns table (
  kind text, id uuid, title text, body text, image_url text, author_name text,
  store_id uuid, post_kind text, source text, created_at timestamptz, updated_at timestamptz,
  is_mine boolean, like_count int, liked_by_me boolean, comment_count int
)
language sql stable security definer set search_path = public as $$
  select * from _okc_plaza_rows(null, null, greatest(1, least(coalesce(p_limit, 40), 60)))
$$;

-- 글 하나와 그 댓글 (전체 화면). 댓글은 올린 순서대로 한 줄로 주고(답글은 parent_id), 300개까지.
-- 지운 댓글은 답글이 남아 있을 때만 자리(내용 없음)를 남긴다
create function get_plaza_post(p_kind text, p_post_id uuid)
returns table (
  kind text, id uuid, title text, body text, image_url text, author_name text,
  store_id uuid, post_kind text, source text, created_at timestamptz, updated_at timestamptz,
  is_mine boolean, like_count int, liked_by_me boolean, comment_count int, comments jsonb
)
language sql stable security definer set search_path = public as $$
  select r.kind, r.id, r.title, r.body, r.image_url, r.author_name, r.store_id, r.post_kind, r.source,
         r.created_at, r.updated_at, r.is_mine, r.like_count, r.liked_by_me, r.comment_count,
         coalesce((
           select jsonb_agg(y.j order by y.created_at, y.id) from (
             select c.created_at, c.id, jsonb_build_object(
                      'id', c.id, 'parent_id', c.parent_id, 'name', c.anon_name, 'role', c.role,
                      'body', case when c.deleted_at is null then c.body end,
                      'deleted', c.deleted_at is not null,
                      'created_at', c.created_at,
                      'is_mine', coalesce(c.author_id = auth.uid(), false),
                      'like_count', (select count(*)::int from community_comment_likes k where k.comment_id = c.id),
                      'liked_by_me', exists (select 1 from community_comment_likes k where k.comment_id = c.id and k.user_id = auth.uid())) as j
               from community_comments c
              where ((r.kind = 'story' and c.post_id = r.id) or (r.kind = 'store' and c.store_post_id = r.id))
                and (c.deleted_at is null
                     or exists (select 1 from community_comments x where x.parent_id = c.id and x.deleted_at is null))
              order by c.created_at, c.id
              limit 300) y
         ), '[]'::jsonb)
    from _okc_plaza_rows(p_kind, p_post_id, 1) r
   where p_kind in ('story', 'store') and p_post_id is not null
$$;

-- ── 4. 가게 화면의 공지 탭 ────────────────────────────
-- 가게 화면에는 공지만 둔다 (ADR-036). get_store_detail 은 글을 종류와 관계없이 새 글 20개까지만 주므로,
-- 소식이 많이 쌓인 가게에서도 오래된 공지가 빠지지 않게 공지만 따로 준다 (새 글부터)
create function get_store_notices(p_store_id uuid, p_limit int default 50)
returns table (id uuid, kind text, body text, image_url text, source text, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.kind, p.body, p.image_url, p.source::text, p.created_at, p.updated_at
    from store_posts p
   where p.store_id = p_store_id and p.kind = 'notice' and p.deleted_at is null
   order by p.created_at desc, p.id desc
   limit greatest(1, least(coalesce(p_limit, 50), 100))
$$;

-- ── 권한 ─────────────────────────────────────────────
revoke execute on function _okc_plaza_rows(text, uuid, int) from public, anon, authenticated;

do $$
declare
  f text;
  write_fns text[] := array[
    'post_community(text, text, text)',
    'update_community_post(uuid, text, text, text)',
    'post_plaza_comment(text, uuid, text, uuid)',
    'post_community_comment(uuid, text)',
    'toggle_comment_like(uuid, boolean)'
  ];
begin
  foreach f in array write_fns loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end;
$$;

grant execute on function get_plaza_posts(integer) to anon, authenticated, service_role;
grant execute on function get_plaza_post(text, uuid) to anon, authenticated, service_role;
grant execute on function get_store_notices(uuid, integer) to anon, authenticated, service_role;
